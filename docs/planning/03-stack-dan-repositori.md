# 03 — Stack & Repositori

> Kembali ke [index](./README.md) · [sebelumnya](./02-arsitektur.md) · [berikutnya](./04-modul-fungsional.md)

---

## 1. Stack dan versi

| Lapisan | Teknologi | Versi target | Alasan | Catatan |
|---|---|---|---|---|
| Runtime | Bun | 1.3+ | Runtime tunggal untuk install, test, API, dan server SvelteKit | Jalankan `bun build/index.js` untuk adapter-node |
| Bahasa | TypeScript | 5.9+ | Type safety end-to-end | `strict: true`, `moduleResolution: bundler` |
| Frontend | SvelteKit + Svelte 5 | SvelteKit 2.x | SSR, routing, form actions, ringan | Gunakan runes; adapter-node |
| Styling | Tailwind CSS | 4.x | Utility-first, cepat | `@tailwindcss/vite` |
| Komponen | daisyUI | 5.x | Tema konsisten, komponen siap pakai | Tema MAW kustom |
| Ikon | Iconify + `@iconify/svelte` | 5.x | Ikon konsisten, tree-shakeable | Pilih 1–2 set ikon |
| API | ElysiaJS | 1.4+ | Optimized untuk Bun, TypeBox validation | Plugin OpenAPI, CORS, rate limit |
| ORM | Prisma 7 | 7.x | Type-safe, migrasi, Rust-free client | Wajib driver adapter `@prisma/adapter-pg` |
| Database | PostgreSQL | 18 | ACID, JSONB, reporting | Volume `/var/lib/postgresql` |
| Queue | pg-boss | 10.x | Queue di PostgreSQL, tanpa Redis | Redis/BullMQ bila throughput naik |
| Auth | `jose` + `Bun.password` | — | JWT/JWKS + Argon2id native Bun | OIDC penuh di fase berikutnya |
| Validasi | TypeBox (Elysia) + Zod (env) | — | Validasi request dan environment | Hindari duplikasi tipe |
| Logging | Pino | 9.x | Log JSON terstruktur | Redaksi PII |
| Metrik | prom-client | 15.x | Metrik Prometheus | `/metrics` internal |
| Testing | `bun test`, Vitest, Playwright, k6 | — | Unit, komponen, E2E, beban | Postgres 18 via Testcontainers |
| Lint/format | Biome + `svelte-check` | — | Cepat, satu alat | Ganti ESLint/Prettier bila tim memilih |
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

### Catatan SvelteKit + Bun

- Gunakan `@sveltejs/adapter-node`; adapter Bun komunitas sudah diarsipkan.
- Build: `bun --bun run build`; jalankan: `bun build/index.js`.
- Gunakan `bun --bun run dev` agar Vite/CLI berjalan dengan runtime Bun, bukan Node.
- Di produksi, SvelteKit tidak memuat `.env` otomatis; gunakan `--env-file` atau environment container.
- Set `ORIGIN`/`PROTOCOL_HEADER`/`HOST_HEADER` di belakang reverse proxy.
- Gunakan `+page.server.ts` untuk load data dan form actions; jangan memanggil API langsung dari browser bila memerlukan kredensial.

### Catatan ElysiaJS

- Elysia optimal di Bun; gunakan `Bun.serve` melalui `app.listen()`.
- Definisikan schema request/response dengan TypeBox agar OpenAPI dan validasi konsisten.
- Gunakan plugin OpenAPI untuk menghasilkan kontrak mesin.
- Gunakan Eden Treaty untuk tipe klien yang dipakai SvelteKit.
- Pisahkan `app.ts` (konstruksi) dan `server.ts` (listen) agar mudah diuji.

### Keputusan implementasi awal

| Keputusan | Pilihan | Alasan | Konsekuensi |
|---|---|---|---|
| Boundary auth | Modul di `apps/api`, siap diekstrak ke `apps/auth` | Mengurangi service awal tanpa mengorbankan boundary | OIDC untuk BU diekstrak saat fase SSO |
| Queue | pg-boss di `cc-postgres` | Tidak menambah Redis; cukup untuk volume awal | Pindah ke Redis/BullMQ bila throughput naik |
| Adapter frontend | `@sveltejs/adapter-node` | Stabil dan resmi | Jalankan output dengan Bun |
| Tipe klien | Eden Treaty | Tipe sama dengan Elysia | Kurva belajar kecil untuk tim |
| Lint/format | Biome | Satu alat, cepat | Ganti bila tim butuh aturan ESLint khusus |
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
│   │   ├── src/modules/
│   │   ├── src/plugins/
│   │   └── src/server.ts
│   └── worker/               # pg-boss consumer
│       └── src/
├── packages/
│   ├── db/                   # Prisma schema, migrations, seed, client
│   ├── contracts/            # TypeBox/Zod schemas, tipe API bersama
│   ├── ui/                   # komponen Svelte + tema daisyUI
│   └── config/               # tsconfig, biome, env schema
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
- `apps/web` tidak boleh mengimpor Prisma langsung; hanya lewat API.
- `apps/api` boleh mengimpor `packages/db` dan `packages/contracts`.
- `apps/worker` boleh mengimpor `packages/db` dan modul domain yang sama dengan API.

---
