export enum ErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  ACCOUNT_LOCKED = 'ACCOUNT_LOCKED',
  RATE_LIMITED = 'RATE_LIMITED',
  NETWORK_UNREACHABLE = 'NETWORK_UNREACHABLE',
  TIMEOUT = 'TIMEOUT',
  BAD_GATEWAY = 'BAD_GATEWAY',
  DATABASE_ERROR = 'DATABASE_ERROR',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}

export type ErrorCategory =
  | 'validation'
  | 'auth'
  | 'permission'
  | 'database'
  | 'network'
  | 'server';

export interface ErrorCatalogEntry {
  code: ErrorCode;
  title: string;
  userMessage: string;
  category: ErrorCategory;
  httpStatus: number;
  recoverable: boolean;
}

export const ERROR_CATALOG: Record<ErrorCode, ErrorCatalogEntry> = {
  [ErrorCode.VALIDATION_ERROR]: {
    code: ErrorCode.VALIDATION_ERROR,
    title: 'Dados inválidos',
    userMessage: 'Alguns campos precisam de revisão antes de salvar.',
    category: 'validation',
    httpStatus: 400,
    recoverable: true,
  },
  [ErrorCode.UNAUTHORIZED]: {
    code: ErrorCode.UNAUTHORIZED,
    title: 'Sessão expirada ou não autenticada',
    userMessage: 'Faça login novamente para continuar no ZiNC Buffet.',
    category: 'auth',
    httpStatus: 401,
    recoverable: true,
  },
  [ErrorCode.FORBIDDEN]: {
    code: ErrorCode.FORBIDDEN,
    title: 'Acesso não autorizado',
    userMessage: 'Seu perfil atual não possui permissão para executar esta ação.',
    category: 'permission',
    httpStatus: 403,
    recoverable: true,
  },
  [ErrorCode.NOT_FOUND]: {
    code: ErrorCode.NOT_FOUND,
    title: 'Registro não encontrado',
    userMessage: 'O item solicitado não existe mais ou foi removido.',
    category: 'validation',
    httpStatus: 404,
    recoverable: true,
  },
  [ErrorCode.CONFLICT]: {
    code: ErrorCode.CONFLICT,
    title: 'Conflito de operação',
    userMessage: 'Esta ação entra em conflito com um registro já existente.',
    category: 'validation',
    httpStatus: 409,
    recoverable: true,
  },
  [ErrorCode.ACCOUNT_LOCKED]: {
    code: ErrorCode.ACCOUNT_LOCKED,
    title: 'Conta bloqueada temporariamente',
    userMessage: 'Muitas tentativas inválidas de acesso. Aguarde alguns minutos ou peça apoio ao Dono.',
    category: 'auth',
    httpStatus: 423,
    recoverable: true,
  },
  [ErrorCode.RATE_LIMITED]: {
    code: ErrorCode.RATE_LIMITED,
    title: 'Limite de requisições atingido',
    userMessage: 'Aguarde alguns instantes antes de tentar novamente.',
    category: 'server',
    httpStatus: 429,
    recoverable: true,
  },
  [ErrorCode.NETWORK_UNREACHABLE]: {
    code: ErrorCode.NETWORK_UNREACHABLE,
    title: 'Servidor inacessível',
    userMessage: 'Não foi possível alcançar o servidor do ZiNC Buffet. Verifique se ele está ligado e conectado na rede.',
    category: 'network',
    httpStatus: 0,
    recoverable: true,
  },
  [ErrorCode.TIMEOUT]: {
    code: ErrorCode.TIMEOUT,
    title: 'Tempo de resposta esgotado',
    userMessage: 'O servidor demorou mais do que o esperado para responder.',
    category: 'network',
    httpStatus: 504,
    recoverable: true,
  },
  [ErrorCode.BAD_GATEWAY]: {
    code: ErrorCode.BAD_GATEWAY,
    title: 'Falha temporária na conexão com o servidor',
    userMessage: 'O servidor local está reiniciando ou indisponível no momento.',
    category: 'network',
    httpStatus: 502,
    recoverable: true,
  },
  [ErrorCode.DATABASE_ERROR]: {
    code: ErrorCode.DATABASE_ERROR,
    title: 'Falha no banco de dados SQLite',
    userMessage: 'Não foi possível ler ou gravar os dados locais agora.',
    category: 'database',
    httpStatus: 503,
    recoverable: false,
  },
  [ErrorCode.SERVICE_UNAVAILABLE]: {
    code: ErrorCode.SERVICE_UNAVAILABLE,
    title: 'Serviço temporariamente indisponível',
    userMessage: 'O sistema está temporariamente indisponível. Tente novamente em instantes.',
    category: 'server',
    httpStatus: 503,
    recoverable: true,
  },
  [ErrorCode.INTERNAL_ERROR]: {
    code: ErrorCode.INTERNAL_ERROR,
    title: 'Erro interno do sistema',
    userMessage: 'Algo inesperado aconteceu ao processar sua solicitação.',
    category: 'server',
    httpStatus: 500,
    recoverable: false,
  },
};

export function getErrorCatalogEntry(code?: string | null): ErrorCatalogEntry {
  if (code && code in ERROR_CATALOG) {
    return ERROR_CATALOG[code as ErrorCode];
  }
  return ERROR_CATALOG[ErrorCode.INTERNAL_ERROR];
}

export interface ApiErrorDetails {
  code: ErrorCode;
  message: string;
  requestId?: string;
  details?: unknown;
}

export interface ApiErrorPayload {
  error: ApiErrorDetails;
}

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    code: ErrorCode,
    message: string,
    statusCode = mapErrorCodeToHttpStatus(code),
    details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }

  toPayload(requestId?: string): ApiErrorPayload {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(requestId ? { requestId } : {}),
        ...(this.details !== undefined ? { details: this.details } : {}),
      },
    };
  }
}

export function mapErrorCodeToHttpStatus(code: ErrorCode): number {
  if (code in ERROR_CATALOG) {
    return ERROR_CATALOG[code].httpStatus || 500;
  }
  return 500;
}
