# @cc/api — Command Center API

Backend **cc-api** pada arsitektur Command Center: ElysiaJS 1.4 di Bun. Scaffold ini menyiapkan
fondasi HTTP bersama (request id, envelope, RFC 9457, logging, health, OpenAPI) sebelum modul
domain dan database ditambahkan.

## Menjalankan

```bash
# dari root repositori
bun install
bun run dev:api
```

Server berjalan di `http://localhost:3000` dengan default yang aman; tidak perlu `.env` untuk
development. Untuk mengubah konfigurasi:

```bash
cp apps/api/.env.example apps/api/.env
```

| Endpoint | Fungsi |
|---|---|
| `GET /v1/health` | Liveness |
| `GET /v1/health/ready` | Readiness (menjalankan probe dependensi yang terdaftar) |
| `GET /docs` | Dokumentasi OpenAPI (Scalar) |
| `GET /docs/json` | Dokumen OpenAPI 3.1 |

## Variabel environment

| Variabel | Default | Fungsi |
|---|---|---|
| `NODE_ENV` | `development` | `development` / `test` / `production` |
| `PORT` | `3000` | Port HTTP (internal, tidak dipublish di produksi) |
| `LOG_LEVEL` | `info` | Level Pino |
| `CORS_ORIGINS` | `http://localhost:5173` | Origin yang diizinkan, dipisah koma |

Semua nilai divalidasi dengan Zod di `src/env.ts`; konfigurasi tidak valid menggagalkan startup.

## Struktur

```text
apps/api/
├── src/
│   ├── index.ts              # entrypoint: env, listen, graceful shutdown
│   ├── app.ts                # createApp(): CORS, OpenAPI, error handler, routes
│   ├── env.ts                # skema env (Zod)
│   ├── lib/
│   │   ├── health.ts         # registry probe readiness
│   │   ├── logger.ts         # Pino + redaksi
│   │   └── http/
│   │       ├── envelope.ts   # { data, meta }
│   │       ├── errors.ts     # ApiError + RFC 9457 Problem Details
│   │       ├── plugins.ts    # request id, access log, error handler
│   │       └── request-id.ts # X-Request-Id yang stabil per request
│   └── routes/
│       ├── index.ts          # agregasi route /v1
│       └── health.ts
└── test/
    └── app.test.ts
```

## Konvensi

- **Sukses** selalu memakai envelope `{ data, meta }` dari `envelope()`. `meta` berisi
  `request_id`, `generated_at`, dan `api_version`; daftar menambahkan `has_more`/`next_cursor`.
- **Error** memakai RFC 9457 dengan `Content-Type: application/problem+json`. Lemparkan `ApiError`
  dari `src/lib/http/errors.ts` untuk kegagalan yang sudah diperkirakan; error tak terduga menjadi
  `500 INTERNAL` tanpa membocorkan detail.
- **Request id** diambil dari header `X-Request-Id` (diteruskan cc-web) atau dibuat baru, lalu
  dikembalikan di header dan `meta.request_id`.
- **Readiness** diperluas lewat `registerReadinessCheck('postgres', ...)` saat Prisma dipasang.
- Setiap modul route baru cukup membuat plugin Elysia dan mendaftarkannya di `src/routes/index.ts`.

## Perintah

| Perintah | Fungsi |
|---|---|
| `bun run dev` | Watch mode |
| `bun run start` | Jalankan tanpa watch |
| `bun run typecheck` | `tsc --noEmit` |
| `bun test` | Unit test |

## Berikutnya

Modul domain (auth Better Auth, users/roles/units, KPI, integrasi BU, reporting, audit) dan
`packages/db` (Prisma 7 + `@prisma/adapter-pg`) belum disertakan pada scaffold ini.
