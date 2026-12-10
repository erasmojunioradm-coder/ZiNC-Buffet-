import {
  APP_INFO,
  ErrorCode,
  formatAiErrorReport,
  sanitizeDiagnosticText,
  sanitizeRequestBody,
  type DiagnosticBreadcrumbEvent,
} from '@zinc/shared';
import { resolveApiBaseUrl, type DesktopRuntimeInfo } from './desktop-bridge';

const MAX_EVENTS = 50;
const eventsRingBuffer: DiagnosticBreadcrumbEvent[] = [];

let cachedServerUrl = '';
let cachedDesktopInfo: DesktopRuntimeInfo | null = null;
let currentScreenTitle = 'Início';
let lastUserAction = 'Acesso ao sistema';
let globalCaptureInstalled = false;

export interface CapturedDiagnosticIssue {
  id: string;
  isConnectionError: boolean;
  title: string;
  message: string;
  code: string;
  status?: number;
  requestId?: string;
  method?: string;
  path?: string;
  requestBody?: unknown;
  clientStack?: string;
  route: string;
  screen: string;
  userAction: string;
  timestampIso: string;
}

type DiagnosticIssueListener = (issue: CapturedDiagnosticIssue) => void;
const issueListeners = new Set<DiagnosticIssueListener>();

export function setDiagnosticsServerUrl(url: string): void {
  cachedServerUrl = url;
}

export function setCachedDesktopRuntime(info: DesktopRuntimeInfo | null): void {
  cachedDesktopInfo = info;
}

export function getCurrentRoutePath(): string {
  if (typeof window === 'undefined') return '/';
  const hash = window.location.hash;
  if (hash && hash.startsWith('#')) {
    return hash.slice(1) || '/';
  }
  return `${window.location.pathname}${window.location.search}` || '/';
}

export function getLastUserAction(): string {
  return lastUserAction;
}

export function recordDiagnosticEvent(
  event: Omit<DiagnosticBreadcrumbEvent, 'timestamp'>,
): void {
  const entry: DiagnosticBreadcrumbEvent = {
    timestamp: new Date().toISOString(),
    kind: event.kind,
    label: sanitizeDiagnosticText(event.label),
    ...(event.detail ? { detail: sanitizeDiagnosticText(event.detail) } : {}),
    ...(event.status !== undefined ? { status: event.status } : {}),
    ...(event.code ? { code: event.code } : {}),
    ...(event.requestId ? { requestId: event.requestId } : {}),
  };

  eventsRingBuffer.push(entry);
  if (eventsRingBuffer.length > MAX_EVENTS) {
    eventsRingBuffer.splice(0, eventsRingBuffer.length - MAX_EVENTS);
  }
}

export function getRecentDiagnosticEvents(): DiagnosticBreadcrumbEvent[] {
  return [...eventsRingBuffer];
}

export function clearDiagnosticEvents(): void {
  eventsRingBuffer.length = 0;
}

export function trackNavigation(route: string, screen?: string): void {
  if (screen) {
    currentScreenTitle = screen;
  }
  recordDiagnosticEvent({
    kind: 'navigation',
    label: `Navegou para ${route}`,
    detail: screen,
  });
}

export function trackUserAction(action: string, detail?: string): void {
  lastUserAction = action;
  recordDiagnosticEvent({
    kind: 'action',
    label: action,
    detail,
  });
}

export function subscribeDiagnosticIssues(
  listener: DiagnosticIssueListener,
): () => void {
  issueListeners.add(listener);
  return () => {
    issueListeners.delete(listener);
  };
}

export function publishDiagnosticIssue(issue: CapturedDiagnosticIssue): void {
  for (const listener of issueListeners) {
    listener(issue);
  }
}

export function detectClientOs(): string {
  if (cachedDesktopInfo?.platform) {
    return cachedDesktopInfo.platform;
  }
  if (typeof navigator === 'undefined') return 'Desconhecido';
  const ua = navigator.userAgent;
  if (ua.includes('Windows')) return 'Windows';
  if (ua.includes('Linux')) return 'Linux';
  if (ua.includes('Mac OS')) return 'macOS';
  return navigator.platform || 'Navegador';
}

export function detectRuntimeMode(): 'servidor' | 'cliente' | 'web-preview' {
  if (cachedDesktopInfo?.isDesktop) {
    return cachedDesktopInfo.mode === 'client' ? 'cliente' : 'servidor';
  }
  return 'web-preview';
}

export async function reportClientErrorToServer(
  issue: CapturedDiagnosticIssue,
): Promise<string | undefined> {
  if (issue.isConnectionError) return undefined;
  if (issue.path?.includes('/api/v1/diagnostics/client-errors')) return undefined;

  try {
    const base = resolveApiBaseUrl(cachedServerUrl);
    const res = await fetch(`${base}/api/v1/diagnostics/client-errors`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        source: cachedDesktopInfo?.isDesktop ? 'desktop' : 'client',
        severity: 'error',
        code: issue.code || ErrorCode.INTERNAL_ERROR,
        message: sanitizeDiagnosticText(issue.message),
        stack: sanitizeDiagnosticText(issue.clientStack ?? ''),
        route: sanitizeDiagnosticText(issue.route),
        userAction: sanitizeDiagnosticText(issue.userAction),
        requestId: issue.requestId ?? '',
        method: issue.method ?? '',
        path: sanitizeDiagnosticText(issue.path ?? ''),
        statusCode: issue.status,
        requestBody: sanitizeRequestBody(issue.requestBody),
        context: {
          screen: issue.screen,
          os: detectClientOs(),
          runtimeMode: detectRuntimeMode(),
          recentEvents: getRecentDiagnosticEvents().slice(-15),
        },
      }),
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { requestId?: string };
    return data.requestId;
  } catch {
    return undefined;
  }
}

