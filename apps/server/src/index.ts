import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { buildServer } from './app.js';
import { initializeDatabase } from './database.js';
import { ensureDataPaths, resolveServerPort } from './paths.js';
import { RotatingJsonlLogger } from './services/diagnostics-logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveMigrationsDir(): string | undefined {
  const candidates = [
    path.resolve(__dirname, '../prisma/migrations'),
    path.resolve(__dirname, '../../../../prisma/migrations'),
    path.resolve(process.cwd(), 'apps/server/prisma/migrations'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate));
}

function resolveWebDistDir(): string | undefined {
  if (process.env.ZINC_WEB_DIST_DIR) {
    return path.resolve(process.env.ZINC_WEB_DIST_DIR);
  }
  const candidates = [
    path.resolve(__dirname, '../../web/dist'),
    path.resolve(__dirname, '../../../../../dist'),
    path.resolve(process.cwd(), 'apps/web/dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  return candidates.find((candidate) => fs.existsSync(path.join(candidate, 'index.html')));
}

export async function startServer(): Promise<{ port: number; close: () => Promise<void> }> {
  const dataPaths = ensureDataPaths();
  process.env.DATABASE_URL = dataPaths.databaseUrl;

  const processLogger = new RotatingJsonlLogger(dataPaths.logsDir);

  process.on('uncaughtException', (err) => {
    processLogger.write({
      level: 'error',
      event: 'uncaught_exception',
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
    console.error('[ZiNC Buffet Server] uncaughtException:', err);
  });

  process.on('unhandledRejection', (reason) => {
    processLogger.write({
      level: 'error',
      event: 'unhandled_rejection',
      message: reason instanceof Error ? reason.message : String(reason),
      stack: reason instanceof Error ? reason.stack : undefined,
    });
    console.error('[ZiNC Buffet Server] unhandledRejection:', reason);
  });

  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: dataPaths.databaseUrl,
      },
    },
  });

  await initializeDatabase(prisma, resolveMigrationsDir());

  const port = resolveServerPort();
  const host = process.env.ZINC_HOST || '0.0.0.0';
  const webDistDir = process.env.ZINC_SERVE_STATIC === 'false' ? undefined : resolveWebDistDir();

  const app = await buildServer({
    prisma,
    dataPaths,
    port,
    webDistDir,
  });

  await app.listen({ port, host });
  processLogger.write({
    level: 'info',
    event: 'server_started',
    message: `Servidor ZiNC Buffet iniciado em http://${host}:${port}`,
  });
  console.log(`[ZiNC Buffet Server] Rodando em http://${host}:${port} (dados: ${dataPaths.rootDir})`);

  const close = async () => {
    await app.close();
    await prisma.$disconnect();
  };

  return { port, close };
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  startServer().catch((err) => {
    console.error('[ZiNC Buffet Server] Falha ao iniciar servidor:', err);
    process.exit(1);
  });
}
