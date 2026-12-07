# 03 — Stack & Repositori

> Kembali ke [index](./README.md) · [sebelumnya](./02-arsitektur.md) · [berikutnya](./04-modul-fungsional.md)

---

## 1. Stack dan versi

| Lapisan | Teknologi | Versi target | Alasan | Catatan |
|---|---|---|---|---|
| Runtime | Bun | 1.3+ | Runtime tunggal untuk install, test, API, dan server SvelteKit | Jalankan `bun ./build` untuk adapter-bun |
| Bahasa | TypeScript | 5.9+ | Type safety end-to-end | `strict: true`, `moduleResolution: bundler` |
| Frontend | SvelteKit + Svelte 5 | SvelteKit 3.x | SSR, routing, form actions, ringan | Gunakan runes; adapter-bun |
| Styling | Tailwind CSS | 4.x | Utility-first, cepat | `@tailwindcss/vite` |
| Komponen | daisyUI | 5.x | Tema konsisten, komponen siap pakai | Tema MAW kustom |
| Ikon | Iconify + `@iconify/tailwind4` | 1.x | Ikon konsisten, kelas Tailwind, tanpa runtime JS | Data ikon dari `@iconify/json` |
| API | ElysiaJS | 1.4+ | Optimized untuk Bun, TypeBox validation | Plugin OpenAPI, CORS, rate limit |
| ORM | Prisma 7 | 7.x | Type-safe, migrasi, Rust-free client | Wajib driver adapter `@prisma/adapter-pg` |
| Database | PostgreSQL | 18 | ACID, JSONB, reporting | Volume `/var/lib/postgresql` |
| Queue | pg-boss | 10.x | Queue di PostgreSQL, tanpa Redis | Redis/BullMQ bila throughput naik |
| Auth user | **Better Auth** + `@better-auth/prisma-adapter` | 1.x | Email/password, sesi, plugin admin/2FA, OAuth provider | Handler dipasang di Elysia `/api/auth/*` |
| Auth service | `jose` (JWT/JWKS) | — | OAuth2 client credentials untuk BU | Terpisah dari sesi user |
| Validasi | TypeBox (Elysia) + Zod (env) | — | Validasi request dan environment | Hindari duplikasi tipe |
| Logging | Pino | 9.x | Log JSON terstruktur | Redaksi PII |
| Metrik | prom-client | 15.x | Metrik Prometheus | `/metrics` internal |
| Testing | `bun test`, Vitest, Playwright, k6 | — | Unit, komponen, E2E, beban | Postgres 18 via Testcontainers |
| Tipe bersama | **Prisma generated types** + `@cc/types` + `@cc/contracts` | — | Tipe DB dan DTO dipakai frontend & backend | Frontend hanya `import type`; tanpa Prisma runtime |
| Lint/format | ESLint + Prettier + `svelte-check` | — | Familiar, ekosistem plugin Svelte/TS lengkap | Tim memilih ESLint/Prettier untuk familiaritas |
| Container | Docker + Compose v2 | — | Satu network internal | Tanpa Cloudflare |

> Versi di atas adalah target awal. Versi final dikunci di `package.json`/`bun.lock` saat scaffold dan ditinjau setiap kuartal.
> Seluruh kode aplikasi (web, API, worker) berjalan di Bun. Playwright, k6, Docker, dan alat operasi lain berjalan sebagai tooling.

### Catatan Prisma 7

Prisma 7 mengenalkan perubahan yang harus diikuti:

- Paket berformat **ESM**; `package.json` pada root dan setiap package yang memakai Prisma wajib `"type": "module"`.
- Generator baru: `provider = "prisma-client"`, dan `output` **wajib**.
- Prisma Client tidak lagi dibuat di `node_modules`; impor dari path hasil generate.
- Semua database memakai **driver adapter**; PostgreSQL memakai `@prisma/adapter-pg`.
- Konfigurasi CLI pindah ke `prisma.config.ts` di root package database.
- Environment variable tidak dimuat otomatis oleh Prisma CLI; Bun memuat `.env` otomatis.
- Connection pool mengikuti driver `pg`, bukan default Prisma 6. Konfigurasikan timeout secara eksplisit.
- `SHADOW_DATABASE_URL` bersifat opsional; jika tidak diisi, hapus baris tersebut dari konfigurasi.

