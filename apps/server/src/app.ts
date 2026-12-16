import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import fastifyCookie from '@fastify/cookie';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { PrismaClient } from '@prisma/client';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import {
  APP_INFO,
  AppError,
  ErrorCode,
  nowUtcIso,
  sanitizeDiagnosticText,
  sanitizeRequestBody,
} from '@zinc/shared';
import { loadSessionContext } from './auth/session.js';
import type { DataPaths } from './paths.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerAttachmentRoutes } from './routes/attachments.js';
import { registerClientRoutes } from './routes/clients.js';
import { registerClosingRoutes } from './routes/closing.js';
import { registerContractRoutes } from './routes/contracts.js';
import { registerCrmRoutes } from './routes/crm.js';
import { registerCulinaryRoutes } from './routes/culinary.js';
import { registerDiagnosticsRoutes } from './routes/diagnostics.js';
import { registerEventsRoutes } from './routes/events.js';
import { registerFinanceRoutes } from './routes/finance.js';
import { registerInventoryRoutes } from './routes/inventory.js';
import { registerPaymentsRoutes } from './routes/payments.js';
import { registerProductionRoutes } from './routes/production.js';
import { registerProfileAndCompanyRoutes } from './routes/profile-and-company.js';
import { registerProposalRoutes } from './routes/proposals.js';
import { registerSetupAndAuthRoutes } from './routes/setup-and-auth.js';
import { registerSpreadsheetRoutes } from './routes/spreadsheets.js';
import { registerSupplierRoutes } from './routes/suppliers.js';
import { registerTeamAndConsultantRoutes } from './routes/team-and-consultants.js';
import { seedRolesPermissionsAndDefaults } from './services/bootstrap.js';
import { RotatingJsonlLogger } from './services/diagnostics-logger.js';

export interface BuildServerOptions {
  prisma: PrismaClient;
  dataPaths: DataPaths;
  port: number;
  webDistDir?: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    startedAtMs?: number;
  }
}

