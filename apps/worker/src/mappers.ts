import type { FinanceEntryPayload, IntercompanyInvoice, Obligation, Project } from '@cc/contracts';
import type { ChangeEvent, ChangeEventRecord } from './bu-client';
import type { CacheEntity, CacheMutation } from './store';

const SUPPORTED_ENTITIES = new Set<CacheEntity>([
  'project',
  'finance_entry',
  'intercompany_transaction',
  'obligation',
]);

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function versionOf(record: ChangeEventRecord): string {
  if (record.version !== undefined && record.version !== null) return String(record.version);
  return str(record.updated_at) || str(record.deleted_at) || '1';
}

function mapProjectStatus(status: string): Project['status'] {
  switch (status.toUpperCase()) {
    case 'ACTIVE':
      return 'ACTIVE';
    case 'ON_HOLD':
      return 'ON_HOLD';
    case 'COMPLETED':
    case 'CANCELLED':
      return 'COMPLETED';
    default:
      return 'PLANNING';
  }
}

export function mapProject(record: ChangeEventRecord): Project {
  const ownerUnit = str(record.owner_unit) || str(record.unit_code);
  const units = Array.isArray(record.units)
    ? record.units.map((value) => String(value))
    : ownerUnit
      ? [ownerUnit]
      : [];

  return {
    id: String(record.id),
    project_code: str(record.project_code) || String(record.id),
    name: str(record.name),
    owner_unit: ownerUnit,
    units,
    status: mapProjectStatus(str(record.status)),
    progress: num(record.progress ?? record.progress_pct),
    contract_value: num(record.value ?? record.contract_value),
    updated_at: str(record.updated_at ?? record.created_at) || new Date(0).toISOString(),
  };
}

export function mapFinanceEntry(record: ChangeEventRecord): {
  period: string;
  payload: FinanceEntryPayload;
} {
  const transactionDate = str(record.transaction_date ?? record.updated_at);
  const period = transactionDate.slice(0, 7) || new Date().toISOString().slice(0, 7);
  const amount = num(record.amount);
  const entryType = str(record.entry_type).toUpperCase();
  const sourceType = str(record.source_type).toUpperCase();
  const intercompany = sourceType === 'INTERCOMPANY' ? amount : 0;

  return {
    period,
    payload: {
      period,
      revenue: entryType === 'REVENUE' ? amount : 0,
      intercompany,
      cost: entryType === 'EXPENSE' ? amount : 0,
      elimination: intercompany,
    },
  };
}

function mapIntercompanyStatus(status: string): IntercompanyInvoice['status'] {
  switch (status.toUpperCase()) {
    case 'SETTLED':
      return 'PAID';
    case 'DISPUTED':
      return 'DISPUTED';
    case 'CONFIRMED':
    case 'OPEN':
      return 'SENT';
    default:
      return 'DRAFT';
  }
}

export function mapIntercompany(record: ChangeEventRecord): IntercompanyInvoice {
  const issuedAt = str(record.created_at ?? record.updated_at) || new Date(0).toISOString();

  return {
    id: String(record.id),
    pair_id: str(record.pair_id) || String(record.id),
    from_unit: str(record.seller_unit ?? record.from_unit),
    to_unit: str(record.buyer_unit ?? record.to_unit),
    number: str(record.number) || String(record.id),
    issued_at: issuedAt,
    due_at: str(record.due_at) || issuedAt,
    amount: num(record.value ?? record.amount),
    status: mapIntercompanyStatus(str(record.status)),
    difference: num(record.difference),
  };
}

function mapObligationKind(value: string): Obligation['kind'] {
  switch (value.toUpperCase()) {
    case 'HOLDING_LOAN':
      return 'LOAN';
    case 'TAX':
      return 'TAX';
    case 'RUMSY':
    case 'RUMANI':
    case 'TRADE_PAYABLE':
      return 'PAYABLE';
    default:
      return 'PAYABLE';
  }
}

function mapObligationStatus(value: string): Obligation['status'] {
  switch (value.toUpperCase()) {
    case 'SETTLED':
      return 'SETTLED';
    case 'OVERDUE':
      return 'OVERDUE';
    case 'DUE_SOON':
      return 'DUE_SOON';
    default:
      return 'OPEN';
  }
}

export function mapObligation(record: ChangeEventRecord): Obligation {
  const updatedAt = str(record.updated_at ?? record.created_at) || new Date(0).toISOString();

  return {
    id: String(record.id),
    unit_code: str(record.unit_code),
    counterparty: str(record.counterparty),
    kind: mapObligationKind(str(record.obligation_type)),
    due_at: str(record.due_date) || updatedAt,
    amount: num(record.outstanding_value ?? record.original_value),
    status: mapObligationStatus(str(record.status)),
  };
}

/**
 * Mengubah satu event change feed BU menjadi mutasi cache Command Center.
 * Entity yang tidak memiliki tabel cache (mis. `worker`, `material_request`)
 * diabaikan dan dikembalikan sebagai `null`; cursor tetap maju.
 */
export function mapChangeEvent(event: ChangeEvent): CacheMutation | null {
  const entity = event.entity as CacheEntity;
  if (!SUPPORTED_ENTITIES.has(entity)) return null;

  const record = event.record;
  const sourceId = String(record.id);
  const sourceVersion = versionOf(record);
  const isDelete = event.action === 'delete' || typeof record.deleted_at === 'string';

  if (isDelete) {
    return { kind: 'delete', entity, sourceId, sourceVersion };
  }

  switch (entity) {
    case 'project':
      return {
        kind: 'upsert',
        entity,
        sourceId,
        sourceVersion,
        payload: mapProject(record),
      };
    case 'finance_entry': {
      const { period, payload } = mapFinanceEntry(record);
      return { kind: 'upsert', entity, sourceId, sourceVersion, period, payload };
    }
    case 'intercompany_transaction':
      return {
        kind: 'upsert',
        entity,
        sourceId,
        sourceVersion,
        payload: mapIntercompany(record),
      };
    case 'obligation':
      return {
        kind: 'upsert',
        entity,
        sourceId,
        sourceVersion,
        payload: mapObligation(record),
      };
  }
}