Contoh `packages/db/prisma.config.ts`:

```ts
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'bun prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
    shadowDatabaseUrl: env('SHADOW_DATABASE_URL'),
  },
});
```

Contoh generator dan client:

```prisma
generator client {
  provider = "prisma-client"
  output   = "./generated/prisma"
}

datasource db {
  provider = "postgresql"
}
```

```ts
import { PrismaClient } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

export const prisma = new PrismaClient({ adapter });
```

### Tipe bersama: Prisma → frontend & backend

Prisma menghasilkan **types** di `packages/db/generated/prisma`. Types itu dipakai di luar backend melalui `packages/types`:

```ts
// packages/types/src/prisma.ts
export type {
  User,
  Session,
  Unit,
  Position,
  KpiDefinition,
  CrossUnitRequest,
} from '@cc/db/generated/prisma';
```

Aturan:

- `apps/api` dan `apps/worker` mengimpor `PrismaClient` dari `@cc/db` dan model types dari `@cc/types`.
- `apps/web` **hanya** mengimpor `import type` dari `@cc/types`/`@cc/contracts`; tidak pernah mengimpor `@cc/db`.
- `packages/types` hanya berisi `export type`; tidak boleh mengekspor nilai runtime.
- `packages/contracts` menyimpan schema request/response Elysia (TypeBox) dan tipe DTO turunannya.
- Frontend memakai API client tipis berbasis `fetch` (`apps/web/src/lib/api.ts`) dengan tipe DTO dari `@cc/contracts`; tidak ada generated client Elysia.
- CI wajib memeriksa bundle frontend: `PrismaClient`, `pg`, dan `@cc/db` tidak boleh muncul di output browser.

### Catatan Better Auth

Better Auth menjadi satu-satunya mekanisme autentikasi user di Command Center.

- Paket: `better-auth`; adapter Prisma: `@better-auth/prisma-adapter` (impor `prismaAdapter` dari `better-auth/adapters/prisma`).
- Inisialisasi di `apps/api/src/lib/auth.ts`:

```ts
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { prisma } from '@cc/db';

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  emailAndPassword: { enabled: true },
  trustedOrigins: [process.env.ORIGIN!],
  advanced: { database: { joins: true } },
});
```

- Pasang di Elysia dengan `app.mount(auth.handler)`; lindungi route dengan macro `auth: true` yang memanggil `auth.api.getSession({ headers })`.
- Tabel `user`, `session`, `account`, dan `verification` **dihasilkan oleh Better Auth**, bukan ditulis manual.
- Jalankan `bun x auth@latest generate` untuk memperbarui schema Prisma, lalu `bun run --filter @cc/db db:migrate`.
- Environment: `BETTER_AUTH_SECRET` (minimal 32 karakter) dan `BETTER_AUTH_URL`; origin frontend masuk `trustedOrigins`.
- `BETTER_AUTH_URL` adalah **origin publik cc-web** (mis. `https://cc.mawgroup.id`), bukan alamat internal `cc-api`, karena handler diakses lewat proxy `/api/*` di cc-web.
- Peran/akses per unit tetap milik Command Center (`user_unit_roles`, `roles`, `permissions`); jangan memaksa model unit ke tabel Better Auth.
- Untuk SSO BU, aktifkan OIDC provider Better Auth atau IdP korporat; token BU tetap memuat `unit_code` dan `role`.

### Catatan SvelteKit + Bun

