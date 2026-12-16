import { useCallback, useEffect, useState } from 'react';
import {
  CRM_STAGES,
  CRM_STAGE_LABELS,
  CRM_TASTING_STATUS_LABELS,
  CRM_TEMPERATURES,
  CRM_TEMPERATURE_LABELS,
  formatBRL,
  formatDateBR,
  type CrmStage,
  type CrmTemperature,
} from '@zinc/shared';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Download,
  Flame,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import { resolveApiBaseUrl } from '../../lib/desktop-bridge';
import {
  DataTable,
  EmptyState,
  InlineHelp,
  SectionCard,
  Skeleton,
  StatCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '../ui';
import { CrmLeadDetailModal } from './CrmLeadDetailModal';
import { CrmLeadFormModal } from './CrmLeadFormModal';
import type { CrmLeadDetailResponse, CrmLeadListItem, CrmOverviewResponse } from './types';

function temperatureVariant(temp: CrmTemperature) {
  if (temp === 'quente') return 'danger' as const;
  if (temp === 'morno') return 'warning' as const;
  return 'neutral' as const;
}

function stageVariant(stage: CrmStage) {
  if (stage === 'fechado_ganho') return 'success' as const;
  if (stage === 'perdido') return 'danger' as const;
  if (stage === 'degustacao_agendada' || stage === 'negociacao') return 'warning' as const;
  return 'info' as const;
}

export function CrmHub() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('crm:create');
  const canEdit = hasPermission('crm:edit');
  const canExport = hasPermission('crm:export');

  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<CrmOverviewResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const [viewMode, setViewMode] = useState<'kanban' | 'lista' | 'degustacoes'>('kanban');
  const [search, setSearch] = useState('');
  const [tempFilter, setTempFilter] = useState<string>('todos');
  const [consultantFilter, setConsultantFilter] = useState<string>('todos');

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<CrmLeadDetailResponse['item'] | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  const fetchOverviewData = useCallback(async () => {
    const params = new URLSearchParams();
    if (tempFilter !== 'todos') params.set('temperature', tempFilter);
    if (consultantFilter !== 'todos') params.set('consultantId', consultantFilter);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    return apiFetch<CrmOverviewResponse>(`/api/v1/crm/overview${qs ? `?${qs}` : ''}`);
  }, [tempFilter, consultantFilter, search]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const data = await fetchOverviewData();
      setOverview(data);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Erro ao carregar funil CRM.',
      );
    } finally {
      setLoading(false);
    }
  }, [fetchOverviewData]);

  useEffect(() => {
    let active = true;
    fetchOverviewData()
      .then((data) => {
        if (!active) return;
        setOverview(data);
        setErrorMessage('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof ApiClientError ? err.message : 'Erro ao carregar funil CRM.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchOverviewData]);

  const handleQuickMove = async (lead: CrmLeadListItem, direction: -1 | 1) => {
    const idx = CRM_STAGES.indexOf(lead.stage);
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= CRM_STAGES.length) return;
    const nextStage = CRM_STAGES[nextIdx]!;
    if (nextStage === 'perdido') {
      setSelectedLeadId(lead.id);
      return;
    }
    try {
      await apiFetch(`/api/v1/crm/leads/${lead.id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      });
      showToast({
        title: `${lead.code} movido para "${CRM_STAGE_LABELS[nextStage]}".`,
        tone: 'success',
      });
      await loadOverview();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao mover lead.',
        tone: 'error',
      });
    }
  };

  const handleExportCsv = () => {
    const base = resolveApiBaseUrl();
    const link = document.createElement('a');
    link.href = `${base}/api/v1/crm/export/csv`;
    link.download = 'crm-atendimentos-zinc-buffet.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const summary = overview?.summary;
  const leads = overview?.leads ?? [];

  const columns: DataTableColumn<CrmLeadListItem>[] = [
    {
      key: 'lead',
      header: 'Atendimento / Contato',
      sortable: true,
      sortValue: (l) => l.title.toLowerCase(),
      csvValue: (l) => `${l.code} — ${l.title} (${l.contactName})`,
      render: (l) => (
        <div>
          <button
            type="button"
            onClick={() => setSelectedLeadId(l.id)}
            className="text-left font-semibold text-[#0B1E38] hover:text-[#0099E5] dark:text-slate-100 dark:hover:text-[#00D2FF]"
          >
            {l.code} · {l.title}
          </button>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {l.contactName}
            {l.whatsapp || l.phone ? ` · ${l.whatsapp || l.phone}` : ''}
            {` · ${l.origin}`}
          </p>
        </div>
      ),
    },
    {
      key: 'event',
      header: 'Festa Pretendida',
      sortable: true,
      sortValue: (l) => l.preferredDate || '9999-12-31',
      csvValue: (l) => `${l.eventType} ${l.preferredDate} (${l.guestCount} conv.)`,
      render: (l) => (
        <div className="text-xs tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-200">{l.eventType}</p>
          <p className="text-[#64748B] dark:text-slate-400">
            {l.preferredDate ? formatDateBR(l.preferredDate) : 'Data em aberto'} · {l.guestCount}{' '}
            conv.
          </p>
        </div>
      ),
    },
    {
      key: 'stage',
      header: 'Etapa / Temperatura',
      sortable: true,
      sortValue: (l) => CRM_STAGES.indexOf(l.stage),
      csvValue: (l) =>
        `${CRM_STAGE_LABELS[l.stage]} / ${CRM_TEMPERATURE_LABELS[l.temperature]}`,
      render: (l) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge label={CRM_STAGE_LABELS[l.stage]} variant={stageVariant(l.stage)} />
          <StatusBadge
            label={CRM_TEMPERATURE_LABELS[l.temperature]}
            variant={temperatureVariant(l.temperature)}
          />
        </div>
      ),
    },
    {
      key: 'budget',
      header: 'Estimativa',
      align: 'right',
      sortable: true,
      sortValue: (l) => l.estimatedBudgetCents,
      csvValue: (l) => formatBRL(l.estimatedBudgetCents),
      render: (l) => (
        <div className="text-right tabular-nums">
          <p className="font-bold text-[#0B1E38] dark:text-slate-100">
            {formatBRL(l.estimatedBudgetCents)}
          </p>
          <p className="text-[11px] text-[#64748B]">
            Prob. {(l.probabilityBps / 100).toFixed(0)}%
          </p>
        </div>
      ),
    },
    {
      key: 'followup',
      header: 'Próximo retorno',
      sortable: true,
      sortValue: (l) => l.nextFollowUpDate || '9999-12-31',
      csvValue: (l) => l.nextFollowUpDate,
      render: (l) => (
        <div className="text-xs">
          <p
            className={`font-semibold tabular-nums ${
              l.isOverdueFollowUp
                ? 'text-red-600 dark:text-red-400'
                : l.isFollowUpToday
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[#0B1E38] dark:text-slate-200'
            }`}
          >
            {l.nextFollowUpDate ? formatDateBR(l.nextFollowUpDate) : 'Sem retorno'}
            {l.isOverdueFollowUp ? ' (Atrasado)' : l.isFollowUpToday ? ' (Hoje)' : ''}
          </p>
          {l.tastingDate && (
            <p className="text-[11px] text-[#64748B]">
              Degustação: {formatDateBR(l.tastingDate)} ({CRM_TASTING_STATUS_LABELS[l.tastingStatus]})
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (l) => (
        <button
          type="button"
          onClick={() => setSelectedLeadId(l.id)}
          className="min-h-[34px] rounded-lg bg-[#0099E5]/12 px-3 py-1 text-xs font-semibold text-[#007AB8] hover:bg-[#0099E5]/20 whitespace-nowrap dark:bg-[#0099E5]/20 dark:text-[#00D2FF]"
        >
          Abrir
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <InlineHelp text="Gerencie interessados do ZiNC Buffet do primeiro contato no WhatsApp até a degustação, proposta comercial e reserva na Agenda — com checagem automática de datas e histórico completo." />

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {errorMessage}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Leads em negociação"
          value={String(summary?.activeCount ?? 0)}
          helper={`Conversão ${(Number(summary?.conversionRateBps ?? 0) / 100).toFixed(1)}% (${
            summary?.wonCount ?? 0
          } ganhos)`}
          icon={Sparkles}
          tone="primary"
        />
        <StatCard
          label="Pipeline ativo"
          value={formatBRL(summary?.activePipelineCents ?? 0)}
          helper={`Previsão ponderada: ${formatBRL(summary?.weightedForecastCents ?? 0)}`}
          icon={TrendingUp}
          tone="success"
        />
        <StatCard
          label="Degustações agendadas"
          value={String(summary?.scheduledTastingsCount ?? 0)}
          helper="Visitas e provas de cardápio"
          icon={Utensils}
        />
        <StatCard
          label="Retornos em atraso"
          value={String(summary?.overdueFollowUpsCount ?? 0)}
          helper="Atendimentos aguardando contato"
          icon={CalendarClock}
          tone={(summary?.overdueFollowUpsCount ?? 0) > 0 ? 'warning' : 'default'}
        />
      </div>

      {/* Barra de controles */}
      <SectionCard
        title="Funil Comercial e Atendimentos"
        description="Alterne entre a visão Kanban por etapa, lista completa ou agenda de degustações e retornos."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canExport && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exportar CSV</span>
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setEditingLead(null);
                  setFormOpen(true);
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Novo atendimento</span>
              </button>
            )}
          </div>
        }
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {/* Modo de visualização */}
          <div className="flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1 dark:bg-slate-800/70">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-white text-[#0B1E38] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Funil Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('lista')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'lista'
                  ? 'bg-white text-[#0B1E38] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Lista ({leads.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('degustacoes')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'degustacoes'
                  ? 'bg-white text-[#0B1E38] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Degustações e Retornos
            </button>
          </div>

          {/* Filtros */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar contato, código ou festa..."
                aria-label="Buscar atendimentos CRM"
                className="min-h-[34px] w-56 rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-3 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <select
              aria-label="Filtrar por temperatura"
              value={tempFilter}
              onChange={(e) => setTempFilter(e.target.value)}
              className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="todos">Todas as temperaturas</option>
              {CRM_TEMPERATURES.map((t) => (
                <option key={t} value={t}>
                  {CRM_TEMPERATURE_LABELS[t]}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por consultor"
              value={consultantFilter}
              onChange={(e) => setConsultantFilter(e.target.value)}
              className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="todos">Todos os consultores</option>
              {(overview?.consultants ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
        ) : leads.length === 0 && viewMode !== 'degustacoes' ? (
          <EmptyState
            illustration="document"
            title="Nenhum atendimento no funil CRM"
            description="Registre leads do WhatsApp, Instagram ou indicações para acompanhar degustações, follow-ups e converter em propostas e festas na Agenda."
            actionLabel={canCreate ? 'Novo atendimento' : undefined}
            onAction={
              canCreate
                ? () => {
                    setEditingLead(null);
                    setFormOpen(true);
                  }
                : undefined
            }
          />
        ) : viewMode === 'kanban' ? (
          <div className="overflow-x-auto pb-2">
            <div className="grid min-w-[1160px] grid-cols-7 gap-2.5">
              {CRM_STAGES.map((stageKey) => {
                const stageLeads = leads.filter((l) => l.stage === stageKey);
                const stageTotalCents = stageLeads.reduce(
                  (sum, l) => sum + l.estimatedBudgetCents,
                  0,
                );
                const stageIdx = CRM_STAGES.indexOf(stageKey);
                return (
                  <div
                    key={stageKey}
                    className="flex flex-col rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="mb-2 border-b border-[#E2E8F0] pb-2 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                          {CRM_STAGE_LABELS[stageKey]}
                        </span>
                        <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                          {stageLeads.length}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#007AB8] tabular-nums dark:text-[#00D2FF]">
                        {formatBRL(stageTotalCents)}
                      </p>
                    </div>

                    <div className="space-y-2">
                      {stageLeads.length === 0 ? (
                        <p className="py-6 text-center text-[11px] text-[#94A3B8]">Sem leads</p>
                      ) : (
                        stageLeads.map((lead) => (
                          <div
                            key={lead.id}
                            className="space-y-2 rounded-lg border border-[#E2E8F0] bg-white p-2.5 shadow-2xs transition-colors hover:border-[#0099E5]/60 dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="flex items-start justify-between gap-1">
                              <button
                                type="button"
                                onClick={() => setSelectedLeadId(lead.id)}
                                className="text-left text-xs font-bold leading-snug text-[#0B1E38] hover:text-[#0099E5] dark:text-slate-100 dark:hover:text-[#00D2FF]"
                              >
                                {lead.title}
                              </button>
                              {lead.temperature === 'quente' && (
                                <Flame
                                  className="h-3.5 w-3.5 shrink-0 text-red-500"
                                  aria-label="Lead quente"
                                />
                              )}
                            </div>

                            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                              {lead.contactName} · {lead.guestCount} conv.
                              {lead.preferredDate ? ` · ${formatDateBR(lead.preferredDate)}` : ''}
                            </p>

                            <div className="flex items-center justify-between gap-1 text-[11px] tabular-nums">
                              <span className="font-bold text-[#0B1E38] dark:text-slate-100">
                                {formatBRL(lead.estimatedBudgetCents)}
                              </span>
                              <span className="text-[#64748B]">{lead.code}</span>
                            </div>

                            {lead.isOverdueFollowUp && (
                              <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                                Retorno atrasado ({formatDateBR(lead.nextFollowUpDate)})
                              </p>
                            )}

                            {canEdit && (
                              <div className="flex items-center justify-between border-t border-[#F1F5F9] pt-1.5 dark:border-slate-800">
                                <button
                                  type="button"
                                  disabled={stageIdx === 0}
                                  onClick={() => handleQuickMove(lead, -1)}
                                  aria-label={`Voltar etapa de ${lead.code}`}
                                  className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30 dark:hover:bg-slate-800"
                                >
                                  <ArrowLeft className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedLeadId(lead.id)}
                                  className="text-[11px] font-semibold text-[#007AB8] hover:underline dark:text-[#00D2FF]"
                                >
                                  Atender
                                </button>
                                <button
                                  type="button"
                                  disabled={stageIdx === CRM_STAGES.length - 1}
                                  onClick={() => handleQuickMove(lead, 1)}
                                  aria-label={`Avançar etapa de ${lead.code}`}
                                  className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30 dark:hover:bg-slate-800"
                                >
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : viewMode === 'lista' ? (
          <DataTable
            rows={leads}
            columns={columns}
            rowKey={(l) => l.id}
            csvFilename="crm-atendimentos-zinc-buffet.csv"
            emptyTitle="Nenhum atendimento encontrado"
            emptyDescription="Ajuste os filtros ou cadastre um novo lead comercial."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Agenda de Degustações */}
            <div className="rounded-lg border border-[#E2E8F0] p-4 dark:border-slate-800">
              <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                Agenda de Degustações ({overview?.upcomingTastings.length ?? 0})
              </h4>
              <p className="mb-3 text-xs text-[#64748B] dark:text-slate-400">
                Provas de cardápio e visitas comerciais programadas.
              </p>
              {(overview?.upcomingTastings.length ?? 0) === 0 ? (
                <p className="text-xs text-[#64748B]">Nenhuma degustação agendada no momento.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                  {overview!.upcomingTastings.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedLeadId(t.id)}
                          className="truncate text-left text-xs font-semibold text-[#0B1E38] hover:text-[#0099E5] dark:text-slate-100"
                        >
                          {t.code} · {t.contactName} — {t.title}
                        </button>
                        <p className="text-[11px] text-[#64748B] tabular-nums">
                          {formatDateBR(t.tastingDate)} às {t.tastingTime} · {t.tastingGuestsCount}{' '}
                          pessoa(s) · {t.tastingLocation || 'Salão ZiNC'}
                        </p>
                      </div>
                      <StatusBadge
                        label={CRM_TASTING_STATUS_LABELS[t.tastingStatus]}
                        variant="warning"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Retornos / Follow-ups */}
            <div className="rounded-lg border border-[#E2E8F0] p-4 dark:border-slate-800">
              <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                Fila de Retornos Comerciais ({overview?.pendingFollowUps.length ?? 0})
              </h4>
              <p className="mb-3 text-xs text-[#64748B] dark:text-slate-400">
                Ordenados por prioridade de data de follow-up.
              </p>
              {(overview?.pendingFollowUps.length ?? 0) === 0 ? (
                <p className="text-xs text-[#64748B]">Nenhum retorno agendado.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                  {overview!.pendingFollowUps.map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedLeadId(f.id)}
                          className="truncate text-left text-xs font-semibold text-[#0B1E38] hover:text-[#0099E5] dark:text-slate-100"
                        >
                          {f.code} · {f.contactName} ({f.title})
                        </button>
                        <p className="truncate text-[11px] text-[#64748B]">
                          {f.nextFollowUpNote || 'Retornar contato'}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-bold tabular-nums ${
                          f.isOverdueFollowUp
                            ? 'text-red-600 dark:text-red-400'
                            : f.isFollowUpToday
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#0B1E38] dark:text-slate-200'
                        }`}
                      >
                        {formatDateBR(f.nextFollowUpDate)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SectionCard>

      {formOpen && (
        <CrmLeadFormModal
          key={editingLead?.id ?? 'new'}
          open
          editingLead={editingLead}
          clients={overview?.clients ?? []}
          consultants={overview?.consultants ?? []}
          venues={overview?.venues ?? []}
          packages={overview?.packages ?? []}
          onClose={() => setFormOpen(false)}
          onSaved={(id) => {
            setFormOpen(false);
            setSelectedLeadId(id);
            void loadOverview();
          }}
        />
      )}

      {selectedLeadId && (
        <CrmLeadDetailModal
          key={selectedLeadId}
          leadId={selectedLeadId}
          onClose={() => setSelectedLeadId(null)}
          onEditRequested={(lead) => {
            setEditingLead(lead);
            setFormOpen(true);
          }}
          onChanged={() => {
            void loadOverview();
          }}
        />
      )}
    </div>
  );
}
