import { APP_INFO } from './constants.js';
import { formatDateTimeBR } from './date.js';

export const AI_ERROR_REPORT_INSTRUCTION =
  'Corrija este erro no ERP ZINC Buffet. Altere só o necessário e me diga quais arquivos mudou.';

export const ALLOWED_DIAGNOSTIC_BODY_FIELDS = new Set<string>([
  'id',
  'mode',
  'action',
  'status',
  'resolved',
  'taxregime',
  'roleid',
  'module',
  'page',
  'limit',
  'source',
  'severity',
  'code',
  'method',
  'path',
  'route',
  'screen',
  'useraction',
  'eventtype',
  'tab',
  'active',
  'mustchangepassword',
  'isadmin',
  'confirmsensitivechanges',
  'pixkeytype',
  'emailrecoveryenabled',
  'smtpport',
  'documenttype',
  'guestscount',
  'itemscount',
  'category',
  'city',
  'state',
  'openinghours',
  'entitytype',
  'entityid',
]);

const SENSITIVE_KEY_PATTERN =
  /pass|senha|token|secret|cookie|authorization|auth|apikey|api_key|cvv|card|cartao|numero_cartao|pin|hash|cpf|cnpj|email|phone|telefone|whatsapp|celular|pixkey|bankaccount|bankbranch/i;

export interface DiagnosticBreadcrumbEvent {
  timestamp: string;
  kind: 'navigation' | 'action' | 'api' | 'error';
  label: string;
  detail?: string;
  status?: number;
  code?: string;
  requestId?: string;
}

export interface AiErrorReportInput {
  appVersion?: string;
  schemaVersion?: string;
  timestampIso?: string;
  activeCompanyName?: string;
  screen?: string;
  route?: string;
  userAction?: string;
  method?: string;
  path?: string;
  status?: number;
  code?: string;
  requestId?: string;
  requestBody?: unknown;
  technicalMessage: string;
  clientStack?: string;
  serverStack?: string | null;
  canViewServerStack: boolean;
  os?: string;
  runtimeMode?: 'servidor' | 'cliente' | 'web-preview';
  recentEvents?: DiagnosticBreadcrumbEvent[];
  serverLogLines?: string[];
}

export interface GeneralDiagnosticReportInput {
  appVersion?: string;
  schemaVersion?: string;
  timestampIso?: string;
  activeCompanyName?: string;
  os?: string;
  runtimeMode?: 'servidor' | 'cliente' | 'web-preview';
  databaseStatus?: string;
  databaseJournalMode?: string;
  serverStatus?: string;
  openErrorsCount?: number;
  totalErrorsCount?: number;
  recentErrors?: Array<{
    createdAt: string;
    source: string;
    code: string;
    message: string;
    requestId: string;
    resolved: boolean;
  }>;
  recentEvents?: DiagnosticBreadcrumbEvent[];
}

