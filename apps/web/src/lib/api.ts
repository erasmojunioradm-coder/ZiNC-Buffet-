import { ErrorCode, sanitizeRequestBody } from '@zinc/shared';
import { resolveApiBaseUrl } from './desktop-bridge';
import {
  getCurrentRoutePath,
  getLastUserAction,
  publishDiagnosticIssue,
  recordDiagnosticEvent,
  setDiagnosticsServerUrl,
  type CapturedDiagnosticIssue,
} from './diagnostics';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly requestId?: string;
  public readonly method?: string;
  public readonly path?: string;
  public readonly requestBody?: unknown;
  public readonly isConnectionError: boolean;

  constructor(
    message: string,
    status: number,
    code: string = ErrorCode.INTERNAL_ERROR,
    requestId?: string,
    extra?: {
      method?: string;
      path?: string;
      requestBody?: unknown;
      isConnectionError?: boolean;
    },
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.method = extra?.method;
    this.path = extra?.path;
    this.requestBody = extra?.requestBody;
    this.isConnectionError = Boolean(extra?.isConnectionError);
  }
}

export interface ApiFetchOptions {
  silentDiagnostics?: boolean;
  userAction?: string;
}

let cachedServerUrl = '';

export function setDesktopServerUrl(serverUrl: string): void {
  cachedServerUrl = serverUrl;
  setDiagnosticsServerUrl(serverUrl);
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  options?: ApiFetchOptions,
): Promise<T> {
  const base = resolveApiBaseUrl(cachedServerUrl);
  const method = (init?.method || 'GET').toUpperCase();
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    const connMsg =
      'Não foi possível conectar ao servidor do ZiNC Buffet. Verifique se o servidor está ligado e acessível na rede.';
    recordDiagnosticEvent({
      kind: 'api',
      label: `${method} ${path} (sem conexão)`,
      detail: err instanceof Error ? err.message : connMsg,
      status: 0,
      code: ErrorCode.NETWORK_UNREACHABLE,
    });

    const apiError = new ApiClientError(
      connMsg,
      0,
      ErrorCode.NETWORK_UNREACHABLE,
      undefined,
      {
        method,
        path,
        requestBody: init?.body ? sanitizeRequestBody(init.body) : undefined,
        isConnectionError: true,
      },
    );

    if (!options?.silentDiagnostics) {
      publishDiagnosticIssue({
        id: `conn-${Date.now()}`,
        isConnectionError: true,
        title: 'Servidor inacessível',
        message: connMsg,
        code: ErrorCode.NETWORK_UNREACHABLE,
        status: 0,
        method,
        path,
        route: getCurrentRoutePath(),
        screen: document.title || 'ZiNC Buffet',
        userAction: options?.userAction || getLastUserAction(),
        timestampIso: new Date().toISOString(),
      });
    }

    throw apiError;
  }

  const headerRequestId = response.headers.get('x-request-id') || undefined;
  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorObj = (parsed?.error as Record<string, unknown> | undefined) ?? undefined;
    const isProxyBadGateway =
      (response.status === 502 || response.status === 503 || response.status === 504) &&
      !errorObj;

    const code = isProxyBadGateway
      ? ErrorCode.BAD_GATEWAY
      : typeof errorObj?.code === 'string'
        ? errorObj.code
        : ErrorCode.INTERNAL_ERROR;

    const requestId =
      (typeof errorObj?.requestId === 'string' && errorObj.requestId) || headerRequestId;

    const message = isProxyBadGateway
      ? 'O servidor do ZiNC Buffet está indisponível ou reiniciando no momento. Aguarde alguns segundos e tente novamente.'
      : (typeof errorObj?.message === 'string' && errorObj.message) ||
        `Falha na comunicação com o servidor (HTTP ${response.status}).`;

    recordDiagnosticEvent({
      kind: 'api',
      label: `${method} ${path}`,
      detail: message,
      status: response.status,
      code,
      requestId,
    });

    const sanitizedBody = init?.body ? sanitizeRequestBody(init.body) : undefined;

    const apiError = new ApiClientError(message, response.status, code, requestId, {
      method,
      path,
      requestBody: sanitizedBody,
      isConnectionError: isProxyBadGateway,
    });

    const isExpectedAuthRejection =
      (path.startsWith('/api/v1/auth/me') || path.startsWith('/api/v1/auth/login')) &&
      (response.status === 401 || response.status === 423);

    // Falhas de servidor (5xx), erros inesperados ou falha de conexão publicam alerta com "Copiar erro para a IA"
    if (
      !options?.silentDiagnostics &&
      !isExpectedAuthRejection &&
      (response.status >= 500 || isProxyBadGateway || response.status === 403)
    ) {
      const issue: CapturedDiagnosticIssue = {
        id: requestId || `http-${Date.now()}`,
        isConnectionError: isProxyBadGateway,
        title: isProxyBadGateway
          ? 'Servidor temporariamente indisponível'
          : 'Falha de comunicação com o servidor',
        message,
        code,
        status: response.status,
        requestId,
        method,
        path,
        requestBody: sanitizedBody,
        route: getCurrentRoutePath(),
        screen: document.title || 'ZiNC Buffet',
        userAction: options?.userAction || getLastUserAction(),
        timestampIso: new Date().toISOString(),
      };
      publishDiagnosticIssue(issue);
    }

    throw apiError;
  }

  recordDiagnosticEvent({
    kind: 'api',
    label: `${method} ${path}`,
    status: response.status,
    requestId: headerRequestId,
  });

  return (parsed ?? {}) as T;
}

export interface ViaCepResult {
  street: string;
  neighborhood: string;
  city: string;
  state: string;
}

export async function lookupCep(cep: string): Promise<ViaCepResult | null> {
  const digits = cep.replace(/\D/g, '');
  if (digits.length !== 8) return null;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      erro?: boolean;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    };
    if (data.erro) return null;
    return {
      street: data.logradouro ?? '',
      neighborhood: data.bairro ?? '',
      city: data.localidade ?? '',
      state: data.uf ?? '',
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}
