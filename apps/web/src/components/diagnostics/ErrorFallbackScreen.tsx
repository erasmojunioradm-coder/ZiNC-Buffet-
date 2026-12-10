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
            ? 'rounded-2xl border border-amber-300 bg-white p-6 shadow-sm dark:border-amber-800 dark:bg-stone-900'
            : 'flex min-h-screen items-center justify-center bg-stone-50 p-6 dark:bg-stone-950'
        }
      >
        <div
          className={
            compact
              ? 'space-y-5'
              : 'w-full max-w-xl rounded-2xl border border-amber-300 bg-white p-8 shadow-sm space-y-6 dark:border-amber-800 dark:bg-stone-900'
          }
        >
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <ServerOff className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                Problema de conexão com o servidor
              </p>
              <h1 className="text-xl font-bold text-stone-950 dark:text-stone-50">
                Servidor do ZiNC Buffet inacessível no momento
              </h1>
              <p className="text-sm text-stone-600 dark:text-stone-400">
                Isso não significa um defeito nos seus dados — o aplicativo apenas não conseguiu conversar com o computador servidor. Verifique se o servidor está ligado, se a rede local ou VPN está conectada ou aguarde alguns segundos se ele estiver reiniciando.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-stone-950 shadow-xs hover:bg-amber-400 whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Tentar de novo</span>
              </button>
            )}

            {typeof window !== 'undefined' && window.zincDesktop && (
              <button
                type="button"
                onClick={() => void window.zincDesktop?.switchMode()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 whitespace-nowrap"
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                <span>Conferir endereço Servidor / Cliente</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyForAi()}
              disabled={copying}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 whitespace-nowrap"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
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
          ? 'rounded-2xl border border-rose-200 bg-white p-6 shadow-sm dark:border-rose-900 dark:bg-stone-900'
          : 'flex min-h-screen items-center justify-center bg-stone-50 p-6 dark:bg-stone-950'
      }
    >
      <div
        className={
          compact
            ? 'space-y-5'
            : 'w-full max-w-2xl rounded-2xl border border-rose-200 bg-white p-8 shadow-sm space-y-6 dark:border-rose-900 dark:bg-stone-900'
        }
      >
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-stone-950 dark:text-stone-50">
              Algo deu errado
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400">
              Esta tela encontrou um comportamento inesperado. Os seus dados gravados continuam protegidos. Clique em <strong>Copiar erro para a IA</strong> e cole a mensagem na conversa para que o problema seja corrigido com precisão.
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400">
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

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleCopyForAi()}
            disabled={copying}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-stone-950 shadow-xs hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap"
          >
            {copied ? (
              <Check className="h-4 w-4 text-stone-950" aria-hidden="true" />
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
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 whitespace-nowrap"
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
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Tentar de novo</span>
            </button>
          )}

          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 whitespace-nowrap"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Voltar ao início</span>
            </button>
          )}
        </div>

        {showDetails && (
          <div className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50 p-4 text-xs dark:border-stone-800 dark:bg-stone-950">
            <div>
              <p className="font-semibold text-stone-800 dark:text-stone-200">
                Resumo técnico sanitizado
              </p>
              <p className="mt-1 font-mono text-rose-700 dark:text-rose-300 break-words">
                {sanitizeDiagnosticText(issue.message)}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-stone-600 dark:text-stone-400">
              <p>
                <strong>Tela/Rota:</strong> {issue.route}
              </p>
              <p>
                <strong>Ação recente:</strong> {issue.userAction}
              </p>
            </div>
            {recentEvents.length > 0 && (
              <div>
                <p className="font-semibold text-stone-800 dark:text-stone-200">
                  Últimos passos registrados
                </p>
                <ul className="mt-1 space-y-1 font-mono text-[11px] text-stone-600 dark:text-stone-400">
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
                <p className="font-semibold text-stone-800 dark:text-stone-200">
                  Prévia do texto para a IA
                </p>
                <textarea
                  readOnly
                  rows={8}
                  value={generatedMarkdown}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white p-2.5 font-mono text-[11px] text-stone-800 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
