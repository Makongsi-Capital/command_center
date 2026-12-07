import type { CrossUnitRequest, Opportunity } from '@cc/contracts';
import { Elysia } from 'elysia';
import { getDatabase } from '../lib/db';
import { envelope } from '../lib/http/envelope';
import { requestIdPlugin } from '../lib/http/plugins';

export const workRoutes = new Elysia({ name: 'work', tags: ['work'] })
  .use(requestIdPlugin)
  .get(
    '/requests',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.crossUnitRequest.findMany({
        include: {
          fromUnit: true,
          toUnit: true,
          events: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: { updatedAt: 'desc' },
      });

      const data: CrossUnitRequest[] = rows.map((row) => ({
        id: row.id,
        number: row.number,
        type: row.requestType,
        title: row.title,
        from_unit: row.fromUnit.code,
        to_unit: row.toUnit.code,
        status: row.status,
        priority: row.priority,
        due_date: row.dueDate?.toISOString() ?? '',
        owner: row.ownerLabel,
        value: row.value === null ? null : Number(row.value),
        updated_at: row.updatedAt.toISOString(),
        events: row.events.map((event) => ({
          id: event.id,
          status: event.status,
          note: event.note,
          actor: event.actorLabel,
          created_at: event.createdAt.toISOString(),
        })),
      }));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Request lintas unit terbaru' } },
  )
  .get(
    '/opportunities',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.opportunitySignal.findMany({
        include: { sourceUnit: true, ownerUnit: true },
        orderBy: { updatedAt: 'desc' },
      });

      const data: Opportunity[] = rows.map((row) => ({
        id: row.id,
        title: row.title,
        source_unit: row.sourceUnit.code,
        owner_unit: row.ownerUnit.code,
        value: Number(row.value),
        confidence: row.confidence,
        status: row.status,
        updated_at: row.updatedAt.toISOString(),
      }));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Sinyal opportunity lintas unit' } },
  );
