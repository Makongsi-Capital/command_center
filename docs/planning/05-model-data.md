# 05 — Model Data

> Kembali ke [index](./README.md) · [sebelumnya](./04-modul-fungsional.md) · [berikutnya](./06-spesifikasi-api.md)

---

## 1. Model data

Semua tabel memakai `uuid` untuk ID API, `timestamptz` untuk waktu, dan `deleted_at` bila perlu soft delete. Tabel cache BU menyimpan `source_unit`, `source_id`, `source_version`, `synced_at`, dan `payload` JSONB.

### Identitas dan organisasi

| Tabel | Field kunci | Catatan |
|---|---|---|
| `users` | `id`, `email`, `username`, `password_hash`, `status`, `last_login_at` | Unik pada email/username |
| `roles` | `id`, `code`, `name` | Role grup |
| `permissions` | `id`, `code` | Aksi granular |
| `role_permissions` | `role_id`, `permission_id` | Many-to-many |
| `units` | `id`, `code`, `name`, `slug`, `app_url`, `status` | Registry BU |
| `user_unit_roles` | `user_id`, `unit_id`, `role_id` | Role per unit |
| `positions` | `id`, `unit_id`, `code`, `name`, `department`, `level`, `stage` | Katalog posisi |
| `position_kpis` | `id`, `position_id`, `code`, `name`, `target`, `weight`, `direction`, `source_type` | Definisi KPI |
| `user_positions` | `user_id`, `position_id`, `started_at`, `ended_at` | Penugasan |

### KPI dan pekerjaan

| Tabel | Field kunci |
|---|---|
| `kpi_periods` | `id`, `period` (`YYYY-MM`), `status` |
| `kpi_actuals` | `id`, `period_id`, `user_id`, `kpi_code`, `actual_value`, `status`, `verified_by` |
| `kpi_scores` | `id`, `period_id`, `user_id`, `score`, `calculated_at` |
| `work_items` | `id`, `user_id`, `unit_id`, `title`, `priority`, `status`, `due_date`, `source` |

### Integrasi

| Tabel | Field kunci | Catatan |
|---|---|---|
| `service_clients` | `id`, `unit_id`, `client_id`, `secret_hash`, `scopes`, `active` | Untuk OAuth2 |
| `sync_cursors` | `unit_id`, `stream`, `cursor`, `last_synced_at` | Unik `(unit_id, stream)` |
| `sync_runs` | `id`, `unit_id`, `stream`, `started_at`, `finished_at`, `status`, `records`, `error` | Observability |
| `integration_errors` | `id`, `unit_id`, `request_id`, `entity`, `error_code`, `raw_payload`, `created_at` | Retensi 90 hari |
| `webhook_deliveries` | `id`, `unit_id`, `event_id`, `signature_valid`, `payload`, `received_at` | Dedupe 7 hari |
| `idempotency_keys` | `key`, `scope`, `response`, `created_at`, `expires_at` | 24 jam |
| `audit_logs` | `id`, `actor_id`, `unit_id`, `action`, `entity`, `entity_id`, `before`, `after`, `request_id`, `ip`, `created_at` | Append-only |

### Workflow lintas unit

| Tabel | Field kunci |
|---|---|
| `cross_unit_requests` | `id`, `from_unit`, `to_unit`, `request_type`, `title`, `status`, `priority`, `due_date`, `created_by`, `version` |
| `request_events` | `id`, `request_id`, `status`, `note`, `actor_id`, `created_at` |
| `opportunity_signals` | `id`, `source_unit`, `owner_unit`, `title`, `value`, `currency`, `confidence`, `status`, `version` |
| `notifications` | `id`, `user_id`, `unit_id`, `type`, `priority`, `title`, `body`, `link`, `read_at` |

### Cache BU

| Tabel | Isi |
|---|---|
| `cache_unit_summaries` | Ringkasan kesehatan/keuangan per unit |
| `cache_projects` | Proyek ternormalisasi |
| `cache_project_progress` | Progress per proyek/periode |
| `cache_finance_entries` | Entri keuangan ternormalisasi |
| `cache_obligations` | Kewajiban |
| `cache_intercompany` | Transaksi antar unit + `pair_id` |
| `cache_payment_requests` | Permintaan pembayaran |
| `cache_workers` | Ringkasan tenaga kerja |
| `cache_material_requests` | Ringkasan material |
| `cache_design_signals` | Sinyal desain |

**Aturan cache:**

- Cache bukan sumber kebenaran.
- Setiap baris wajib punya `source_unit`, `source_id`, `source_version`, `synced_at`.
- Data yang lebih lama dari `stale_after` ditandai `stale`.
- Jika unit gagal, tampilkan data terakhir + label `stale since`.

### Contoh potongan Prisma

> Potongan ilustratif. Enum, relasi, dan model lain didefinisikan di schema lengkap `packages/db/prisma/schema.prisma`.

```prisma
model Unit {
  id        String   @id @default(uuid()) @db.Uuid
  code      String   @unique
  name      String
  slug      String   @unique
  appUrl    String   @map("app_url")
  status    UnitStatus @default(PENDING)
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz

  roles     UserUnitRole[]
  positions Position[]

  @@map("units")
}

model SyncCursor {
  id           String   @id @default(uuid()) @db.Uuid
  unitId       String   @map("unit_id") @db.Uuid
  stream       String
  cursor       String
  lastSyncedAt DateTime @map("last_synced_at") @db.Timestamptz

  unit Unit @relation(fields: [unitId], references: [id])

  @@unique([unitId, stream])
  @@map("sync_cursors")
}
```

---
