import { describe, expect, it } from 'bun:test';
import type { ChangeEvent } from '../src/bu-client';
import { mapChangeEvent } from '../src/mappers';

describe('mapChangeEvent', () => {
  it('maps a project record to the cache DTO', () => {
    const mutation = mapChangeEvent({
      entity: 'project',
      action: 'upsert',
      record: {
        id: 'p1',
        project_code: 'MAW-1',
        name: 'Proyek',
        owner_unit: 'TAJAMA',
        origin: 'INTERNAL_MAW',
        value: 142_000_000_000,
        status: 'CANCELLED',
        updated_at: '2026-12-07T00:30:00.000Z',
        version: 7,
      },
    });

    expect(mutation).toEqual({
      kind: 'upsert',
      entity: 'project',
      sourceId: 'p1',
      sourceVersion: '7',
      payload: {
        id: 'p1',
        project_code: 'MAW-1',
        name: 'Proyek',
        owner_unit: 'TAJAMA',
        units: ['TAJAMA'],
        status: 'COMPLETED',
        progress: 0,
        contract_value: 142_000_000_000,
        updated_at: '2026-12-07T00:30:00.000Z',
      },
    });
  });

  it('derives finance period and intercompany elimination from finance_entry', () => {
    const mutation = mapChangeEvent({
      entity: 'finance_entry',
      record: {
        id: 'f1',
        entry_type: 'REVENUE',
        source_type: 'INTERCOMPANY',
        amount: 2500,
        transaction_date: '2026-11-15',
        updated_at: '2026-12-01T00:00:00.000Z',
        version: 3,
      },
    });

    expect(mutation).toEqual({
      kind: 'upsert',
      entity: 'finance_entry',
      sourceId: 'f1',
      sourceVersion: '3',
      period: '2026-11',
      payload: {
        period: '2026-11',
        revenue: 2500,
        intercompany: 2500,
        cost: 0,
        elimination: 2500,
      },
    });
  });

  it('maps intercompany transactions with seller/buyer and status translation', () => {
    const mutation = mapChangeEvent({
      entity: 'intercompany_transaction',
      record: {
        id: 'ic1',
        pair_id: 'pair-1',
        buyer_unit: 'ATI',
        seller_unit: 'KENDALI',
        value: 800,
        status: 'SETTLED',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-02T00:00:00.000Z',
      },
    });

    expect(mutation).toEqual({
      kind: 'upsert',
      entity: 'intercompany_transaction',
      sourceId: 'ic1',
      sourceVersion: '2026-12-02T00:00:00.000Z',
      payload: {
        id: 'ic1',
        pair_id: 'pair-1',
        from_unit: 'KENDALI',
        to_unit: 'ATI',
        number: 'ic1',
        issued_at: '2026-12-01T00:00:00.000Z',
        due_at: '2026-12-01T00:00:00.000Z',
        amount: 800,
        status: 'PAID',
        difference: 0,
      },
    });
  });

  it('maps obligations with kind and outstanding amount', () => {
    const mutation = mapChangeEvent({
      entity: 'obligation',
      record: {
        id: 'o1',
        unit_code: 'TAJAMA',
        obligation_type: 'HOLDING_LOAN',
        counterparty: 'MAW Group',
        original_value: 1000,
        outstanding_value: 600,
        status: 'SETTLED',
        updated_at: '2026-12-03T00:00:00.000Z',
      },
    });

    expect(mutation).toEqual({
      kind: 'upsert',
      entity: 'obligation',
      sourceId: 'o1',
      sourceVersion: '2026-12-03T00:00:00.000Z',
      payload: {
        id: 'o1',
        unit_code: 'TAJAMA',
        counterparty: 'MAW Group',
        kind: 'LOAN',
        due_at: '2026-12-03T00:00:00.000Z',
        amount: 600,
        status: 'SETTLED',
      },
    });
  });

  it('turns delete actions and tombstones into delete mutations', () => {
    const deleted: ChangeEvent = {
      entity: 'project',
      action: 'delete',
      record: { id: 'p1', deleted_at: '2026-12-01T00:00:00.000Z' },
    };
    const tombstone: ChangeEvent = {
      entity: 'project',
      record: { id: 'p2', deleted_at: '2026-12-01T00:00:00.000Z' },
    };

    expect(mapChangeEvent(deleted)).toEqual({
      kind: 'delete',
      entity: 'project',
      sourceId: 'p1',
      sourceVersion: '2026-12-01T00:00:00.000Z',
    });
    expect(mapChangeEvent(tombstone)).toEqual({
      kind: 'delete',
      entity: 'project',
      sourceId: 'p2',
      sourceVersion: '2026-12-01T00:00:00.000Z',
    });
  });

  it('ignores entities without a cache table', () => {
    expect(
      mapChangeEvent({
        entity: 'worker',
        action: 'upsert',
        record: { id: 'w1', name: 'Budi' },
      }),
    ).toBeNull();
  });
});
