-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INVITED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "UnitStatus" AS ENUM ('UNREGISTERED', 'PENDING', 'CONFORMANT', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "KpiDirection" AS ENUM ('HIGHER_IS_BETTER', 'LOWER_IS_BETTER');

-- CreateEnum
CREATE TYPE "KpiSourceType" AS ENUM ('MANUAL', 'BU_API');

-- CreateEnum
CREATE TYPE "KpiPeriodStatus" AS ENUM ('OPEN', 'LOCKED', 'CLOSED');

-- CreateEnum
CREATE TYPE "KpiActualStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "WorkItemPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "WorkItemStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SyncRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCESS', 'FAILED', 'PARTIAL');

-- CreateEnum
CREATE TYPE "RequestType" AS ENUM ('MANPOWER', 'MATERIAL', 'SPECIALIST', 'DESIGN', 'RND', 'PAYMENT', 'GENERAL');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'ACCEPTED', 'IN_PROGRESS', 'DELIVERED', 'CLOSED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RequestPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "OpportunityStatus" AS ENUM ('NEW', 'QUALIFYING', 'PURSUING', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "NotificationPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "user_id" TEXT NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_active_at" TIMESTAMPTZ,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "units" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "app_url" TEXT NOT NULL DEFAULT '',
    "status" "UnitStatus" NOT NULL DEFAULT 'PENDING',
    "capabilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "openapi_version" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_unit_roles" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "unit_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,

    CONSTRAINT "user_unit_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "positions" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department" TEXT,
    "level" TEXT,
    "stage" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "position_kpis" (
    "id" UUID NOT NULL,
    "position_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "target" DECIMAL(20,4) NOT NULL,
    "unit_label" TEXT NOT NULL,
    "weight" DECIMAL(6,2) NOT NULL,
    "direction" "KpiDirection" NOT NULL,
    "source_type" "KpiSourceType" NOT NULL,

    CONSTRAINT "position_kpis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_positions" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "position_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL,
    "ended_at" TIMESTAMPTZ,

    CONSTRAINT "user_positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kpi_periods" (
    "id" UUID NOT NULL,
    "period" TEXT NOT NULL,
    "status" "KpiPeriodStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kpi_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kpi_actuals" (
    "id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "kpi_code" TEXT NOT NULL,
    "actual_value" DECIMAL(20,4) NOT NULL,
    "status" "KpiActualStatus" NOT NULL DEFAULT 'DRAFT',
    "verified_by" TEXT,
    "verified_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "kpi_actuals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kpi_scores" (
    "id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "unit_code" TEXT NOT NULL,
    "position_label" TEXT NOT NULL,
    "score" DECIMAL(6,2) NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "calculated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "kpi_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_items" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "unit_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "priority" "WorkItemPriority" NOT NULL DEFAULT 'NORMAL',
    "status" "WorkItemStatus" NOT NULL DEFAULT 'TODO',
    "due_date" TIMESTAMPTZ,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "work_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_clients" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "client_id" TEXT NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "service_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_cursors" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "stream" TEXT NOT NULL,
    "cursor" TEXT NOT NULL,
    "last_synced_at" TIMESTAMPTZ NOT NULL,
    "pending_records" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "sync_cursors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_runs" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "stream" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL,
    "finished_at" TIMESTAMPTZ,
    "status" "SyncRunStatus" NOT NULL DEFAULT 'QUEUED',
    "records" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "sync_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_errors" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "request_id" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "error_code" TEXT NOT NULL,
    "raw_payload" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_errors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_deliveries" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "event_id" TEXT NOT NULL,
    "signature_valid" BOOLEAN NOT NULL,
    "payload" JSONB NOT NULL,
    "received_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "key" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "response" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "cross_unit_requests" (
    "id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "request_type" "RequestType" NOT NULL,
    "title" TEXT NOT NULL,
    "from_unit_id" UUID NOT NULL,
    "to_unit_id" UUID NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'DRAFT',
    "priority" "RequestPriority" NOT NULL DEFAULT 'NORMAL',
    "due_date" TIMESTAMPTZ,
    "created_by" TEXT,
    "owner_label" TEXT NOT NULL,
    "value" DECIMAL(20,2),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "cross_unit_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_events" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "status" "RequestStatus" NOT NULL,
    "note" TEXT NOT NULL,
    "actor_label" TEXT NOT NULL,
    "actor_id" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunity_signals" (
    "id" UUID NOT NULL,
    "source_unit_id" UUID NOT NULL,
    "owner_unit_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "value" DECIMAL(20,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'IDR',
    "confidence" INTEGER NOT NULL,
    "status" "OpportunityStatus" NOT NULL DEFAULT 'NEW',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "opportunity_signals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" TEXT,
    "unit_id" UUID,
    "type" TEXT NOT NULL,
    "priority" "NotificationPriority" NOT NULL DEFAULT 'NORMAL',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "read_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" TEXT,
    "actor_name" TEXT NOT NULL,
    "unit_id" UUID,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "request_id" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cache_unit_summaries" (
    "id" UUID NOT NULL,
    "source_unit_id" UUID NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_version" TEXT NOT NULL,
    "synced_at" TIMESTAMPTZ NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "cache_unit_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cache_finance_entries" (
    "id" UUID NOT NULL,
    "source_unit_id" UUID NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_version" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "synced_at" TIMESTAMPTZ NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "cache_finance_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cache_projects" (
    "id" UUID NOT NULL,
    "source_unit_id" UUID NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_version" TEXT NOT NULL,
    "synced_at" TIMESTAMPTZ NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "cache_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cache_intercompany" (
    "id" UUID NOT NULL,
    "source_unit_id" UUID NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_version" TEXT NOT NULL,
    "synced_at" TIMESTAMPTZ NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "cache_intercompany_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cache_obligations" (
    "id" UUID NOT NULL,
    "source_unit_id" UUID NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_version" TEXT NOT NULL,
    "synced_at" TIMESTAMPTZ NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "cache_obligations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "units_code_key" ON "units"("code");

-- CreateIndex
CREATE UNIQUE INDEX "units_slug_key" ON "units"("slug");

-- CreateIndex
CREATE INDEX "user_unit_roles_unit_id_idx" ON "user_unit_roles"("unit_id");

-- CreateIndex
CREATE INDEX "user_unit_roles_role_id_idx" ON "user_unit_roles"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_unit_roles_user_id_unit_id_role_id_key" ON "user_unit_roles"("user_id", "unit_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "positions_unit_id_code_key" ON "positions"("unit_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "position_kpis_position_id_code_key" ON "position_kpis"("position_id", "code");

-- CreateIndex
CREATE INDEX "user_positions_user_id_idx" ON "user_positions"("user_id");

-- CreateIndex
CREATE INDEX "user_positions_position_id_idx" ON "user_positions"("position_id");

-- CreateIndex
CREATE UNIQUE INDEX "kpi_periods_period_key" ON "kpi_periods"("period");

-- CreateIndex
CREATE INDEX "kpi_actuals_period_id_idx" ON "kpi_actuals"("period_id");

-- CreateIndex
CREATE UNIQUE INDEX "kpi_actuals_period_id_user_id_kpi_code_key" ON "kpi_actuals"("period_id", "user_id", "kpi_code");

-- CreateIndex
CREATE INDEX "kpi_scores_period_id_idx" ON "kpi_scores"("period_id");

-- CreateIndex
CREATE UNIQUE INDEX "kpi_scores_period_id_user_id_key" ON "kpi_scores"("period_id", "user_id");

-- CreateIndex
CREATE INDEX "work_items_user_id_status_idx" ON "work_items"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "service_clients_client_id_key" ON "service_clients"("client_id");

-- CreateIndex
CREATE INDEX "service_clients_unit_id_idx" ON "service_clients"("unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "sync_cursors_unit_id_stream_key" ON "sync_cursors"("unit_id", "stream");

-- CreateIndex
CREATE INDEX "sync_runs_unit_id_started_at_idx" ON "sync_runs"("unit_id", "started_at");

-- CreateIndex
CREATE INDEX "sync_runs_status_started_at_idx" ON "sync_runs"("status", "started_at");

-- CreateIndex
CREATE INDEX "integration_errors_unit_id_created_at_idx" ON "integration_errors"("unit_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_deliveries_unit_id_event_id_key" ON "webhook_deliveries"("unit_id", "event_id");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "cross_unit_requests_number_key" ON "cross_unit_requests"("number");

-- CreateIndex
CREATE INDEX "cross_unit_requests_status_idx" ON "cross_unit_requests"("status");

-- CreateIndex
CREATE INDEX "cross_unit_requests_from_unit_id_idx" ON "cross_unit_requests"("from_unit_id");

-- CreateIndex
CREATE INDEX "cross_unit_requests_to_unit_id_idx" ON "cross_unit_requests"("to_unit_id");

-- CreateIndex
CREATE INDEX "request_events_request_id_created_at_idx" ON "request_events"("request_id", "created_at");

-- CreateIndex
CREATE INDEX "opportunity_signals_status_idx" ON "opportunity_signals"("status");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "cache_unit_summaries_synced_at_idx" ON "cache_unit_summaries"("synced_at");

-- CreateIndex
CREATE UNIQUE INDEX "cache_unit_summaries_source_unit_id_source_id_key" ON "cache_unit_summaries"("source_unit_id", "source_id");

-- CreateIndex
CREATE INDEX "cache_finance_entries_period_idx" ON "cache_finance_entries"("period");

-- CreateIndex
CREATE UNIQUE INDEX "cache_finance_entries_source_unit_id_source_id_key" ON "cache_finance_entries"("source_unit_id", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "cache_projects_source_unit_id_source_id_key" ON "cache_projects"("source_unit_id", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "cache_intercompany_source_unit_id_source_id_key" ON "cache_intercompany"("source_unit_id", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "cache_obligations_source_unit_id_source_id_key" ON "cache_obligations"("source_unit_id", "source_id");

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_unit_roles" ADD CONSTRAINT "user_unit_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_unit_roles" ADD CONSTRAINT "user_unit_roles_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_unit_roles" ADD CONSTRAINT "user_unit_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_kpis" ADD CONSTRAINT "position_kpis_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_positions" ADD CONSTRAINT "user_positions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_positions" ADD CONSTRAINT "user_positions_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_actuals" ADD CONSTRAINT "kpi_actuals_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "kpi_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_actuals" ADD CONSTRAINT "kpi_actuals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_actuals" ADD CONSTRAINT "kpi_actuals_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_scores" ADD CONSTRAINT "kpi_scores_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "kpi_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kpi_scores" ADD CONSTRAINT "kpi_scores_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_clients" ADD CONSTRAINT "service_clients_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_cursors" ADD CONSTRAINT "sync_cursors_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_errors" ADD CONSTRAINT "integration_errors_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cross_unit_requests" ADD CONSTRAINT "cross_unit_requests_from_unit_id_fkey" FOREIGN KEY ("from_unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cross_unit_requests" ADD CONSTRAINT "cross_unit_requests_to_unit_id_fkey" FOREIGN KEY ("to_unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cross_unit_requests" ADD CONSTRAINT "cross_unit_requests_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_events" ADD CONSTRAINT "request_events_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "cross_unit_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_events" ADD CONSTRAINT "request_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_signals" ADD CONSTRAINT "opportunity_signals_source_unit_id_fkey" FOREIGN KEY ("source_unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_signals" ADD CONSTRAINT "opportunity_signals_owner_unit_id_fkey" FOREIGN KEY ("owner_unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cache_unit_summaries" ADD CONSTRAINT "cache_unit_summaries_source_unit_id_fkey" FOREIGN KEY ("source_unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cache_finance_entries" ADD CONSTRAINT "cache_finance_entries_source_unit_id_fkey" FOREIGN KEY ("source_unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cache_projects" ADD CONSTRAINT "cache_projects_source_unit_id_fkey" FOREIGN KEY ("source_unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cache_intercompany" ADD CONSTRAINT "cache_intercompany_source_unit_id_fkey" FOREIGN KEY ("source_unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cache_obligations" ADD CONSTRAINT "cache_obligations_source_unit_id_fkey" FOREIGN KEY ("source_unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
