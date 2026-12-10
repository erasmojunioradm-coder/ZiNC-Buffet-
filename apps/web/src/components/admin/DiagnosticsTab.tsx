import { useCallback, useEffect, useState } from 'react';
import {
  formatAiErrorReport,
  formatDateTimeBR,
  formatGeneralDiagnosticReport,
} from '@zinc/shared';
import {
  AlertTriangle,
  Bug,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  DataTable,
  InlineHelp,
  SectionCard,
  Skeleton,
  StatCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '../ui';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch } from '../../lib/api';
import {
  copyTextToClipboard,
  detectClientOs,
  detectRuntimeMode,
  getRecentDiagnosticEvents,
  trackUserAction,
} from '../../lib/diagnostics';

interface DiagnosticErrorRow {
  id: string;
  requestId: string;
  source: string;
  severity: string;
  code: string;
  message: string;
  method: string;
  path: string;
  statusCode: number | null;
  route: string;
  userAction: string;
  userName: string;
  resolved: boolean;
  resolvedAt: string | null;
  resolvedByName: string;
  createdAt: string;
}

interface DiagnosticErrorsResponse {
  items: DiagnosticErrorRow[];
  summary: {
    total: number;
    open: number;
    resolved: number;
  };
}

interface DiagnosticSummaryResponse {
  appVersion: string;
  schemaVersion: string;
  activeCompanyName: string;
  os: string;
  nodeVersion: string;
  uptimeSeconds: number;
  database: {
    status: string;
    journalMode: string;
    path: string;
  };
  openErrorsCount: number;
  totalErrorsCount: number;
  recentErrors: Array<{
    createdAt: string;
    source: string;
    code: string;
    message: string;
    requestId: string;
    resolved: boolean;
  }>;
}

interface DiagnosticErrorDetailResponse {
  stackIncluded: boolean;
  errorRecord: (DiagnosticErrorRow & {
    stack: string;
    requestBodyJson: string;
    contextJson: string;
  }) | null;
  serverStack: string | null;
  recentLogLines: string[];
}

function renderSourceLabel(source: string): string {
  if (source === 'server') return 'Servidor';
  if (source === 'desktop') return 'Desktop';
  return 'Interface';
}

