import type { DatabaseClient, Prisma } from '@cc/db';
import { getPrincipal } from './auth/principal';
import type { AppLogger } from './logger';

export interface AuditRecordInput {
  request: Request;
  requestId: string;
  action: string;
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  unitId?: string | null;
  actor?: { id: string | null; name: string } | null;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return value as Prisma.InputJsonValue;
}

/**
 * Appends an audit row for a sensitive action. Failures are logged and never
 * break the caller (the action already succeeded or failed on its own terms).
 */
export async function writeAudit(
  db: DatabaseClient,
  logger: AppLogger,
  input: AuditRecordInput,
): Promise<void> {
  const principal = getPrincipal(input.request);
  const actor =
    input.actor ??
    (principal ? { id: principal.userId, name: principal.name } : { id: null, name: 'system' });

  try {
    await db.auditLog.create({
      data: {
        actorId: actor.id,
        actorName: actor.name,
        unitId: input.unitId ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        before: toJson(input.before),
        after: toJson(input.after),
        requestId: input.requestId,
        ip: clientIp(input.request),
      },
    });
  } catch (error) {
    logger.warn({ err: error, action: input.action, entity: input.entity }, 'audit write failed');
  }
}
