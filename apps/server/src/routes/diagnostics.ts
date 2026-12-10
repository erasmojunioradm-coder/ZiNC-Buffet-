import os from 'node:os';
import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  APP_INFO,
  AppError,
  ErrorCode,
  sanitizeDiagnosticObject,
  sanitizeDiagnosticText,
  sanitizeRequestBody,
} from '@zinc/shared';
import { requirePermission } from '../auth/session.js';
import type { DataPaths } from '../paths.js';
import { recordAudit } from '../services/audit.js';
import type { RotatingJsonlLogger } from '../services/diagnostics-logger.js';

const clientErrorInputSchema = z.object({
  source: z.enum(['client', 'desktop']).default('client'),
  severity: z.enum(['error', 'warn', 'fatal']).default('error'),
  code: z.string().trim().min(1).max(64).default('CLIENT_RUNTIME_ERROR'),
  message: z.string().trim().min(1).max(2000),
  stack: z.string().max(12000).optional().default(''),
  route: z.string().max(500).optional().default(''),
  userAction: z.string().max(300).optional().default(''),
  requestId: z.string().max(120).optional().default(''),
  method: z.string().max(16).optional().default(''),
  path: z.string().max(500).optional().default(''),
  statusCode: z.number().int().optional(),
  requestBody: z.unknown().optional(),
  context: z.unknown().optional(),
});

const resolveErrorInputSchema = z.object({
  resolved: z.boolean().default(true),
});

