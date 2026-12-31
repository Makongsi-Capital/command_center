# @cc/worker — Command Center Worker

Consumer **cc-worker** berbasis [pg-boss] di Bun. Tugasnya memproses `sync_runs` berstatus
`QUEUED` yang dibuat cc-api (`POST /v1/integrations/sync`) atau oleh jadwal internal:
membaca change feed L1 Business Unit (`GET /v1/changes`), memetakan event ke cache Command
Center, menyimpan cursor per `(unit, stream)`, dan mencatat error/ringkasan unit.

## Menjalankan

```bash
# dari root repositori
bun install
cp .env.example .env
bun run docker:dev
bun run db:migrate
bun run db:seed
bun run dev:worker
```

Worker memakai `DATABASE_URL` yang sama dengan cc-api; pg-boss membuat schema sendiri
(`PG_BOSS_SCHEMA`, default `pgboss`) sehingga tidak mengganggu tabel aplikasi.

## Alur sinkronisasi

1. `integration.tick` (jadwal `SYNC_INTERVAL_MINUTES`) membuat `sync_runs` QUEUED untuk unit
   `ACTIVE`/`CONFORMANT` yang belum punya run aktif.
2. Sweep dispatch (saat start + setiap `SYNC_POLL_SECONDS`) dan jadwal menit `integration.dispatch`
   mengubah run QUEUED menjadi job `integration.sync`.
3. `integration.sync` mengklaim run (`QUEUED → RUNNING`), membaca cursor, memanggil
   `/v1/changes?since=…&cursor=…&limit=…` halaman demi halaman, lalu:
   - memetakan `project`, `finance_entry`, `intercompany_transaction`, `obligation` ke
     `cache_projects`, `cache_finance_entries`, `cache_intercompany`, `cache_obligations`;
   - entity lain yang tidak punya tabel cache diabaikan, tetapi cursor tetap maju;
   - commit per halaman, lalu menyimpan cursor baru (`max(updated_at)`).
4. Kegagalan upstream di-retry dengan exponential backoff + jitter (menghormati `Retry-After`),
   `410 CURSOR_EXPIRED` memicu full backfill otomatis. Setelah batas retry habis, run ditandai
   `FAILED`, `integration_errors` bertambah, dan ringkasan unit menaikkan `open_errors`/`stale_since`.

Overlap 5 menit (`SYNC_OVERLAP_SECONDS`) diterapkan saat memakai cursor lama; tanpa cursor,
sinkronisasi dimulai dari epoch (full backfill).

## Variabel environment

| Variabel | Default | Fungsi |
|---|---|---|
| `DATABASE_URL` | — | PostgreSQL (wajib) |
| `LOG_LEVEL` | `info` | Level Pino |
| `PG_BOSS_SCHEMA` | `pgboss` | Schema pg-boss |
| `SYNC_POLL_SECONDS` | `15` | Interval sweep antrean QUEUED |
| `SYNC_INTERVAL_MINUTES` | `5` | Interval jadwal run incremental |
| `SYNC_BATCH_SIZE` | `100` | `limit` halaman change feed |
| `SYNC_MAX_PAGES` | `20` | Batas halaman per run (selebihnya `PARTIAL`) |
| `SYNC_MAX_RETRIES` | `5` | Retry maksimum per request |
| `SYNC_RETRY_BASE_MS` | `500` | Basis backoff retry |
| `SYNC_OVERLAP_SECONDS` | `300` | Overlap watermark saat memakai cursor |
| `INTEGRATION_TIMEOUT_MS` | `10000` | Timeout request ke BU |
| `BU_AUTH_TOKEN_URL` / `BU_CLIENT_ID` / `BU_CLIENT_SECRET` / `BU_SCOPE` | — / — / — / `bu.read` | OAuth2 client credentials ke BU; tanpa nilai, request dikirim tanpa `Authorization` (development/mock) |

## Struktur

```text
apps/worker/
├── src/
│   ├── index.ts      # wiring pg-boss: queue, worker, jadwal, graceful shutdown
│   ├── env.ts        # validasi env (Zod) + loader .env root
│   ├── logger.ts     # Pino + redaksi
│   ├── bu-client.ts  # klien L1 BU: OAuth2, retry/backoff, validasi envelope
│   ├── mappers.ts    # event change feed → mutasi cache (DTO @cc/contracts)
│   ├── store.ts      # SyncStore + implementasi Prisma (claim, cursor, upsert, audit)
│   └── sync.ts       # orkestrasi processSyncRun + dispatch antrean
└── test/             # unit test BuClient, mapper, dan pipeline (store in-memory)
```

## Perintah

| Perintah | Fungsi |
|---|---|
| `bun run dev` | Watch mode |
| `bun run start` | Jalankan tanpa watch |
| `bun run typecheck` | `tsc --noEmit` |
| `bun test` | Unit test |

[pg-boss]: https://github.com/timgit/pg-boss