export function sanitizeDiagnosticText(input: string): string {
  if (!input) return '';

  let sanitized = String(input);

  // Cabeçalhos Authorization, Bearer, Cookie e sessões
  sanitized = sanitized.replace(
    /\bAuthorization\s*:\s*[^\r\n]+/gi,
    'Authorization: [CABECALHO-OCULTADO]',
  );
  sanitized = sanitized.replace(
    /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi,
    'Bearer [TOKEN-OCULTADO]',
  );
  sanitized = sanitized.replace(
    /\b(?:Set-)?Cookie\s*:\s*[^\r\n]+/gi,
    'Cookie: [COOKIE-OCULTADO]',
  );
  sanitized = sanitized.replace(
    /\bzinc_session=[^;\s]+/gi,
    'zinc_session=[COOKIE-OCULTADO]',
  );

  // Tokens JWT
  sanitized = sanitized.replace(
    /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    '[TOKEN-OCULTADO]',
  );

  // Pares chave=valor / chave: valor sensíveis em texto
  sanitized = sanitized.replace(
    /\b(password|pass|senha|token|secret|cvv|apikey|api_key|cookie)\b\s*([:=])\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi,
    '$1$2[OCULTADO]',
  );

  // CNPJ formatado ou rotulado
  sanitized = sanitized.replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, '**.***.***/****-**');
  sanitized = sanitized.replace(
    /\b(cnpj)\b(\s*[:=]\s*["']?)\d{14}(["']?)/gi,
    '$1$2**.***.***/****-**$3',
  );

  // CPF formatado ou rotulado
  sanitized = sanitized.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '***.***.***-**');
  sanitized = sanitized.replace(
    /\b(cpf)\b(\s*[:=]\s*["']?)\d{11}(["']?)/gi,
    '$1$2***.***.***-**$3',
  );

  // E-mails
  sanitized = sanitized.replace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    '***@***.***',
  );

  // Cartões de crédito/débito (13 a 19 dígitos separados ou contínuos)
  sanitized = sanitized.replace(/\b(?:\d[ -]?){13,18}\d\b/g, (match) => {
    const digitsOnly = match.replace(/\D/g, '');
    if (digitsOnly.length >= 13 && digitsOnly.length <= 19) {
      return '****-****-****-****';
    }
    return match;
  });

  // Telefones brasileiros com DDD/parênteses/+55
  sanitized = sanitized.replace(
    /(?:\+?55[\s-]?)?(?:\(\d{2}\)\s?|\b\d{2}\s)(?:9?\d{4}[-\s]?\d{4})\b/g,
    '(**) *****-****',
  );
  sanitized = sanitized.replace(/\b\d{2}9\d{8}\b/g, '(**) *****-****');

  return sanitized;
}

export function sanitizeDiagnosticObject(value: unknown, depth = 0): unknown {
  if (depth > 6) {
    return '[profundidade-limitada]';
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return sanitizeDiagnosticText(value);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => sanitizeDiagnosticObject(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[OCULTADO]';
      } else {
        out[key] = sanitizeDiagnosticObject(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function sanitizeRequestBody(body: unknown, maxLength = 500): string {
  if (body === undefined || body === null || body === '') {
    return '';
  }

  let parsed: unknown = body;
  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (!trimmed) return '';
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      const sanitizedText = sanitizeDiagnosticText(trimmed);
      return sanitizedText.length > maxLength
        ? `${sanitizedText.slice(0, maxLength)}... [truncado]`
        : sanitizedText;
    }
  }

  let filtered: unknown;
  if (Array.isArray(parsed)) {
    filtered = parsed.slice(0, 10).map((entry) => sanitizeDiagnosticObject(entry));
  } else if (typeof parsed === 'object' && parsed !== null) {
    const allowedObj: Record<string, unknown> = {};
    let omittedCount = 0;

    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      const normalizedKey = key.toLowerCase();
      if (ALLOWED_DIAGNOSTIC_BODY_FIELDS.has(normalizedKey) && !SENSITIVE_KEY_PATTERN.test(key)) {
        allowedObj[key] = sanitizeDiagnosticObject(val);
      } else {
        omittedCount += 1;
      }
    }

    if (omittedCount > 0) {
      allowedObj._camposOmitidosPorSeguranca = omittedCount;
    }
    filtered = allowedObj;
  } else {
    filtered = sanitizeDiagnosticObject(parsed);
  }

  const serialized = sanitizeDiagnosticText(JSON.stringify(filtered));
  if (serialized.length > maxLength) {
    return `${serialized.slice(0, maxLength)}... [truncado]`;
  }
  return serialized;
}

export function formatAiErrorReport(input: AiErrorReportInput): string {
  const when = input.timestampIso ? new Date(input.timestampIso) : new Date();
  const formattedWhen = `${formatDateTimeBR(when)} (${when.toISOString()})`;
  const appVersion = input.appVersion || APP_INFO.version;
  const schemaVersion = input.schemaVersion || APP_INFO.schemaVersion;
  const companyName = input.activeCompanyName || APP_INFO.name;
  const bodySnippet = sanitizeRequestBody(input.requestBody);

  const lines: string[] = [
    AI_ERROR_REPORT_INSTRUCTION,
    '',
    '## Contexto do Sistema',
    `- **Versão do sistema**: ${appVersion}`,
    `- **Versão do banco**: schema v${schemaVersion}`,
    `- **Data e hora**: ${formattedWhen}`,
    `- **Empresa ativa**: ${companyName}`,
    `- **Sistema operacional**: ${input.os || 'Não informado'}`,
    `- **Modo de execução**: ${input.runtimeMode || 'web-preview'}`,
    '',
    '## Tela e Ação do Usuário',
    `- **Tela**: ${input.screen || 'Não identificada'}`,
    `- **Rota**: ${input.route || '/'}`,
    `- **Ação do usuário**: ${input.userAction || 'Navegação / carregamento'}`,
    '',
    '## Requisição e Erro',
    `- **Método**: ${input.method || 'N/A'}`,
    `- **Caminho**: ${input.path || 'N/A'}`,
    `- **Status HTTP**: ${input.status !== undefined ? String(input.status) : 'N/A'}`,
    `- **Código do erro**: ${input.code || 'INTERNAL_ERROR'}`,
    `- **Request ID**: ${input.requestId || 'Sem requestId (falha local)'}`,
    ...(bodySnippet ? [`- **Corpo da requisição (campos permitidos e truncado)**: \`${bodySnippet}\``] : []),
    '',
    '## Mensagem Técnica e Pilha',
    `- **Mensagem técnica**: ${input.technicalMessage}`,
  ];

  if (input.canViewServerStack) {
    lines.push('- **Pilha técnica (servidor)**:');
    lines.push('```');
    lines.push(
      input.serverStack?.trim() ||
        'Sem pilha do servidor registrada para este erro.',
    );
    lines.push('```');
    if (input.clientStack?.trim()) {
      lines.push('- **Pilha técnica (interface)**:');
      lines.push('```');
      lines.push(input.clientStack.trim());
      lines.push('```');
    }
  } else {
    lines.push(
      '- **Pilha técnica**: Pilha técnica omitida porque o usuário atual não possui a permissão `diagnostics:view`.',
    );
  }

  lines.push('');
  lines.push('## Últimos Eventos e Logs do Momento');
  if (input.recentEvents && input.recentEvents.length > 0) {
    lines.push('### Últimos eventos da interface');
    for (const ev of input.recentEvents.slice(-20)) {
      const statusPart = ev.status !== undefined ? ` [HTTP ${ev.status}]` : '';
      const codePart = ev.code ? ` (${ev.code})` : '';
      const reqPart = ev.requestId ? ` req=${ev.requestId}` : '';
      const detailPart = ev.detail ? ` — ${ev.detail}` : '';
      lines.push(`- ${ev.timestamp} [${ev.kind}] ${ev.label}${statusPart}${codePart}${reqPart}${detailPart}`);
    }
  } else {
    lines.push('- Nenhum evento recente registrado na interface.');
  }

  if (input.canViewServerStack && input.serverLogLines && input.serverLogLines.length > 0) {
    lines.push('### Linhas recentes de log do servidor');
    lines.push('```json');
    for (const logLine of input.serverLogLines.slice(-15)) {
      lines.push(logLine);
    }
    lines.push('```');
  }

  return sanitizeDiagnosticText(lines.join('\n'));
}

export function formatGeneralDiagnosticReport(input: GeneralDiagnosticReportInput): string {
  const when = input.timestampIso ? new Date(input.timestampIso) : new Date();
  const lines: string[] = [
    AI_ERROR_REPORT_INSTRUCTION,
    '',
    '## Relatório Geral de Diagnóstico — ZiNC Buffet ERP',
    `- **Versão do sistema**: ${input.appVersion || APP_INFO.version}`,
    `- **Versão do banco**: schema v${input.schemaVersion || APP_INFO.schemaVersion}`,
    `- **Data e hora**: ${formatDateTimeBR(when)} (${when.toISOString()})`,
    `- **Empresa ativa**: ${input.activeCompanyName || APP_INFO.name}`,
    `- **Sistema operacional**: ${input.os || 'Não informado'}`,
    `- **Modo de execução**: ${input.runtimeMode || 'web-preview'}`,
    `- **Saúde do banco**: ${input.databaseStatus || 'connected'} (journal=${input.databaseJournalMode || 'wal'})`,
    `- **Conexão com servidor**: ${input.serverStatus || 'ok'}`,
    `- **Erros em aberto**: ${input.openErrorsCount ?? 0} (total listado: ${input.totalErrorsCount ?? 0})`,
    '',
    '## Últimos Erros Registrados',
  ];

  if (input.recentErrors && input.recentErrors.length > 0) {
    for (const item of input.recentErrors.slice(0, 20)) {
      lines.push(
        `- [${item.resolved ? 'RESOLVIDO' : 'ABERTO'}] ${item.createdAt} (${item.source}) ${item.code} req=${item.requestId || 'N/A'} — ${item.message}`,
      );
    }
  } else {
    lines.push('- Nenhum erro recente registrado.');
  }

  if (input.recentEvents && input.recentEvents.length > 0) {
    lines.push('', '## Últimos Eventos da Interface');
    for (const ev of input.recentEvents.slice(-15)) {
      lines.push(`- ${ev.timestamp} [${ev.kind}] ${ev.label}${ev.detail ? ` — ${ev.detail}` : ''}`);
    }
  }

  return sanitizeDiagnosticText(lines.join('\n'));
}
