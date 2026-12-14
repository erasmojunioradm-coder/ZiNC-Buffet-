import { useState } from 'react';
import { sanitizeDiagnosticText } from '@zinc/shared';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Home,
  RefreshCw,
  ServerOff,
  Settings2,
} from 'lucide-react';
import {
  buildAiReportForIssue,
  copyTextToClipboard,
  getRecentDiagnosticEvents,
  type CapturedDiagnosticIssue,
} from '../../lib/diagnostics';

export interface ErrorFallbackScreenProps {
  issue: CapturedDiagnosticIssue;
  canViewDiagnostics?: boolean;
  activeCompanyName?: string;
  schemaVersion?: string;
  onRetry?: () => void;
  onGoHome?: () => void;
  compact?: boolean;
}

export function ErrorFallbackScreen({
  issue,
  canViewDiagnostics = false,
  activeCompanyName,
  schemaVersion,
  onRetry,
  onGoHome,
  compact = false,
}: ErrorFallbackScreenProps) {
  const [showDetails, setShowDetails] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [generatedMarkdown, setGeneratedMarkdown] = useState<string | null>(null);

  const handleCopyForAi = async () => {
    setCopying(true);
    try {
      const markdown = await buildAiReportForIssue(issue, {
        canViewDiagnostics,
        activeCompanyName,
        schemaVersion,
      });
      setGeneratedMarkdown(markdown);
      const ok = await copyTextToClipboard(markdown);
      if (ok) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 3000);
      } else {
        setShowDetails(true);
      }
    } finally {
      setCopying(false);
    }
  };

  const recentEvents = getRecentDiagnosticEvents().slice(-8);

  if (issue.isConnectionError) {
    return (
      <div
        role="alert"
        className={
          compact
            ? 'rounded-[12px] border border-[#F59E0B]/40 bg-white p-5 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-amber-800 dark:bg-slate-900'
            : 'flex h-screen w-screen items-center justify-center overflow-y-auto bg-[#F4F7FA] p-6 dark:bg-slate-950'
        }
      >
        <div
          className={
            compact
              ? 'space-y-4'
              : 'w-full max-w-xl space-y-5 rounded-[12px] border border-[#F59E0B]/40 bg-white p-6 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-amber-800 dark:bg-slate-900'
          }
        >
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#F59E0B]/15 text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300">
              <ServerOff className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#B45309] dark:text-amber-400">
                Problema de conexão com o servidor
              </p>
              <h1 className="text-xl font-bold text-[#0B1E38] dark:text-slate-50">
                Servidor do ZiNC Buffet inacessível no momento
              </h1>
              <p className="text-sm text-[#64748B] dark:text-slate-400">
                Isso não significa um defeito nos seus dados — o aplicativo apenas não conseguiu conversar com o computador servidor. Verifique se o servidor está ligado, se a rede local ou VPN está conectada ou aguarde alguns segundos se ele estiver reiniciando.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white shadow-xs hover:bg-[#007AB8] whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Tentar de novo</span>
              </button>
            )}

            {typeof window !== 'undefined' && window.zincDesktop && (
              <button
                type="button"
                onClick={() => void window.zincDesktop?.switchMode()}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                <span>Conferir endereço Servidor / Cliente</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyForAi()}
              disabled={copying}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
            >
              {copied ? <Check className="h-4 w-4 text-[#10B981]" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'Copiado!' : 'Copiar erro para a IA'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={
        compact
          ? 'rounded-[12px] border border-red-200 bg-white p-5 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-red-900 dark:bg-slate-900'
          : 'flex h-screen w-screen items-center justify-center overflow-y-auto bg-[#F4F7FA] p-6 dark:bg-slate-950'
      }
    >
      <div
        className={
          compact
            ? 'space-y-4'
            : 'w-full max-w-2xl space-y-5 rounded-[12px] border border-red-200 bg-white p-6 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-red-900 dark:bg-slate-900'
        }
      >
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#EF4444]/12 text-[#EF4444] dark:bg-red-950/60 dark:text-red-300">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[#0B1E38] dark:text-slate-50">
              Algo deu errado
            </h1>
            <p className="text-sm text-[#64748B] dark:text-slate-400">
              Esta tela encontrou um comportamento inesperado. Os seus dados gravados continuam protegidos. Clique em <strong>Copiar erro para a IA</strong> e cole a mensagem na conversa para que o problema seja corrigido com precisão.
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Código: <span className="font-mono font-semibold">{issue.code}</span>
              {issue.requestId ? (
                <>
                  {' '}
                  · Identificador: <span className="font-mono">{issue.requestId}</span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyForAi()}
            disabled={copying}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white shadow-xs hover:bg-[#007AB8] disabled:opacity-60 whitespace-nowrap"
          >
            {copied ? (
              <Check className="h-4 w-4 text-white" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {copying
                ? 'Gerando relatório...'
                : copied
                  ? 'Copiado para a área de transferência!'
                  : 'Copiar erro para a IA'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
          >
            {showDetails ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Ver detalhes</span>
          </button>

          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Tentar de novo</span>
            </button>
          )}

          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Voltar ao início</span>
            </button>
          )}
        </div>

        {showDetails && (
          <div className="space-y-3 rounded-[10px] border border-[#E2E8F0] bg-[#F4F7FA] p-4 text-xs dark:border-slate-800 dark:bg-slate-950">
            <div>
              <p className="font-semibold text-[#0B1E38] dark:text-slate-200">
                Resumo técnico sanitizado
              </p>
              <p className="mt-1 font-mono text-[#EF4444] dark:text-red-300 break-words">
                {sanitizeDiagnosticText(issue.message)}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[#64748B] dark:text-slate-400">
              <p>
                <strong>Tela/Rota:</strong> {issue.route}
              </p>
              <p>
                <strong>Ação recente:</strong> {issue.userAction}
              </p>
            </div>
            {recentEvents.length > 0 && (
              <div>
                <p className="font-semibold text-[#0B1E38] dark:text-slate-200">
                  Últimos passos registrados
                </p>
                <ul className="mt-1 space-y-1 font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                  {recentEvents.map((ev, idx) => (
                    <li key={`${ev.timestamp}-${idx}`} className="truncate">
                      [{ev.kind}] {ev.label}
                      {ev.status !== undefined ? ` (HTTP ${ev.status})` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {generatedMarkdown && (
              <div>
                <p className="font-semibold text-[#0B1E38] dark:text-slate-200">
                  Prévia do texto para a IA
                </p>
                <textarea
                  readOnly
                  rows={8}
                  value={generatedMarkdown}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white p-2.5 font-mono text-[11px] text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
