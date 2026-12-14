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
      className="fixed bottom-4 right-4 z-50 w-[min(460px,calc(100vw-2rem))] rounded-[12px] border border-[#E2E8F0] bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            issue.isConnectionError
              ? 'bg-[#F59E0B]/15 text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300'
              : 'bg-[#EF4444]/12 text-[#EF4444] dark:bg-red-950/60 dark:text-red-300'
          }`}
        >
          {issue.isConnectionError ? (
            <ServerOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-bold text-[#0B1E38] dark:text-slate-50">{issue.title}</p>
          <p className="text-xs text-[#64748B] dark:text-slate-400 break-words">
            {issue.message}
          </p>
          {issue.requestId && (
            <p className="font-mono text-[11px] text-[#64748B]">
              requestId: {issue.requestId}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={copying}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 py-1 text-xs font-semibold text-white hover:bg-[#007AB8] whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>
                {copying ? 'Gerando...' : copied ? 'Copiado!' : 'Copiar erro para a IA'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIssue(null)}
              className="inline-flex min-h-[34px] items-center rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Fechar
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIssue(null)}
          aria-label="Fechar aviso"
          className="rounded-lg p-1 text-[#64748B] hover:bg-[#F4F7FA] hover:text-[#0B1E38] dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
