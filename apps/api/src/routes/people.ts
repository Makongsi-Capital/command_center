import type { KpiDefinition, KpiScoreRow, Role, UserRecord } from '@cc/contracts';
import { Elysia } from 'elysia';
import { getDatabase } from '../lib/db';
import { envelope } from '../lib/http/envelope';
import { requestIdPlugin } from '../lib/http/plugins';

export const peopleRoutes = new Elysia({ name: 'people', tags: ['people'] })
  .use(requestIdPlugin)
  .get(
    '/users',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.user.findMany({
        orderBy: { name: 'asc' },
        include: {
          profile: true,
          unitRoles: { include: { role: true, unit: true } },
        },
      });

      const data: UserRecord[] = rows.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        roles: [...new Set(row.unitRoles.map((assignment) => assignment.role.code))],
        units: [...new Set(row.unitRoles.map((assignment) => assignment.unit.code))],
        last_active_at: row.profile?.lastActiveAt?.toISOString() ?? null,
        status: row.profile?.status ?? 'ACTIVE',
      }));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Daftar pengguna Command Center' } },
  )
  .get(
    '/roles',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.role.findMany({
        orderBy: { code: 'asc' },
        include: { permissions: { include: { permission: true } } },
      });

      const data: Role[] = rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        permissions: row.permissions
          .map((entry) => entry.permission.code)
          .sort((left, right) => left.localeCompare(right)),
      }));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Role dan permission' } },
  )
  .get(
    '/kpi-definitions',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.positionKpi.findMany({
        orderBy: [{ code: 'asc' }],
        include: { position: { include: { unit: true } } },
      });

      const data: KpiDefinition[] = rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        unit_code: row.position.unit.code,
        target: Number(row.target),
        unit: row.unitLabel,
        direction: row.direction,
        weight: Number(row.weight),
        source_type: row.sourceType,
      }));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Definisi KPI per posisi' } },
  )
  .get(
    '/kpi-scores',
    async ({ requestId }) => {
      const db = getDatabase();
      const period = await db.kpiPeriod.findFirst({ orderBy: { period: 'desc' } });

      if (!period) return envelope([] as KpiScoreRow[], requestId);

      const rows = await db.kpiScore.findMany({
        where: { periodId: period.id },
        orderBy: { score: 'desc' },
        include: { user: true },
      });

      const data: KpiScoreRow[] = rows.map((row) => ({
        user_id: row.userId,
        user_name: row.user.name,
        unit_code: row.unitCode,
        position: row.positionLabel,
        score: Number(row.score),
        verified: row.verified,
      }));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Skor KPI periode terbaru' } },
  );
