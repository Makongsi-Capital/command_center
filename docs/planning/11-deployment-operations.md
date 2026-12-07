# 11 — Deployment & Operasional

> Kembali ke [index](./README.md) · [sebelumnya](./10-qa-testing.md) · [berikutnya](./12-roadmap-backlog-risiko.md)

---

## 1. DevOps dan deployment

### Compose

- `compose.dev.yml`: **hanya PostgreSQL 18** (+ pgAdmin opsional). Web, API, dan worker dijalankan dengan `bun --bun run dev` di host agar hot reload cepat.
- `compose.prod.yml`: seluruh service (web, api, worker, postgres, reverse proxy) dengan image immutable, healthcheck, resource limit, dan restart policy.
- `maw-internal` `internal: true`; `maw-public` untuk web/reverse proxy.
- Volume Postgres 18: `/var/lib/postgresql` (bukan `/var/lib/postgresql/data`).
- Migrasi dijalankan sebagai service `migrate` sekali jalan, bukan saat API start.

### Resource awal (indikatif)

| Service | CPU | Memory | Catatan |
|---|---|---|---|
| `cc-web` | 1 | 512 MB | SvelteKit SSR |
| `cc-api` | 1 | 512 MB | Elysia |
| `cc-worker` | 0.5 | 256 MB | pg-boss |
| `cc-postgres` | 2 | 2 GB | `shared_buffers` 512 MB |
| `reverse-proxy` | 0.5 | 256 MB | TLS |

### CI/CD

1. `bun install --frozen-lockfile`
2. `bun run lint`
3. `bun run typecheck`
4. `bun test`
5. `bun --bun run build`
6. Build image + scan
7. Migrasi staging
8. Deploy staging + smoke test
9. Approve
10. Migrasi produksi (job terkunci)
11. Deploy produksi + smoke test
12. Rollback jika gagal

### Backup dan pemulihan

- Full backup harian + WAL archiving.
- Retensi 30 hari.
- Uji restore kuartalan.
- RPO ≤ 15 menit; RTO ≤ 4 jam (target awal).
- Simpan backup di host/lokasi terpisah.

### Kapasitas awal (indikatif)

| Komponen | Awal | Skala berikutnya |
|---|---|---|
| Host Docker | 4 vCPU, 8 GB RAM, 100 GB SSD | 8 vCPU, 16 GB RAM, 500 GB SSD |
| PostgreSQL | 2 vCPU, 2 GB RAM, 50 GB | 4 vCPU, 8 GB RAM, 200 GB |
| Backup storage | 100 GB object storage | 500 GB |
| Reverse proxy | 0.5 vCPU, 256 MB | 1 vCPU, 512 MB |
| Bandwidth | 100 Mbps | 1 Gbps |

Angka ini titik awal, bukan SLA. Ukur setelah pilot dan sesuaikan.

## 2. Environment variable awal

```dotenv
# Runtime
NODE_ENV=production
PORT=3000

# Database
DATABASE_URL=postgresql://cc:secret@cc-postgres:5432/cc
SHADOW_DATABASE_URL=postgresql://cc:secret@cc-postgres:5432/cc_shadow

# Auth user (Better Auth)
BETTER_AUTH_SECRET=change-me-min-32-characters
BETTER_AUTH_URL=https://cc.mawgroup.id

# Service token (OAuth2 untuk BU)
JWT_ISSUER=https://auth.mawgroup.id
JWT_AUDIENCE=cc-api

# Web
ORIGIN=https://cc.mawgroup.id
API_INTERNAL_URL=http://cc-api:3000

# Integrasi
INTEGRATION_TIMEOUT_MS=10000
SYNC_INTERVAL_MINUTES=5
WEBHOOK_SECRET=change-me

# Observability
LOG_LEVEL=info
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
```

**Aturan:** secret produksi tidak disimpan di file ini; gunakan Docker secret atau secret manager. `SHADOW_DATABASE_URL` hanya untuk development.

## 3. Script Bun yang direncanakan

| Script | Perintah | Fungsi |
|---|---|---|
| `dev` | `bun --bun run --filter '*' dev` | Jalankan web/api/worker dengan Bun |
| `build` | `bun --bun run --filter '*' build` | Build semua dengan Bun |
| `lint` | `bunx eslint .` | Lint |
| `format` | `bunx prettier --write ...` | Format kode |
| `format:check` | `bunx prettier --check ...` | Cek format |
| `typecheck` | `bun run --filter '*' typecheck` | TypeScript |
| `test` | `bun test` | Unit/integration |
| `test:e2e` | `bunx playwright test` | E2E |
| `auth:generate` | `bun run --filter @cc/api auth:generate` | Generate schema Better Auth |
| `db:generate` | `bun run --filter @cc/db db:generate` | Generate client |
| `db:migrate` | `bun run --filter @cc/db db:migrate` | Migrasi dev |
| `db:deploy` | `bun run --filter @cc/db db:deploy` | Migrasi prod |
| `db:seed` | `bun run --filter @cc/db db:seed` | Seed |
| `docker:dev` | `docker compose -f infra/compose.dev.yml up -d` | PostgreSQL development |
| `docker:prod` | `docker compose -f infra/compose.prod.yml up -d` | Prod stack |

## 4. Runbook singkat

| Kejadian | Tindakan |
|---|---|
| API tidak sehat | Cek `/v1/health/ready`; cek koneksi Postgres; rollback image bila perlu |
| Sync tertunda | Cek `sync_runs`, `integration_errors`, dan status BU |
| Queue menumpuk | Cek `pg-boss`; tingkatkan worker; cek job gagal |
| Database penuh | Cek ukuran tabel/cache; arsipkan; perluas volume |
| Backup gagal | Jalankan backup manual; alert ke DevOps; jangan deploy |
| Schema Better Auth berubah | Jalankan `auth:generate`, review diff, buat migrasi, deploy |
| Sesi pengguna dicabut massal | Nonaktifkan user, hapus sesi Better Auth, audit log |
| Kebocoran akses | Nonaktifkan sesi, rotasi secret, audit log, incident report |

---
