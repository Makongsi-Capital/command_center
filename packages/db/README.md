# @cc/db — Prisma 7

Paket database Command Center: schema Prisma, migration, seed, dan factory `PrismaClient` dengan
driver adapter PostgreSQL (`@prisma/adapter-pg`).

## Menjalankan

```bash
# dari root repositori
bun run docker:dev     # PostgreSQL 18 (127.0.0.1:5434)
bun run db:generate    # otomatis saat bun install (postinstall)
bun run db:migrate
bun run db:seed
```

`prisma.config.ts` memakai `DATABASE_URL` bila tersedia, atau default development
`postgresql://cc:cc@localhost:5434/cc`. Prisma CLI tidak memuat `.env` otomatis, jadi produksi/CI
wajib mengekspor `DATABASE_URL` (dan opsional `SHADOW_DATABASE_URL`).

## Pemakaian

```ts
import { createPrismaClient } from '@cc/db';

const prisma = createPrismaClient({ connectionString: process.env.DATABASE_URL! });
```

`packages/db/generated/prisma` dihasilkan oleh `prisma generate` dan tidak di-commit
(`packages/db/generated/` ada di `.gitignore`). Frontend **tidak** boleh mengimpor paket ini;
gunakan `@cc/contracts` secara type-only.

## Cakupan schema

- **Identitas & organisasi:** `user` (kompatibel Better Auth), `user_profiles`, `roles`,
  `permissions`, `role_permissions`, `units`, `user_unit_roles`, `positions`, `position_kpis`,
  `user_positions`.
- **KPI & pekerjaan:** `kpi_periods`, `kpi_actuals`, `kpi_scores`, `work_items`.
- **Integrasi:** `service_clients`, `sync_cursors`, `sync_runs`, `integration_errors`,
  `webhook_deliveries`, `idempotency_keys`.
- **Workflow:** `cross_unit_requests`, `request_events`, `opportunity_signals`, `notifications`,
  `audit_logs`.
- **Cache BU (JSONB payload):** `cache_unit_summaries`, `cache_finance_entries`, `cache_projects`,
  `cache_intercompany`, `cache_obligations`. Setiap baris menyimpan `source_unit_id`, `source_id`,
  `source_version`, dan `synced_at`; cache bukan sumber kebenaran.

Tabel `session`, `account`, dan `verification` sengaja belum dibuat karena dimiliki Better Auth dan
akan ditambahkan lewat `auth:generate` saat autentikasi diintegrasikan.

## Seed

`prisma/seed.ts` mengisi 8 unit (termasuk GROUP), 5 role, 7 pengguna, posisi/KPI, 6 proyek,
5 request lintas unit, 5 invoice antar unit, kewajiban, notifikasi, audit, cursor, dan sync run.
Seed menolak berjalan pada `NODE_ENV=production` dan bersifat idempotent karena membersihkan tabel
terlebih dahulu.