export async function buildAiReportForIssue(
  issue: CapturedDiagnosticIssue,
  options: {
    canViewDiagnostics: boolean;
    schemaVersion?: string;
    activeCompanyName?: string;
  },
): Promise<string> {
  let serverStack: string | null = null;
  let serverLogLines: string[] = [];

  if (options.canViewDiagnostics && issue.requestId && !issue.isConnectionError) {
    try {
      const base = resolveApiBaseUrl(cachedServerUrl);
      const res = await fetch(
        `${base}/api/v1/diagnostics/errors/${encodeURIComponent(issue.requestId)}`,
        { credentials: 'include', headers: { Accept: 'application/json' } },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          stackIncluded?: boolean;
          serverStack?: string | null;
          recentLogLines?: string[];
        };
        if (data.stackIncluded) {
          serverStack = data.serverStack ?? null;
          serverLogLines = data.recentLogLines ?? [];
        }
      }
    } catch {
      // Caso o servidor não responda durante a coleta, mantém relatório local sanitizado
    }
  }

  let desktopOs = detectClientOs();
  let runtimeMode = detectRuntimeMode();
  if (window.zincDesktop?.getDiagnosticsInfo) {
    try {
      const deskDiag = await window.zincDesktop.getDiagnosticsInfo();
      desktopOs = deskDiag.os || desktopOs;
      runtimeMode = deskDiag.mode === 'client' ? 'cliente' : 'servidor';
      if (options.canViewDiagnostics && deskDiag.desktopLogsTail?.length) {
        serverLogLines = [...serverLogLines, ...deskDiag.desktopLogsTail].slice(-15);
      }
    } catch {
      // ignora erro ao ler bridge desktop
    }
  }

  return formatAiErrorReport({
    appVersion: APP_INFO.version,
    schemaVersion: options.schemaVersion || APP_INFO.schemaVersion,
    timestampIso: issue.timestampIso,
    activeCompanyName: options.activeCompanyName || APP_INFO.name,
    screen: issue.screen || currentScreenTitle,
    route: issue.route || getCurrentRoutePath(),
    userAction: issue.userAction || lastUserAction,
    method: issue.method,
    path: issue.path,
    status: issue.status,
    code: issue.code,
    requestId: issue.requestId,
    requestBody: issue.requestBody,
    technicalMessage: issue.message,
    clientStack: options.canViewDiagnostics ? issue.clientStack : undefined,
    serverStack,
    canViewServerStack: options.canViewDiagnostics,
    os: desktopOs,
    runtimeMode,
    recentEvents: getRecentDiagnosticEvents(),
    serverLogLines,
  });
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback via textarea
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function installGlobalErrorCapture(): void {
  if (globalCaptureInstalled || typeof window === 'undefined') return;
  globalCaptureInstalled = true;

  window.addEventListener('error', (event) => {
    const errObj = event.error instanceof Error ? event.error : null;
    const message = errObj?.message || event.message || 'Erro inesperado de execução na tela.';
    const stack = errObj?.stack || `${event.filename ?? ''}:${event.lineno}:${event.colno}`;

    const issue: CapturedDiagnosticIssue = {
      id: `win-${Date.now()}`,
      isConnectionError: false,
      title: 'Falha inesperada na interface',
      message,
      code: ErrorCode.INTERNAL_ERROR,
      clientStack: stack,
      route: getCurrentRoutePath(),
      screen: currentScreenTitle,
      userAction: lastUserAction,
      timestampIso: new Date().toISOString(),
    };

    recordDiagnosticEvent({
      kind: 'error',
      label: 'Erro global capturado',
      detail: message,
      code: ErrorCode.INTERNAL_ERROR,
    });

    void reportClientErrorToServer(issue);
    publishDiagnosticIssue(issue);
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const isApiErr =
      reason &&
      typeof reason === 'object' &&
      'name' in reason &&
      (reason as { name: string }).name === 'ApiClientError';

    if (isApiErr) {
      // Erros de API já são registrados e notificados pelo interceptador de apiFetch
      return;
    }

    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Promessa assíncrona rejeitada sem tratamento.';
    const stack = reason instanceof Error ? reason.stack ?? '' : '';

    const issue: CapturedDiagnosticIssue = {
      id: `rej-${Date.now()}`,
      isConnectionError: false,
      title: 'Falha em operação em segundo plano',
      message,
      code: ErrorCode.INTERNAL_ERROR,
      clientStack: stack,
      route: getCurrentRoutePath(),
      screen: currentScreenTitle,
      userAction: lastUserAction,
      timestampIso: new Date().toISOString(),
    };

    recordDiagnosticEvent({
      kind: 'error',
      label: 'Promessa rejeitada sem tratamento',
      detail: message,
      code: ErrorCode.INTERNAL_ERROR,
    });

    void reportClientErrorToServer(issue);
    publishDiagnosticIssue(issue);
  });
}
