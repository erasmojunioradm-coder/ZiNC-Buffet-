import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { APP_INFO } from '@zinc/shared';

export interface DatabaseBootstrapResult {
  journalMode: string;
  schemaVersion: string;
}

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((stmt) =>
      stmt
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((stmt) => stmt.length > 0);
}

export async function initializeDatabase(
  prisma: PrismaClient,
  migrationsDir?: string,
): Promise<DatabaseBootstrapResult> {
  // Configura SQLite em modo WAL, integridade referencial e timeout de escrita concorrente
  const journalRows = await prisma.$queryRawUnsafe<Array<{ journal_mode: string }>>(
    'PRAGMA journal_mode = WAL;',
  );
  await prisma.$executeRawUnsafe('PRAGMA foreign_keys = ON;');
  await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');

  const journalMode = journalRows[0]?.journal_mode ?? 'wal';

  // Garante tabela compatível de controle de migrações
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "checksum" TEXT NOT NULL,
      "finished_at" DATETIME,
      "migration_name" TEXT NOT NULL,
      "logs" TEXT,
      "rolled_back_at" DATETIME,
      "started_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Caso banco antigo tenha SystemMetadata criado antes de _prisma_migrations estar populada
  const existingSystemTable = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'SystemMetadata';",
  );
  const appliedRows = await prisma.$queryRawUnsafe<Array<{ migration_name: string }>>(
    'SELECT migration_name FROM "_prisma_migrations" WHERE rolled_back_at IS NULL;',
  );
  const appliedSet = new Set(appliedRows.map((row) => row.migration_name));

  if (existingSystemTable.length > 0 && !appliedSet.has('20261210000000_init')) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count")
       VALUES (?, ?, CURRENT_TIMESTAMP, ?, 1);`,
      crypto.randomUUID(),
      'legacy-init',
      '20261210000000_init',
    );
    appliedSet.add('20261210000000_init');
  }

  if (migrationsDir && fs.existsSync(migrationsDir)) {
    const migrationFolders = fs
      .readdirSync(migrationsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    for (const folder of migrationFolders) {
      if (appliedSet.has(folder)) {
        continue;
      }
      const sqlFile = path.join(migrationsDir, folder, 'migration.sql');
      if (!fs.existsSync(sqlFile)) {
        continue;
      }
      const sql = fs.readFileSync(sqlFile, 'utf8');
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');
      const statements = splitSqlStatements(sql);

      for (const statement of statements) {
        const alterMatch = statement.match(
          /^ALTER\s+TABLE\s+"([^"]+)"\s+ADD\s+COLUMN\s+"([^"]+)"/i,
        );
        if (alterMatch) {
          const [, tableName, columnName] = alterMatch;
          const cols = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
            `PRAGMA table_info("${tableName}");`,
          );
          if (cols.some((c) => c.name === columnName)) {
            continue;
          }
        }
        await prisma.$executeRawUnsafe(statement);
      }

      await prisma.$executeRawUnsafe(
        `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count")
         VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?);`,
        crypto.randomUUID(),
        checksum,
        folder,
        statements.length,
      );
      appliedSet.add(folder);
    }
  }

  const metadata = await prisma.systemMetadata.upsert({
    where: { id: 'singleton' },
    create: {
      id: 'singleton',
      appName: APP_INFO.name,
      schemaVersion: APP_INFO.schemaVersion,
    },
    update: {
      appName: APP_INFO.name,
      schemaVersion: APP_INFO.schemaVersion,
    },
  });

  return {
    journalMode,
    schemaVersion: metadata.schemaVersion,
  };
}
