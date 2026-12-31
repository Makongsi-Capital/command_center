# @cc/api — Command Center API

Backend **cc-api** pada arsitektur Command Center: ElysiaJS 1.4 di Bun dengan Prisma 7
(`@cc/db` + `@prisma/adapter-pg`). Endpoint baca yang dipakai admin sudah terhubung ke PostgreSQL.

## Menjalankan

```bash
# dari root repositori
bun install                      # sekaligus prisma generate
cp .env.example .env
bun run docker:dev               # PostgreSQL 18 di 127.0.0.1:5434
bun run db:migrate
bun run db:seed
bun run dev:api
```

Server berjalan di `http://localhost:3000`. `cc-api` memuat `.env` di `apps/api` lalu `.env` root
monorepo, sehingga satu konfigurasi bisa dipakai bersama admin.

| Endpoint | Fungsi |
|---|---|
| `GET /v1/health` | Liveness |
| `GET /v1/health/ready` | Readiness + probe PostgreSQL |
| `GET /v1/units` | Registry unit |
| `POST /v1/units` | Daftarkan unit baru (`unit.write`, diaudit) |
| `PATCH /v1/units/:code` | Perbarui data unit (`unit.write`, diaudit) |
| `DELETE /v1/units/:code` | Hapus unit dari registry (`unit.write`, diaudit) |
| `GET /v1/integrations` | Status integrasi per unit |
| `POST /v1/integrations/sync` | Antrekan sinkronisasi (`202`, diproses worker) |
| `GET /v1/group/summary` | Ringkasan konsolidasi grup |
| `GET /v1/group/finance?period=YYYY-MM` | Keuangan grup per periode |
| `GET /v1/group/projects` | Proyek lintas unit |
| `GET /v1/group/intercompany` | Tagihan antar unit |
| `GET /v1/group/obligations` | Kewajiban unit |
| `GET /v1/requests` | Request lintas unit + event |
| `GET /v1/opportunities` | Sinyal opportunity |
| `GET /v1/users` / `GET /v1/roles` | Pengguna, role, permission |
| `GET /v1/kpi-definitions` | Definisi KPI |
| `GET /v1/kpi-scores` | Skor KPI periode terbaru |
| `GET /v1/audit` / `GET /v1/notifications` | Audit log dan notifikasi |
| `GET /metrics` | Metrik Prometheus (HTTP request counter/histogram + metrik proses) |
| `GET /docs` / `GET /docs/json` | Dokumentasi OpenAPI (Scalar) dan dokumen 3.1 |

Autentikasi SSO (`/api/auth/*`): `GET /sso/login` (mendukung `prompt=none` untuk silent auth),
`GET /sso/callback`, `GET /sso/status`, `GET /get-session` (menyegarkan token via refresh token
bila perlu), `POST /sign-out`.

## Variabel environment

| Variabel | Default | Fungsi |
|---|---|---|
| `NODE_ENV` | `development` | `development` / `test` / `production` |
| `PORT` | `3000` | Port HTTP (internal, tidak dipublish di produksi) |
| `LOG_LEVEL` | `info` | Level Pino |
| `CORS_ORIGINS` | `http://localhost:5173` | Origin yang diizinkan, dipisah koma |
| `DATABASE_URL` | — | Koneksi PostgreSQL; tanpa nilai, endpoint data mengembalikan `503` |

Semua nilai divalidasi dengan Zod di `src/env.ts`; konfigurasi tidak valid menggagalkan startup.

## Struktur

```text
apps/api/
├── src/
│   ├── index.ts              # entrypoint: env, listen, graceful shutdown
│   ├── app.ts                # createApp(): CORS, OpenAPI, error handler, routes
│   ├── env.ts                # skema env (Zod) + loader .env root
│   ├── lib/
│   │   ├── db.ts             # Prisma singleton + readiness probe Postgres
│   │   ├── health.ts         # registry probe readiness
│   │   ├── logger.ts         # Pino + redaksi
│   │   └── http/
│   │       ├── envelope.ts   # { data, meta }
│   │       ├── errors.ts     # ApiError + RFC 9457 Problem Details
│   │       ├── plugins.ts    # request id, access log, error handler
│   │       └── request-id.ts # X-Request-Id yang stabil per request
│   └── routes/
│       ├── activity.ts       # audit, notifications
│       ├── group.ts          # summary, finance, projects, intercompany, obligations
│       ├── health.ts
│       ├── people.ts         # users, roles, KPI
│       ├── units.ts          # units + integrations
│       └── work.ts           # requests, opportunities
└── test/
    └── app.test.ts
```

## Konvensi

- **Sukses** selalu memakai envelope `{ data, meta }` dari `envelope()`. `meta` berisi
  `request_id`, `generated_at`, dan `api_version`; daftar menambahkan `has_more`/`next_cursor`.
- **Error** memakai RFC 9457 dengan `Content-Type: application/problem+json`. Lemparkan `ApiError`
  dari `src/lib/http/errors.ts` untuk kegagalan yang sudah diperkirakan; error tak terduga menjadi
  `500 INTERNAL` tanpa membocorkan detail.
- **Request id** diambil dari header `X-Request-Id` (diteruskan cc-web) atau dibuat baru.
- **DTO** diambil dari `@cc/contracts`; frontend memakai paket yang sama secara type-only.
- **Database** diakses lewat `getDatabase()`. Tanpa `DATABASE_URL`, route data mengembalikan `503`
  dan readiness melaporkan `degraded`.
- **Otorisasi** memakai permission per aksi (`unit.write`, dst.) + scope unit lewat
  `assertPermission()` (`src/lib/auth/principal.ts`); `system_admin` mencakup semua unit, role lain
  hanya unit yang ditugaskan. Tanpa konfigurasi SSO (development bypass) auth guard nonaktif.
- **Audit** aksi sensitif (login/logout, mutasi unit) memakai `writeAudit()` (`src/lib/audit.ts`);
  kegagalan audit dicatat sebagai warning dan tidak memblokir request.
- **Sesi SSO** menyimpan `access_token`/`refresh_token` di `user_sessions` (server-side, tidak
  pernah dikirim ke browser). Access token disegarkan single-flight saat kedaluwarsa; sesi lokal
  yang sudah kedaluwarsa tidak dihidupkan ulang agar logout SSO tetap berlaku.
- **Observability**: `src/lib/metrics.ts` mengekspor `cc_api_http_requests_total` dan
  `cc_api_http_request_duration_seconds` di `GET /metrics` (tanpa auth, hanya internal network).
- **Cache BU** (`cache_*`) bukan sumber kebenaran; semua baris membawa `source_unit`, `source_id`,
  `source_version`, dan `synced_at`.

## Perintah

| Perintah | Fungsi |
|---|---|
| `bun run dev` | Watch mode |
| `bun run start` | Jalankan tanpa watch |
| `bun run typecheck` | `tsc --noEmit` |
| `bun test` | Unit test |

## Berikutnya

Endpoint tulis untuk user/role/KPI/request, webhook L2/command L3, serta rekonsiliasi harian.
Worker pg-boss (`apps/worker`) sudah memproses `sync_runs` berstatus `QUEUED` dan mengisi cache.