- Gunakan `@sveltejs/adapter-bun` (resmi, bagian dari repo `sveltejs/kit`; butuh Bun 1.4+).
- Build harus berjalan di runtime Bun: `bun --bun run build`; jalankan: `bun ./build`.
- Gunakan `bun --bun run dev` agar Vite/CLI berjalan dengan runtime Bun, bukan Node.
- Di produksi, gunakan environment container; `bun ./build` memuat `.env` dari cwd bila ada.
- Set `ORIGIN`/`PROTOCOL_HEADER`/`HOST_HEADER` di belakang reverse proxy.
- Gunakan `+page.server.ts` untuk load data dan form actions; jangan memanggil API langsung dari browser bila memerlukan kredensial.

### Catatan ElysiaJS

- Elysia optimal di Bun; gunakan `Bun.serve` melalui `app.listen()`.
- Definisikan schema request/response dengan TypeBox agar OpenAPI dan validasi konsisten.
- Gunakan plugin OpenAPI untuk menghasilkan kontrak mesin.
- Kontrak request/response didefinisikan di `packages/contracts` (TypeBox) dan dipakai Elysia; frontend memakai tipe DTO dari package yang sama.
- Pisahkan `app.ts` (konstruksi) dan `server.ts` (listen) agar mudah diuji.

### Keputusan implementasi awal

| Keputusan | Pilihan | Alasan | Konsekuensi |
|---|---|---|---|
| Boundary auth | Better Auth sebagai modul di `apps/api`, siap diekstrak ke `apps/auth` | Mengurangi service awal tanpa mengorbankan boundary | OIDC provider untuk BU diekstrak saat fase SSO |
| Queue | pg-boss di `cc-postgres` | Tidak menambah Redis; cukup untuk volume awal | Pindah ke Redis/BullMQ bila throughput naik |
| Adapter frontend | `@sveltejs/adapter-bun` | Adapter resmi, tanpa lapisan Node | Build harus dijalankan dengan Bun |
| Tipe bersama | Prisma generated types + `@cc/types`/`@cc/contracts` | Tipe DB dan DTO tersedia di luar backend | Frontend wajib `import type`; tidak ada Prisma runtime di browser |
| Lint/format | ESLint + Prettier | Familiar; aturan Svelte/TS tersedia | Lebih banyak dependency daripada solusi all-in-one |
| Migrasi | Prisma Migrate sebagai job terpisah | Tidak memperlambat/merusak start API | Wajib lock saat deploy |

---

## 2. Struktur monorepo

```text
command-center/
├── apps/
│   ├── web/                  # SvelteKit
│   │   ├── src/routes/
│   │   ├── src/lib/
│   │   └── static/
│   ├── api/                  # ElysiaJS
│   │   ├── src/auth.ts       # Better Auth instance
│   │   ├── src/modules/
│   │   ├── src/plugins/
│   │   └── src/server.ts
│   └── worker/               # pg-boss consumer
│       └── src/
├── packages/
│   ├── db/                   # Prisma schema, migrations, seed, client
│   ├── contracts/            # TypeBox schemas + tipe DTO API
│   ├── types/                # type-only re-export Prisma + DTO
│   ├── ui/                   # komponen Svelte + tema daisyUI
│   └── config/               # tsconfig, eslint/prettier, env schema
├── infra/
│   ├── compose.dev.yml
│   ├── compose.prod.yml
│   ├── reverse-proxy/
│   └── postgres/
├── docs/
│   ├── api/
│   │   ├── new.md            # kebijakan arsitektur
│   │   └── old.md            # historis
│   ├── planning/
│   │   ├── README.md         # index dokumen 00–12
│   │   └── 00-...md s.d. 12-...md
│   └── client-vision-maw-group-os.md
├── .env.example
├── bun.lock
├── package.json
└── README.md
```

**Aturan workspace:**

- Satu `bun.lock` di root; tidak ada lockfile per app.
- `packages/contracts` tidak boleh mengimpor kode dari `apps/*`.
- `apps/web` tidak boleh mengimpor `@cc/db` (runtime Prisma). Frontend hanya boleh mengimpor **type-only** dari `@cc/types` dan `@cc/contracts`.
- `apps/api` boleh mengimpor `packages/db` dan `packages/contracts`.
- `apps/worker` boleh mengimpor `packages/db` dan modul domain yang sama dengan API.

---