export function DiagnosticsTab() {
  const { showToast } = useToast();
  const { companySummary } = usePermissions();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<DiagnosticErrorRow[]>([]);
  const [summaryCounts, setSummaryCounts] = useState({ total: 0, open: 0, resolved: 0 });
  const [systemSummary, setSystemSummary] = useState<DiagnosticSummaryResponse | null>(null);

  const [resolvedFilter, setResolvedFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'server' | 'client' | 'desktop'>('all');
  const [selectedDetail, setSelectedDetail] = useState<DiagnosticErrorDetailResponse | null>(null);
  const [copyingGeneral, setCopyingGeneral] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shouldCrashRender, setShouldCrashRender] = useState(false);

  if (shouldCrashRender) {
    throw new Error('Falha simulada na interface para testar a tela Algo deu errado e o ErrorBoundary.');
  }

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        resolved: resolvedFilter,
        source: sourceFilter,
        limit: '100',
      });
      const [errorsRes, summaryRes] = await Promise.all([
        apiFetch<DiagnosticErrorsResponse>(`/api/v1/diagnostics/errors?${params.toString()}`),
        apiFetch<DiagnosticSummaryResponse>('/api/v1/diagnostics/summary'),
      ]);
      setItems(errorsRes.items);
      setSummaryCounts(errorsRes.summary);
      setSystemSummary(summaryRes);
    } catch (err) {
      showToast({
        title: err instanceof Error ? err.message : 'Não foi possível carregar os diagnósticos.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [resolvedFilter, sourceFilter, showToast]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      resolved: resolvedFilter,
      source: sourceFilter,
      limit: '100',
    });
    Promise.all([
      apiFetch<DiagnosticErrorsResponse>(`/api/v1/diagnostics/errors?${params.toString()}`),
      apiFetch<DiagnosticSummaryResponse>('/api/v1/diagnostics/summary'),
    ])
      .then(([errorsRes, summaryRes]) => {
        if (!active) return;
        setItems(errorsRes.items);
        setSummaryCounts(errorsRes.summary);
        setSystemSummary(summaryRes);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof Error ? err.message : 'Não foi possível carregar os diagnósticos.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [resolvedFilter, sourceFilter, showToast]);

  const handleCopyGeneralReport = async () => {
    trackUserAction('Copiar relatório geral de diagnóstico');
    setCopyingGeneral(true);
    try {
      const freshSummary =
        systemSummary ||
        (await apiFetch<DiagnosticSummaryResponse>('/api/v1/diagnostics/summary'));
      const markdown = formatGeneralDiagnosticReport({
        appVersion: freshSummary.appVersion,
        schemaVersion: freshSummary.schemaVersion,
        activeCompanyName: freshSummary.activeCompanyName || companySummary?.tradeName,
        os: freshSummary.os || detectClientOs(),
        runtimeMode: detectRuntimeMode(),
        databaseStatus: freshSummary.database.status,
        databaseJournalMode: freshSummary.database.journalMode,
        serverStatus: 'connected',
        openErrorsCount: freshSummary.openErrorsCount,
        totalErrorsCount: freshSummary.totalErrorsCount,
        recentErrors: freshSummary.recentErrors,
        recentEvents: getRecentDiagnosticEvents(),
      });
      const ok = await copyTextToClipboard(markdown);
      showToast({
        title: ok
          ? 'Relatório geral copiado! Cole na conversa com a IA.'
          : 'Não foi possível acessar a área de transferência.',
        tone: ok ? 'success' : 'error',
      });
    } catch (err) {
      showToast({
        title: err instanceof Error ? err.message : 'Erro ao gerar relatório geral.',
        tone: 'error',
      });
    } finally {
      setCopyingGeneral(false);
    }
  };

  const handleCopySingleError = async (row: DiagnosticErrorRow) => {
    trackUserAction('Copiar erro individual para a IA', row.code);
    try {
      const detail = await apiFetch<DiagnosticErrorDetailResponse>(
        `/api/v1/diagnostics/errors/${encodeURIComponent(row.id)}`,
      );
      const markdown = formatAiErrorReport({
        appVersion: systemSummary?.appVersion,
        schemaVersion: systemSummary?.schemaVersion,
        timestampIso: row.createdAt,
        activeCompanyName: companySummary?.tradeName,
        screen: 'Central de Diagnóstico',
        route: row.route || row.path || '/administracao?aba=diagnostico',
        userAction: row.userAction || 'Consulta no painel de diagnóstico',
        method: row.method || undefined,
        path: row.path || undefined,
        status: row.statusCode ?? undefined,
        code: row.code,
        requestId: row.requestId || row.id,
        requestBody: detail.errorRecord?.requestBodyJson,
        technicalMessage: row.message,
        serverStack: detail.serverStack,
        canViewServerStack: detail.stackIncluded,
        os: systemSummary?.os || detectClientOs(),
        runtimeMode: detectRuntimeMode(),
        recentEvents: getRecentDiagnosticEvents(),
        serverLogLines: detail.recentLogLines,
      });

      const ok = await copyTextToClipboard(markdown);
      if (ok) {
        setCopiedId(row.id);
        window.setTimeout(() => setCopiedId(null), 2500);
        showToast({ title: 'Relatório do erro copiado para a IA!', tone: 'success' });
      }
    } catch (err) {
      showToast({
        title: err instanceof Error ? err.message : 'Erro ao buscar detalhes para copiar.',
        tone: 'error',
      });
    }
  };

  const handleViewDetail = async (row: DiagnosticErrorRow) => {
    try {
      const detail = await apiFetch<DiagnosticErrorDetailResponse>(
        `/api/v1/diagnostics/errors/${encodeURIComponent(row.id)}`,
      );
      setSelectedDetail(detail);
    } catch (err) {
      showToast({
        title: err instanceof Error ? err.message : 'Não foi possível abrir os detalhes.',
        tone: 'error',
      });
    }
  };

  const handleToggleResolved = async (row: DiagnosticErrorRow) => {
    const nextResolved = !row.resolved;
    trackUserAction(
      nextResolved ? 'Marcar erro como resolvido' : 'Reabrir erro de diagnóstico',
      row.code,
    );
    try {
      await apiFetch(`/api/v1/diagnostics/errors/${encodeURIComponent(row.id)}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolved: nextResolved }),
      });
      showToast({
        title: nextResolved ? 'Erro marcado como resolvido.' : 'Erro reaberto.',
        tone: 'success',
      });
      await loadData();
    } catch (err) {
      showToast({
        title: err instanceof Error ? err.message : 'Erro ao atualizar status.',
        tone: 'error',
      });
    }
  };

  const handleTestServerError = async () => {
    trackUserAction('Simular erro no servidor (teste de diagnóstico)');
    try {
      await apiFetch('/api/v1/diagnostics/test-error', {
        method: 'POST',
        body: JSON.stringify({ action: 'teste-diagnostico' }),
      });
    } catch {
      // O interceptador apiFetch já exibirá a barra com Copiar erro para a IA
      await loadData();
    }
  };

  const columns: DataTableColumn<DiagnosticErrorRow>[] = [
    {
      key: 'createdAt',
      header: 'Data / Hora',
      sortable: true,
      sortValue: (row) => row.createdAt,
      csvValue: (row) => formatDateTimeBR(row.createdAt),
      render: (row) => (
        <span className="font-mono text-xs text-stone-700 dark:text-stone-300 tabular-nums whitespace-nowrap">
          {formatDateTimeBR(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'source',
      header: 'Origem',
      sortable: true,
      sortValue: (row) => row.source,
      csvValue: (row) => renderSourceLabel(row.source),
      render: (row) => (
        <span className="text-xs font-medium text-stone-700 dark:text-stone-300">
          {renderSourceLabel(row.source)}
        </span>
      ),
    },
    {
      key: 'code',
      header: 'Código e Mensagem',
      sortable: true,
      sortValue: (row) => row.code,
      csvValue: (row) => `${row.code}: ${row.message}`,
      render: (row) => (
        <div className="max-w-md space-y-0.5">
          <p className="font-mono text-xs font-semibold text-stone-900 dark:text-stone-100">
            {row.code}
            {row.statusCode ? ` · HTTP ${row.statusCode}` : ''}
          </p>
          <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2">{row.message}</p>
        </div>
      ),
    },
    {
      key: 'requestId',
      header: 'Request ID / Rota',
      sortable: false,
      csvValue: (row) => row.requestId || row.route || row.path,
      render: (row) => (
        <div className="max-w-[220px] space-y-0.5">
          <p className="font-mono text-[11px] text-stone-600 dark:text-stone-400 truncate">
            {row.requestId || 'Sem requestId'}
          </p>
          <p className="text-[11px] text-stone-500 truncate">{row.path || row.route || '—'}</p>
        </div>
      ),
    },
    {
      key: 'resolved',
      header: 'Situação',
      sortable: true,
      sortValue: (row) => (row.resolved ? '1' : '0'),
      csvValue: (row) => (row.resolved ? 'Resolvido' : 'Em aberto'),
      render: (row) => (
        <StatusBadge
          label={row.resolved ? 'Resolvido' : 'Em aberto'}
          variant={row.resolved ? 'success' : 'warning'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopySingleError(row)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-stone-950 hover:bg-amber-400 whitespace-nowrap"
          >
            {copiedId === row.id ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedId === row.id ? 'Copiado' : 'Copiar para IA'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleViewDetail(row)}
            title="Ver detalhes técnicos"
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Detalhes</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleResolved(row)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            {row.resolved ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reabrir</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Resolver</span>
              </>
            )}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <InlineHelp text="Se algo falhar no sistema, os detalhes técnicos ficam salvos aqui sem expor senhas, CPF, CNPJ, telefones ou tokens. Use 'Copiar para IA' para enviar o relatório pronto para correção." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Erros em aberto"
          value={String(summaryCounts.open)}
          helper="Aguardando verificação"
          tone={summaryCounts.open > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Erros resolvidos"
          value={String(summaryCounts.resolved)}
          helper={`Total armazenado: ${summaryCounts.total}`}
          tone="default"
        />
        <StatCard
          label="Banco SQLite"
          value={systemSummary?.database.journalMode.toUpperCase() || 'WAL'}
          helper={`Esquema v${systemSummary?.schemaVersion ?? '3'}`}
          tone="success"
        />
        <StatCard
          label="Ambiente ativo"
          value={detectRuntimeMode() === 'web-preview' ? 'Navegador / Preview' : detectRuntimeMode()}
          helper={systemSummary?.os || detectClientOs()}
          tone="amber"
        />
      </div>

      <SectionCard
        title="Central de Diagnóstico e Logs"
        description="Lista dos últimos 100 erros capturados com relatório sanitizado pronto para a IA e exportação de logs."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyGeneralReport()}
              disabled={copyingGeneral}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-stone-950 shadow-xs hover:bg-amber-400 whitespace-nowrap"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>{copyingGeneral ? 'Gerando...' : 'Copiar relatório geral'}</span>
            </button>

            <a
              href="/api/v1/diagnostics/logs/export"
              download="zinc-buffet-logs.jsonl"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Exportar logs</span>
            </a>

            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Atualizar</span>
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-1 dark:border-stone-800 dark:bg-stone-950">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'open', label: 'Em aberto' },
                    { id: 'resolved', label: 'Resolvidos' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setResolvedFilter(opt.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      resolvedFilter === opt.id
                        ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-stone-50'
                        : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filtrar por origem"
                value={sourceFilter}
                onChange={(e) =>
                  setSourceFilter(e.target.value as 'all' | 'server' | 'client' | 'desktop')
                }
                className="min-h-[38px] rounded-xl border border-stone-300 bg-white px-3 text-xs font-medium dark:border-stone-700 dark:bg-stone-950"
              >
                <option value="all">Todas as origens</option>
                <option value="server">Servidor</option>
                <option value="client">Interface</option>
                <option value="desktop">Desktop</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleTestServerError()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-300 whitespace-nowrap"
              >
                <Bug className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                <span>Simular erro no servidor</span>
              </button>

              <button
                type="button"
                onClick={() => setShouldCrashRender(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-300 whitespace-nowrap"
              >
                <AlertTriangle className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                <span>Simular tela &quot;Algo deu errado&quot;</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : (
            <DataTable
              rows={items}
              columns={columns}
              rowKey={(row) => row.id}
              searchPlaceholder="Buscar por código, requestId, rota ou mensagem..."
              searchPredicate={(row, q) =>
                row.code.toLowerCase().includes(q) ||
                row.message.toLowerCase().includes(q) ||
                row.requestId.toLowerCase().includes(q) ||
                row.path.toLowerCase().includes(q) ||
                row.route.toLowerCase().includes(q)
              }
              csvFilename="diagnostico-zinc-buffet.csv"
              emptyTitle="Nenhum erro registrado"
              emptyDescription="Ótima notícia: não há falhas registradas para o filtro selecionado."
            />
          )}
        </div>
      </SectionCard>

      {selectedDetail && (
        <SectionCard
          title="Detalhes Técnicos do Registro Selecionado"
          description="Conteúdo já sanitizado (dados pessoais, CPF, CNPJ, telefones, tokens e senhas ocultados)."
          actions={
            <button
              type="button"
              onClick={() => setSelectedDetail(null)}
              className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-semibold hover:bg-stone-50 dark:border-stone-700"
            >
              Fechar detalhes
            </button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <p className="text-stone-500">Request ID</p>
                <p className="font-mono font-semibold">
                  {selectedDetail.errorRecord?.requestId || 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-stone-500">Método / Caminho</p>
                <p className="font-mono">
                  {selectedDetail.errorRecord?.method || '—'} {selectedDetail.errorRecord?.path || selectedDetail.errorRecord?.route || '—'}
                </p>
              </div>
              <div>
                <p className="text-stone-500">Ação do usuário</p>
                <p>{selectedDetail.errorRecord?.userAction || '—'}</p>
              </div>
            </div>

            {selectedDetail.errorRecord?.requestBodyJson && (
              <div>
                <p className="mb-1 font-semibold text-stone-800 dark:text-stone-200">
                  Corpo da requisição (campos permitidos e truncado)
                </p>
                <pre className="overflow-x-auto rounded-xl border border-stone-200 bg-stone-50 p-3 font-mono text-[11px] dark:border-stone-800 dark:bg-stone-950">
                  {selectedDetail.errorRecord.requestBodyJson}
                </pre>
              </div>
            )}

            <div>
              <p className="mb-1 font-semibold text-stone-800 dark:text-stone-200">
                Pilha técnica (stack trace)
              </p>
              <pre className="max-h-64 overflow-auto rounded-xl border border-stone-200 bg-stone-50 p-3 font-mono text-[11px] dark:border-stone-800 dark:bg-stone-950">
                {selectedDetail.serverStack || 'Sem pilha técnica registrada.'}
              </pre>
            </div>

            {selectedDetail.recentLogLines.length > 0 && (
              <div>
                <p className="mb-1 font-semibold text-stone-800 dark:text-stone-200">
                  Linhas recentes de log do servidor
                </p>
                <pre className="max-h-56 overflow-auto rounded-xl border border-stone-200 bg-stone-50 p-3 font-mono text-[11px] dark:border-stone-800 dark:bg-stone-950">
                  {selectedDetail.recentLogLines.join('\n')}
                </pre>
              </div>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
