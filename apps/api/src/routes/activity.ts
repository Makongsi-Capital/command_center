import type { AuditEntry, Notification } from '@cc/contracts';
import { Elysia } from 'elysia';
import { getDatabase } from '../lib/db';
import { envelope } from '../lib/http/envelope';
import { requestIdPlugin } from '../lib/http/plugins';

export const activityRoutes = new Elysia({ name: 'activity', tags: ['activity'] })
  .use(requestIdPlugin)
  .get(
    '/audit',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { unit: true },
      });

      const data: AuditEntry[] = rows.map((row) => ({
        id: row.id,
        actor: row.actorName,
        unit_code: row.unit?.code ?? null,
        action: row.action,
        entity: row.entity,
        entity_id: row.entityId,
        request_id: row.requestId,
        ip: row.ip,
        created_at: row.createdAt.toISOString(),
      }));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Audit log terbaru' } },
  )
  .get(
    '/notifications',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.notification.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      const data: Notification[] = rows.map((row) => ({
        id: row.id,
        type: row.type,
        priority: row.priority,
        title: row.title,
        body: row.body,
        link: row.link,
        read_at: row.readAt?.toISOString() ?? null,
        created_at: row.createdAt.toISOString(),
      }));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Notifikasi in-app' } },
  );
