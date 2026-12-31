/**
 * DTO yang dipakai bersama cc-api dan cc-web/cc-admin.
 *
 * Kontrak eksternal memakai snake_case sesuai standar API Command Center.
 * Frontend hanya boleh `import type` dari paket ini.
 */

export type UnitStatus = 'UNREGISTERED' | 'PENDING' | 'CONFORMANT' | 'ACTIVE' | 'SUSPENDED';

export interface Unit {
  id: string;
  code: string;
  name: string;
  slug: string;
  type: string;
  status: UnitStatus;
  app_url: string;
  capabilities: string[];
  last_synced_at: string | null;
  stale_since: string | null;
  open_errors: number;
}

export interface UnitCreateInput {
  code: string;
  name: string;
  slug?: string;
  type: string;
  status?: UnitStatus;
  app_url?: string;
  capabilities?: string[];
  openapi_version?: string | null;
}

export interface UnitUpdateInput {
  name?: string;
  slug?: string;
  type?: string;
  status?: UnitStatus;
  app_url?: string;
  capabilities?: string[];
  openapi_version?: string | null;
}

export interface Alert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  unit_code?: string;
  created_at: string;
}

export interface UnitHealth {
  unit_code: string;
  unit_name: string;
  status: UnitStatus;
  last_synced_at: string | null;
  stale_since: string | null;
  revenue: number;
  active_projects: number;
}

export interface GroupSummary {
  generated_at: string;
  external_revenue: number;
  intercompany_revenue: number;
  receivables: number;
  payables: number;
  cash: number;
  active_projects: number;
  open_requests: number;
  alerts: Alert[];
  units: UnitHealth[];
}

export interface FinanceByUnit {
  unit_code: string;
  unit_name: string;
  revenue: number;
  intercompany: number;
  cost: number;
}

export interface FinanceOverview {
  period: string;
  revenue: number;
  intercompany: number;
  elimination: number;
  consolidated: number;
  by_unit: FinanceByUnit[];
}

export interface IntercompanyInvoice {
  id: string;
  pair_id: string;
  from_unit: string;
  to_unit: string;
  number: string;
  issued_at: string;
  due_at: string;
  amount: number;
  status: 'DRAFT' | 'SENT' | 'PARTIAL' | 'PAID' | 'DISPUTED';
  difference: number;
}

export interface Obligation {
  id: string;
  unit_code: string;
  counterparty: string;
  kind: 'PAYABLE' | 'RECEIVABLE' | 'TAX' | 'LOAN';
  due_at: string;
  amount: number;
  status: 'OPEN' | 'DUE_SOON' | 'OVERDUE' | 'SETTLED';
}

export interface Project {
  id: string;
  project_code: string;
  name: string;
  owner_unit: string;
  units: string[];
  status: 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED';
  progress: number;
  contract_value: number;
  updated_at: string;
}

export type RequestStatus =
  'DRAFT' | 'SUBMITTED' | 'ACCEPTED' | 'IN_PROGRESS' | 'DELIVERED' | 'CLOSED' | 'REJECTED';

export interface RequestEvent {
  id: string;
  status: RequestStatus;
  note: string;
  actor: string;
  created_at: string;
}

export interface CrossUnitRequest {
  id: string;
  number: string;
  type: 'MANPOWER' | 'MATERIAL' | 'SPECIALIST' | 'DESIGN' | 'RND' | 'PAYMENT' | 'GENERAL';
  title: string;
  from_unit: string;
  to_unit: string;
  status: RequestStatus;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  due_date: string;
  owner: string;
  value: number | null;
  updated_at: string;
  events: RequestEvent[];
}

export interface Opportunity {
  id: string;
  title: string;
  source_unit: string;
  owner_unit: string;
  value: number;
  confidence: number;
  status: 'NEW' | 'QUALIFYING' | 'PURSUING' | 'WON' | 'LOST';
  updated_at: string;
}

export interface KpiDefinition {
  id: string;
  code: string;
  name: string;
  unit_code: string;
  target: number;
  unit: string;
  direction: 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER';
  weight: number;
  source_type: 'MANUAL' | 'BU_API';
}

export interface KpiScoreRow {
  user_id: string;
  user_name: string;
  unit_code: string;
  position: string;
  score: number;
  verified: boolean;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  roles: string[];
  units: string[];
  last_active_at: string | null;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
}

export interface Role {
  id: string;
  code: string;
  name: string;
  permissions: string[];
}

export interface AuditEntry {
  id: string;
  actor: string;
  unit_code: string | null;
  action: string;
  entity: string;
  entity_id: string;
  request_id: string;
  ip: string;
  created_at: string;
}

export interface Notification {
  id: string;
  type: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface IntegrationStatus {
  unit_code: string;
  unit_name: string;
  status: UnitStatus;
  openapi_version: string;
  last_sync_at: string | null;
  cursor: string | null;
  pending_records: number;
  failed_runs_24h: number;
  capabilities: string[];
}

export interface IntegrationSyncResult {
  queued: boolean;
  run_id: string;
  unit_code: string;
}

/** Payload JSONB `cache_unit_summaries`. */
export interface UnitSummaryPayload {
  revenue: number;
  intercompany: number;
  receivables: number;
  payables: number;
  cash: number;
  active_projects: number;
  last_synced_at: string | null;
  stale_since: string | null;
  open_errors: number;
  last_error_at: string | null;
}

/** Payload JSONB `cache_finance_entries`. */
export interface FinanceEntryPayload {
  period: string;
  revenue: number;
  intercompany: number;
  cost: number;
  elimination: number;
}
