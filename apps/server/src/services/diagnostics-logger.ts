import fs from 'node:fs';
import path from 'node:path';
import { sanitizeDiagnosticObject, sanitizeDiagnosticText } from '@zinc/shared';

export interface StructuredLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  event: string;
  requestId?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  code?: string;
  durationMs?: number;
  message?: string;
  stack?: string;
  userId?: string;
  context?: unknown;
}

export class RotatingJsonlLogger {
  private readonly logsDir: string;
  private readonly baseFilename: string;
  private readonly maxFileBytes: number;
  private readonly maxFiles: number;

  constructor(
    logsDir: string,
    options?: {
      baseFilename?: string;
      maxFileBytes?: number;
      maxFiles?: number;
    },
  ) {
    this.logsDir = logsDir;
    this.baseFilename = options?.baseFilename ?? 'zinc-server.log';
    this.maxFileBytes = options?.maxFileBytes ?? 2 * 1024 * 1024; // 2 MB
    this.maxFiles = options?.maxFiles ?? 5;
    fs.mkdirSync(this.logsDir, { recursive: true });
  }

  get activeFilePath(): string {
    return path.join(this.logsDir, `${this.baseFilename}.jsonl`);
  }

  private rotatedFilePath(index: number): string {
    return path.join(this.logsDir, `${this.baseFilename}.${index}.jsonl`);
  }

  private rotateIfNeeded(nextBytes: number): void {
    try {
      if (!fs.existsSync(this.activeFilePath)) return;
      const stats = fs.statSync(this.activeFilePath);
      if (stats.size + nextBytes < this.maxFileBytes) return;

      for (let i = this.maxFiles - 1; i >= 1; i -= 1) {
        const src = i === 1 ? this.activeFilePath : this.rotatedFilePath(i - 1);
        const dest = this.rotatedFilePath(i);
        if (fs.existsSync(src)) {
          fs.renameSync(src, dest);
        }
      }
    } catch {
      // Não interrompe requisição se rotação falhar pontualmente
    }
  }

  write(entry: Omit<StructuredLogEntry, 'timestamp'>): void {
    const payload = sanitizeDiagnosticObject({
      timestamp: new Date().toISOString(),
      ...entry,
      ...(entry.message ? { message: sanitizeDiagnosticText(entry.message) } : {}),
      ...(entry.stack ? { stack: sanitizeDiagnosticText(entry.stack) } : {}),
    });

    const line = `${JSON.stringify(payload)}\n`;
    this.rotateIfNeeded(Buffer.byteLength(line, 'utf8'));
    try {
      fs.appendFileSync(this.activeFilePath, line, 'utf8');
    } catch {
      // Evita falha cascata caso disco esteja protegido
    }
  }

  readRecentLines(limit = 100): string[] {
    const files: string[] = [];
    if (fs.existsSync(this.activeFilePath)) {
      files.push(this.activeFilePath);
    }
    if (fs.existsSync(this.rotatedFilePath(1))) {
      files.push(this.rotatedFilePath(1));
    }

    const lines: string[] = [];
    for (const file of files) {
      try {
        const content = fs.readFileSync(file, 'utf8');
        const split = content
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (file === this.activeFilePath) {
          lines.push(...split);
        } else {
          lines.unshift(...split);
        }
      } catch {
        // ignora erro pontual de leitura
      }
    }

    return lines.slice(-limit).map((l) => sanitizeDiagnosticText(l));
  }

  findLinesForRequestId(requestId: string, maxLines = 15): string[] {
    if (!requestId) return [];
    const recent = this.readRecentLines(400);
    const matchIndexes: number[] = [];
    recent.forEach((line, idx) => {
      if (line.includes(requestId)) {
        matchIndexes.push(idx);
      }
    });

    if (matchIndexes.length === 0) {
      return recent.slice(-Math.min(maxLines, 8));
    }

    const first = Math.max(0, matchIndexes[0]! - 2);
    const last = Math.min(recent.length, matchIndexes[matchIndexes.length - 1]! + 3);
    return recent.slice(first, last).slice(-maxLines);
  }

  exportLogsText(limit = 500): string {
    return this.readRecentLines(limit).join('\n');
  }
}
