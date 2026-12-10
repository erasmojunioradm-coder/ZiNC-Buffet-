import type { PrismaClient } from '@prisma/client';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'tokenHash',
  'secret',
]);

function sanitizeAuditPayload(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditPayload(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k)) {
        out[k] = '[OMITIDO]';
      } else {
        out[k] = sanitizeAuditPayload(v);
      }
    }
    return out;
  }
  return value;
}

export interface RecordAuditInput {
  actorUserId?: string | null;
  actorName?: string;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  before?: unknown;
  after?: unknown;
  ipAddress?: string;
}

export async function recordAudit(prisma: PrismaClient, input: RecordAuditInput): Promise<void> {
  await prisma.auditLog.create({
    data: {
      companyId: 'singleton',
      actorUserId: input.actorUserId ?? null,
      actorName: input.actorName ?? 'Sistema',
      actorEmail: input.actorEmail ?? '',
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? '',
      summary: input.summary,
      beforeJson:
        input.before !== undefined ? JSON.stringify(sanitizeAuditPayload(input.before)) : null,
      afterJson:
        input.after !== undefined ? JSON.stringify(sanitizeAuditPayload(input.after)) : null,
      ipAddress: input.ipAddress ?? '',
    },
  });
}
