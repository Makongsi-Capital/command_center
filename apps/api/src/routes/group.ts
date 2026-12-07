import type {
  Alert,
  FinanceByUnit,
  FinanceEntryPayload,
  FinanceOverview,
  GroupSummary,
  IntercompanyInvoice,
  Obligation,
  Project,
  UnitHealth,
  UnitSummaryPayload,
} from '@cc/contracts';
import { Elysia, t } from 'elysia';
import { getDatabase } from '../lib/db';
import { envelope } from '../lib/http/envelope';
import { requestIdPlugin } from '../lib/http/plugins';

const currentPeriod = (): string => new Date().toISOString().slice(0, 7);

export const groupRoutes = new Elysia({ name: 'group', tags: ['group'] })
  .use(requestIdPlugin)
  .get(
    '/group/summary',
    async ({ requestId }) => {
      const db = getDatabase();

      const [units, openRequests, invoices] = await Promise.all([
        db.unit.findMany({
          orderBy: { code: 'asc' },
          include: { cacheSummaries: { orderBy: { syncedAt: 'desc' }, take: 1 } },
        }),
        db.crossUnitRequest.count({
          where: { status: { notIn: ['CLOSED', 'REJECTED'] } },
        }),
        db.cacheIntercompany.findMany(),
      ]);

      const rows = units.map((unit) => ({
        unit,
        summary: (unit.cacheSummaries[0]?.payload ?? {}) as Partial<UnitSummaryPayload>,
      }));

      const total = (pick: (summary: Partial<UnitSummaryPayload>) => number | undefined): number =>
        rows.reduce((sum, row) => sum + (pick(row.summary) ?? 0), 0);

      const intercompanyRevenue = total((summary) => summary.intercompany);
      const revenue = total((summary) => summary.revenue);

      const unitHealth: UnitHealth[] = rows.map(({ unit, summary }) => ({
        unit_code: unit.code,
        unit_name: unit.name,
        status: unit.status,
        last_synced_at: summary.last_synced_at ?? null,
        stale_since: summary.stale_since ?? null,
        revenue: summary.revenue ?? 0,
        active_projects: summary.active_projects ?? 0,
      }));

      const alerts: Alert[] = [];

      for (const { unit, summary } of rows) {
        const errors = summary.open_errors ?? 0;

        if (errors > 0) {
          alerts.push({
            id: `unit-${unit.code}-errors`,
            severity: errors >= 3 ? 'critical' : 'warning',
            title: `Sinkronisasi ${unit.code} gagal ${errors}× dalam 24 jam`,
            detail: 'Periksa endpoint BU, cursor, dan log integrasi terakhir.',
            unit_code: unit.code,
            created_at: summary.last_error_at ?? summary.last_synced_at ?? new Date().toISOString(),
          });
        }

        if (summary.stale_since) {
          alerts.push({
            id: `unit-${unit.code}-stale`,
            severity: 'warning',
            title: `Data ${unit.code} melewati batas stale`,
            detail: 'Ringkasan unit belum diperbarui; jadwalkan sinkronisasi ulang.',
            unit_code: unit.code,
            created_at: summary.stale_since,
          });
        }
      }

      for (const invoice of invoices) {
        const payload = invoice.payload as Partial<IntercompanyInvoice>;
        const difference = payload.difference ?? 0;
        if (difference <= 0) continue;

        alerts.push({
          id: `invoice-${payload.id ?? invoice.sourceId}`,
          severity: 'warning',
          title: `Selisih invoice antar unit Rp ${difference.toLocaleString('id-ID')}`,
          detail: `${payload.from_unit ?? '—'} → ${payload.to_unit ?? '—'} (${payload.number ?? invoice.sourceId})`,
          ...(payload.to_unit ? { unit_code: payload.to_unit } : {}),
          created_at: payload.issued_at ?? invoice.syncedAt.toISOString(),
        });
      }

      alerts.sort((left, right) => right.created_at.localeCompare(left.created_at));

      const data: GroupSummary = {
        generated_at: new Date().toISOString(),
        external_revenue: revenue - intercompanyRevenue,
        intercompany_revenue: intercompanyRevenue,
        receivables: total((summary) => summary.receivables),
        payables: total((summary) => summary.payables),
        cash: total((summary) => summary.cash),
        active_projects: total((summary) => summary.active_projects),
        open_requests: openRequests,
        alerts: alerts.slice(0, 6),
        units: unitHealth,
      };

      return envelope(data, requestId);
    },
    { detail: { summary: 'Ringkasan konsolidasi grup' } },
  )
  .get(
    '/group/finance',
    async ({ requestId, query }) => {
      const db = getDatabase();
      const entries = await db.cacheFinanceEntry.findMany({ include: { unit: true } });

      const periods = [...new Set(entries.map((entry) => entry.period))].sort((left, right) =>
        right.localeCompare(left),
      );
      const selected =
        query.period && periods.includes(query.period)
          ? query.period
          : (periods[0] ?? currentPeriod());

      const rows = entries
        .filter((entry) => entry.period === selected)
        .map((entry) => ({
          unit: entry.unit,
          payload: entry.payload as Partial<FinanceEntryPayload>,
        }));

      const byUnit: FinanceByUnit[] = rows
        .map(({ unit, payload }) => ({
          unit_code: unit.code,
          unit_name: unit.name,
          revenue: payload.revenue ?? 0,
          intercompany: payload.intercompany ?? 0,
          cost: payload.cost ?? 0,
        }))
        .sort((left, right) => right.revenue - left.revenue);

      const sum = (pick: (payload: Partial<FinanceEntryPayload>) => number | undefined): number =>
        rows.reduce((total, row) => total + (pick(row.payload) ?? 0), 0);

      const revenue = sum((payload) => payload.revenue);
      const elimination = sum((payload) => payload.elimination);

      const data: FinanceOverview = {
        period: selected,
        revenue,
        intercompany: sum((payload) => payload.intercompany),
        elimination,
        consolidated: revenue - elimination,
        by_unit: byUnit,
      };

      return envelope(data, requestId);
    },
    {
      query: t.Object({ period: t.Optional(t.String({ pattern: '^\\d{4}-\\d{2}$' })) }),
      detail: { summary: 'Konsolidasi keuangan grup per periode' },
    },
  )
  .get(
    '/group/projects',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.cacheProject.findMany();

      const data = rows
        .map((row) => row.payload as unknown as Project)
        .sort((left, right) => right.updated_at.localeCompare(left.updated_at));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Proyek lintas unit dari cache BU' } },
  )
  .get(
    '/group/intercompany',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.cacheIntercompany.findMany();

      const data = rows
        .map((row) => row.payload as unknown as IntercompanyInvoice)
        .sort((left, right) => right.issued_at.localeCompare(left.issued_at));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Tagihan antar unit dari cache BU' } },
  )
  .get(
    '/group/obligations',
    async ({ requestId }) => {
      const db = getDatabase();
      const rows = await db.cacheObligation.findMany();

      const data = rows
        .map((row) => row.payload as unknown as Obligation)
        .sort((left, right) => left.due_at.localeCompare(right.due_at));

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Kewajiban unit dari cache BU' } },
  );