export function registerDiagnosticsRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  logger: RotatingJsonlLogger,
  dataPaths: DataPaths,
): void {
  // Lista até 100 erros recentes com filtros (somente quem tem diagnostics:view)
  app.get('/api/v1/diagnostics/errors', async (request) => {
    requirePermission(request, 'diagnostics:view');

    const query = request.query as {
      resolved?: 'all' | 'open' | 'resolved';
      source?: 'all' | 'server' | 'client' | 'desktop';
      search?: string;
      limit?: string;
    };

    const limit = Math.min(Math.max(Number(query.limit ?? 100) || 100, 1), 100);
    const search = query.search?.trim();

    const where = {
      ...(query.resolved === 'open'
        ? { resolved: false }
        : query.resolved === 'resolved'
          ? { resolved: true }
          : {}),
      ...(query.source && query.source !== 'all' ? { source: query.source } : {}),
      ...(search
        ? {
            OR: [
              { code: { contains: search } },
              { message: { contains: search } },
              { requestId: { contains: search } },
              { path: { contains: search } },
              { route: { contains: search } },
            ],
          }
        : {}),
    };

    const [items, totalCount, openCount, resolvedCount] = await Promise.all([
      prisma.diagnosticError.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          requestId: true,
          source: true,
          severity: true,
          code: true,
          message: true,
          method: true,
          path: true,
          statusCode: true,
          route: true,
          userAction: true,
          userName: true,
          resolved: true,
          resolvedAt: true,
          resolvedByName: true,
          createdAt: true,
        },
      }),
      prisma.diagnosticError.count(),
      prisma.diagnosticError.count({ where: { resolved: false } }),
      prisma.diagnosticError.count({ where: { resolved: true } }),
    ]);

    return {
      items,
      summary: {
        total: totalCount,
        open: openCount,
        resolved: resolvedCount,
      },
    };
  });

  // Busca erro técnico e pilha do servidor por requestId (ou id) — restrito a diagnostics:view
  app.get('/api/v1/diagnostics/errors/:id', async (request) => {
    requirePermission(request, 'diagnostics:view');
    const { id } = request.params as { id: string };

    const record = await prisma.diagnosticError.findFirst({
      where: {
        OR: [{ id }, { requestId: id }],
      },
      orderBy: { createdAt: 'desc' },
    });

    const serverLogLines = logger.findLinesForRequestId(record?.requestId || id, 15);

    if (!record && serverLogLines.length === 0) {
      throw new AppError(
        ErrorCode.NOT_FOUND,
        'Nenhum registro técnico encontrado para este identificador.',
        404,
      );
    }

    return {
      stackIncluded: true,
      errorRecord: record
        ? {
            ...record,
            message: sanitizeDiagnosticText(record.message),
            stack: sanitizeDiagnosticText(record.stack),
          }
        : null,
      serverStack: record?.stack ? sanitizeDiagnosticText(record.stack) : null,
      recentLogLines: serverLogLines,
    };
  });

  // Marcar erro como resolvido / reabrir
  app.post('/api/v1/diagnostics/errors/:id/resolve', async (request) => {
    const auth = requirePermission(request, 'diagnostics:view');
    const { id } = request.params as { id: string };
    const parsed = resolveErrorInputSchema.parse(request.body ?? {});

    const existing = await prisma.diagnosticError.findFirst({
      where: { OR: [{ id }, { requestId: id }] },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Registro de erro não encontrado.', 404);
    }

    const updated = await prisma.diagnosticError.update({
      where: { id: existing.id },
      data: {
        resolved: parsed.resolved,
        resolvedAt: parsed.resolved ? new Date() : null,
        resolvedByUserId: parsed.resolved ? auth.userId : null,
        resolvedByName: parsed.resolved ? auth.name : '',
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: parsed.resolved ? 'DIAGNOSTIC_ERROR_RESOLVED' : 'DIAGNOSTIC_ERROR_REOPENED',
      entityType: 'DiagnosticError',
      entityId: updated.id,
      summary: `Erro ${updated.code} (${updated.requestId || updated.id}) marcado como ${
        parsed.resolved ? 'resolvido' : 'em aberto'
      } por ${auth.name}.`,
      ipAddress: request.ip,
    });

    return updated;
  });

  // Recebe falhas de interface (ErrorBoundary/global) e desktop (Electron main process)
  app.post('/api/v1/diagnostics/client-errors', async (request, reply) => {
    const parsed = clientErrorInputSchema.parse(request.body);
    const sanitizedMessage = sanitizeDiagnosticText(parsed.message);
    const sanitizedStack = sanitizeDiagnosticText(parsed.stack);
    const bodyJson = sanitizeRequestBody(parsed.requestBody);
    const contextJson = JSON.stringify(sanitizeDiagnosticObject(parsed.context ?? {}));
    const effectiveRequestId = parsed.requestId || request.id;

    const created = await prisma.diagnosticError.create({
      data: {
        companyId: 'singleton',
        requestId: effectiveRequestId,
        source: parsed.source,
        severity: parsed.severity,
        code: parsed.code,
        message: sanitizedMessage,
        stack: sanitizedStack,
        method: parsed.method,
        path: sanitizeDiagnosticText(parsed.path),
        statusCode: parsed.statusCode ?? null,
        route: sanitizeDiagnosticText(parsed.route),
        userAction: sanitizeDiagnosticText(parsed.userAction),
        userId: request.auth?.userId ?? null,
        userName: request.auth?.name ?? '',
        requestBodyJson: bodyJson,
        contextJson: contextJson.slice(0, 4000),
      },
    });

    logger.write({
      level: 'error',
      event: `${parsed.source}_error`,
      requestId: effectiveRequestId,
      method: parsed.method || undefined,
      path: parsed.path || parsed.route || undefined,
      statusCode: parsed.statusCode,
      code: parsed.code,
      message: sanitizedMessage,
      stack: sanitizedStack,
      userId: request.auth?.userId,
    });

    return reply.status(201).send({
      id: created.id,
      requestId: created.requestId,
    });
  });

  // Resumo geral para o botão "Copiar relatório geral"
  app.get('/api/v1/diagnostics/summary', async (request) => {
    requirePermission(request, 'diagnostics:view');

    const [journalRows, metadata, company, openErrorsCount, totalErrorsCount, recentErrors] =
      await Promise.all([
        prisma.$queryRawUnsafe<Array<{ journal_mode: string }>>('PRAGMA journal_mode;'),
        prisma.systemMetadata.findUnique({ where: { id: 'singleton' } }),
        prisma.company.findUnique({
          where: { id: 'singleton' },
          select: { tradeName: true },
        }),
        prisma.diagnosticError.count({ where: { resolved: false } }),
        prisma.diagnosticError.count(),
        prisma.diagnosticError.findMany({
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            createdAt: true,
            source: true,
            code: true,
            message: true,
            requestId: true,
            resolved: true,
          },
        }),
      ]);

    return {
      appVersion: APP_INFO.version,
      schemaVersion: metadata?.schemaVersion ?? APP_INFO.schemaVersion,
      activeCompanyName: company?.tradeName ?? APP_INFO.name,
      os: `${os.platform()} ${os.release()} (${os.arch()})`,
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      database: {
        status: 'connected',
        journalMode: (journalRows[0]?.journal_mode ?? 'wal').toLowerCase(),
        path: dataPaths.dbFilePath,
      },
      openErrorsCount,
      totalErrorsCount,
      recentErrors: recentErrors.map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
        message: sanitizeDiagnosticText(e.message),
      })),
    };
  });

  // Exportação de logs JSONL sanitizados
  app.get('/api/v1/diagnostics/logs/export', async (request, reply) => {
    const auth = requirePermission(request, 'diagnostics:view');
    const content = logger.exportLogsText(500);

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'DIAGNOSTIC_LOGS_EXPORTED',
      entityType: 'DiagnosticLogs',
      entityId: 'jsonl',
      summary: `Logs técnicos exportados por ${auth.name}.`,
      ipAddress: request.ip,
    });

    return reply
      .header('Content-Type', 'application/x-ndjson; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="zinc-buffet-logs.jsonl"')
      .send(content);
  });

  // Endpoint de teste controlado para o usuário validar a tela "Algo deu errado" / "Copiar erro para a IA"
  app.post('/api/v1/diagnostics/test-error', async (request) => {
    requirePermission(request, 'diagnostics:view');
    throw new AppError(
      ErrorCode.INTERNAL_ERROR,
      'Erro simulado para validação da central de diagnóstico do ZiNC Buffet.',
      500,
    );
  });
}
