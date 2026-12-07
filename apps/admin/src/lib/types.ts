/**
 * Tipe domain admin berasal dari `@cc/contracts` agar kontrak API dan UI tidak
 * menyimpang. Paket itu hanya diimpor sebagai type; tidak ada runtime Prisma.
 */
export type {
  Alert,
  AuditEntry,
  CrossUnitRequest,
  FinanceByUnit,
  FinanceOverview,
  GroupSummary,
  IntegrationStatus,
  IntercompanyInvoice,
  KpiDefinition,
  KpiScoreRow,
  Notification,
  Obligation,
  Opportunity,
  Project,
  RequestEvent,
  RequestStatus,
  Role,
  Unit,
  UnitHealth,
  UnitStatus,
  UserRecord,
} from '@cc/contracts';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  roles: string[];
  units?: string[];
}

export interface ApiResult<T> {
  data: T;
  demo: boolean;
  error: string | null;
}