export async function buildServer(options: BuildServerOptions): Promise<FastifyInstance> {
  const { prisma, dataPaths, port, webDistDir } = options;

  await seedRolesPermissionsAndDefaults(prisma);
  const diagnosticsLogger = new RotatingJsonlLogger(dataPaths.logsDir);

  const app = Fastify({
    logger: false,
    bodyLimit: 10 * 1024 * 1024, // 10 MB para suportar anexos (até 5 MB em base64) e planilhas
    genReqId: () => crypto.randomUUID(),
  });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  await app.register(fastifyCookie);

  app.decorateRequest('auth', null);
  app.decorateRequest('startedAtMs', undefined);

  app.addHook('onRequest', async (request) => {
    request.startedAtMs = Date.now();
    request.auth = await loadSessionContext(prisma, request);
  });

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-request-id', request.id);
    return payload;
  });

  app.addHook('onResponse', async (request, reply) => {
    const durationMs = request.startedAtMs ? Date.now() - request.startedAtMs : undefined;
    const statusCode = reply.statusCode;
    diagnosticsLogger.write({
      level: statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info',
      event: 'http_request',
      requestId: request.id,
      method: request.method,
      path: request.url,
      statusCode,
      durationMs,
      userId: request.auth?.userId,
    });
  });

  app.setErrorHandler(async (error, request, reply) => {
    let statusCode = 500;
    let code: ErrorCode = ErrorCode.INTERNAL_ERROR;
    let userMessage = 'Ocorreu um erro interno no servidor do ZiNC Buffet.';
    let details: unknown;

    if (error instanceof AppError) {
      statusCode = error.statusCode;
      code = error.code;
      userMessage = error.message;
      details = error.details;
    } else if (error instanceof ZodError) {
      statusCode = 400;
      code = ErrorCode.VALIDATION_ERROR;
      userMessage = error.issues[0]?.message || 'Os dados enviados são inválidos.';
      details = error.flatten();
    }

    const rawTechnicalMessage =
      error instanceof Error ? error.message : String(error ?? userMessage);
    const rawStack = error instanceof Error ? error.stack ?? '' : '';
    const sanitizedMessage = sanitizeDiagnosticText(rawTechnicalMessage || userMessage);
    const sanitizedStack = sanitizeDiagnosticText(rawStack);
    const sanitizedBody = sanitizeRequestBody(request.body);

    diagnosticsLogger.write({
      level: statusCode >= 500 ? 'error' : 'warn',
      event: 'http_error',
      requestId: request.id,
      method: request.method,
      path: request.url,
      statusCode,
      code,
      message: sanitizedMessage,
      stack: statusCode >= 500 || !(error instanceof AppError) ? sanitizedStack : undefined,
      userId: request.auth?.userId,
      context: sanitizedBody ? { body: sanitizedBody } : undefined,
    });

    // Registra erros de servidor e falhas relevantes no banco para consulta por requestId em Diagnóstico
    const isRoutineAuthCheck =
      (request.url.startsWith('/api/v1/auth/me') ||
        request.url.startsWith('/api/v1/auth/login')) &&
      statusCode === 401;

    if (!isRoutineAuthCheck && (statusCode >= 500 || statusCode === 403 || statusCode >= 400)) {
      try {
        await prisma.diagnosticError.create({
          data: {
            companyId: 'singleton',
            requestId: request.id,
            source: 'server',
            severity: statusCode >= 500 ? 'error' : 'warn',
            code,
            message: sanitizedMessage,
            stack: sanitizedStack,
            method: request.method,
            path: sanitizeDiagnosticText(request.url),
            statusCode,
            route: sanitizeDiagnosticText(request.url),
            userAction: `${request.method} ${sanitizeDiagnosticText(request.url)}`,
            userId: request.auth?.userId ?? null,
            userName: request.auth?.name ?? '',
            requestBodyJson: sanitizedBody,
          },
        });
      } catch {
        // Não oculta o erro original caso o banco também esteja indisponível
      }
    }

    if (error instanceof AppError) {
      return reply.status(statusCode).send(error.toPayload(request.id));
    }

    if (error instanceof ZodError) {
      const appError = new AppError(ErrorCode.VALIDATION_ERROR, userMessage, 400, details);
      return reply.status(400).send(appError.toPayload(request.id));
    }

    const fallback = new AppError(ErrorCode.INTERNAL_ERROR, userMessage, 500);
    return reply.status(500).send(fallback.toPayload(request.id));
  });

  app.get('/health', async (request, reply) => {
    try {
      const journalRows = await prisma.$queryRawUnsafe<Array<{ journal_mode: string }>>(
        'PRAGMA journal_mode;',
      );
      const metadata = await prisma.systemMetadata.findUnique({
        where: { id: 'singleton' },
      });
      const companyCount = await prisma.company.count();

      return reply.status(200).send({
        status: 'ok',
        app: APP_INFO.name,
        productName: APP_INFO.productName,
        version: APP_INFO.version,
        schemaVersion: metadata?.schemaVersion ?? APP_INFO.schemaVersion,
        database: {
          status: 'connected',
          journalMode: (journalRows[0]?.journal_mode ?? 'wal').toLowerCase(),
          path: dataPaths.dbFilePath,
        },
        hasCompanyConfigured: companyCount > 0,
        isolation: 'single-company-only',
        timestamp: nowUtcIso(),
      });
    } catch (err) {
      const dbError = new AppError(
        ErrorCode.DATABASE_ERROR,
        err instanceof Error ? err.message : 'Falha ao consultar o banco SQLite.',
        503,
      );
      return reply.status(503).send(dbError.toPayload(request.id));
    }
  });

  app.get('/api/v1/system/status', async () => {
    const metadata = await prisma.systemMetadata.findUnique({
      where: { id: 'singleton' },
    });
    const companyCount = await prisma.company.count();

    return {
      app: APP_INFO.name,
      productName: APP_INFO.productName,
      version: APP_INFO.version,
      schemaVersion: metadata?.schemaVersion ?? APP_INFO.schemaVersion,
      timezone: APP_INFO.timezone,
      currency: APP_INFO.currency,
      port,
      dataDir: dataPaths.rootDir,
      hasCompanyConfigured: companyCount > 0,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: nowUtcIso(),
    };
  });

  registerSetupAndAuthRoutes(app, prisma);
  registerProfileAndCompanyRoutes(app, prisma);
  registerAdminRoutes(app, prisma);
  registerAttachmentRoutes(app, prisma, dataPaths);
  registerSpreadsheetRoutes(app, prisma);
  registerClientRoutes(app, prisma);
  registerCulinaryRoutes(app, prisma);
  registerSupplierRoutes(app, prisma);
  registerTeamAndConsultantRoutes(app, prisma);
  registerFinanceRoutes(app, prisma);
  registerPaymentsRoutes(app, prisma);
  registerClosingRoutes(app, prisma);
  registerInventoryRoutes(app, prisma);
  registerEventsRoutes(app, prisma);
  registerCrmRoutes(app, prisma);
  registerProposalRoutes(app, prisma, dataPaths);
  registerContractRoutes(app, prisma, dataPaths);
  registerProductionRoutes(app, prisma, dataPaths);
  registerDiagnosticsRoutes(app, prisma, diagnosticsLogger, dataPaths);

  if (webDistDir && fs.existsSync(webDistDir)) {
    await app.register(fastifyStatic, {
      root: webDistDir,
      prefix: '/',
      wildcard: false,
    });

    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/') || request.url === '/health') {
        const notFound = new AppError(ErrorCode.NOT_FOUND, 'Rota não encontrada.', 404);
        return reply.status(404).send(notFound.toPayload(request.id));
      }
      return reply.sendFile('index.html', path.resolve(webDistDir));
    });
  }

  return app;
}
