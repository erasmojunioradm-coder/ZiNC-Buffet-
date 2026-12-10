import { useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, ServerOff, X } from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import {
  buildAiReportForIssue,
  copyTextToClipboard,
  subscribeDiagnosticIssues,
  type CapturedDiagnosticIssue,
} from '../../lib/diagnostics';

export function DiagnosticAlertBar() {
  const { hasPermission, companySummary } = usePermissions();
  const [issue, setIssue] = useState<CapturedDiagnosticIssue | null>(null);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return subscribeDiagnosticIssues((incoming) => {
      setIssue(incoming);
      setCopied(false);
    });
  }, []);

  if (!issue) return null;

  const canViewDiagnostics = hasPermission('diagnostics:view');

  const handleCopy = async () => {
    setCopying(true);
    try {
      const md = await buildAiReportForIssue(issue, {
        canViewDiagnostics,
        activeCompanyName: companySummary?.tradeName,
      });
      const ok = await copyTextToClipboard(md);
      if (ok) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 3000);
      }
    } finally {
      setCopying(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-[min(460px,calc(100vw-2rem))] rounded-2xl border border-amber-300 bg-white p-4 shadow-xl dark:border-amber-800 dark:bg-stone-900"
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            issue.isConnectionError
              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
              : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
          }`}
        >
          {issue.isConnectionError ? (
            <ServerOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-bold text-stone-950 dark:text-stone-50">{issue.title}</p>
          <p className="text-xs text-stone-600 dark:text-stone-400 break-words">
            {issue.message}
          </p>
          {issue.requestId && (
            <p className="font-mono text-[11px] text-stone-500">
              requestId: {issue.requestId}
            </p>
          )}
          <div className="pt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={copying}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-amber-400 whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>
                {copying ? 'Gerando...' : copied ? 'Copiado!' : 'Copiar erro para a IA'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIssue(null)}
              className="inline-flex min-h-[36px] items-center rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              Fechar
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIssue(null)}
          aria-label="Fechar aviso"
          className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
