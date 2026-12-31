# MAW Group Command Center

Aplikasi tata kelola grup untuk **MAW Group** — satu pintu bagi Direksi dan administrator untuk melihat konsolidasi grup, mengelola identitas/role/posisi/KPI, dan mengorkestrasi workflow lintas unit.

> **Status:** Admin (`apps/admin`) dan API (`apps/api`) sudah terhubung ke PostgreSQL melalui
> Prisma 7 (`packages/db`). Kontrak DTO dibagi lewat `packages/contracts`; admin membaca data nyata
> dari cc-api (mode demo tetap tersedia untuk development offline). Login memakai **SSO MAW Group**
> (OIDC authorization code + PKCE, sesi lokal tersimpan di database). Worker (`apps/worker`,
> pg-boss) memproses `sync_runs` terantre: membaca change feed L1 BU, mengisi cache, dan
> memperbarui cursor.

---

## 1. Apa itu proyek ini

Command Center adalah aplikasi **terpisah** dari aplikasi Business Unit (BU). Ia:

- Menyimpan data tata kelola grup: identitas, role/position, KPI, registry unit, workflow lintas unit, notifikasi, audit, dan cache ringkasan BU.
- Membaca data operasional dari API BU. **Tidak** menyimpan data operasional sebagai sumber kebenaran.
- Menetapkan dan menguji **standar API bersama** yang wajib dipatuhi setiap BU.
- Pada produksi, berjalan sepenuhnya di Docker: frontend SvelteKit, API ElysiaJS, worker, dan PostgreSQL 18 dalam satu network internal. Pada development, app dijalankan dengan Bun di host dan PostgreSQL di Docker.

### Yang bukan bagian dari repositori ini

- Aplikasi KENDALI (Natara), TAJAMA, Bangun Nusa, ATI, Ruaka Studio/DAARP, AZETTA, atau HERFEE.
- Database operasional unit.
- Logika proyek, material, tukang, desain, atau keuangan operasional unit.
- Cloudflare Workers, D1, R2, KV, atau Service Binding.

Kebijakan lengkap ada di [docs/api/new.md](docs/api/new.md).

---

## 2. Arsitektur singkat

```text
Browser
   │ HTTPS
   ▼
cc-web (SvelteKit + Bun)
   │ /api/* proxy + SSR
   ▼
cc-api (ElysiaJS + Bun) ───> cc-postgres (PostgreSQL 18)
   │
   ├── auth, users, roles, positions, KPI
   ├── integration hub (sync, webhook, reconciliation)
   ├── reporting (group summary, finance, projects)
   └── audit & notifications
   │
   └──> BU APIs (maw-internal)
        cc-worker (pg-boss) untuk job async
```

Aturan utama:

- Hanya `cc-web`/reverse proxy yang publik.
- `cc-api`, `cc-worker`, dan `cc-postgres` hanya ada di `maw-internal`.
- Command Center tidak pernah membuka koneksi langsung ke database BU.
- Integrasi ke BU hanya melalui API dengan OAuth2 client credentials.

---

## 3. Stack

| Lapisan | Teknologi |
|---|---|
| Runtime | **Bun** 1.3+ |
| Bahasa | **TypeScript** 5.9+ |
| Frontend | **SvelteKit** 3.x + Svelte 5 |
| Styling | **Tailwind CSS** 4.x |
| Komponen | **daisyUI** 5.x |
| Ikon | **Iconify** + `@iconify/tailwind4` (`@iconify/json`) |
| API | **ElysiaJS** 1.4+ |
| ORM | **Prisma 7** (`prisma-client` generator + `@prisma/adapter-pg`) |
| Tipe bersama | **Prisma generated types** + `@cc/types` + `@cc/contracts` (frontend hanya `import type`) |
| Database | **PostgreSQL 18** (`postgres:18-alpine`) |
| Queue | **pg-boss** (PostgreSQL-based) |
| Auth user | **SSO MAW Group** (OIDC authorization code + PKCE) via `jose` (JWKS) |
| Auth service | `jose` (JWT/JWKS) untuk OAuth2 client credentials BU |
| Observability | Pino + Prometheus (`prom-client`) + OpenTelemetry |
| Testing | `bun test`, Vitest, Playwright, k6 |
| Container | Docker + Docker Compose |

### Catatan versi

> Versi di tabel adalah target awal; versi final dikunci di `package.json` dan `bun.lock` saat scaffold.
> Seluruh kode aplikasi (web, API, worker) berjalan di Bun. Alat bantu seperti Playwright, k6, dan Docker berjalan sebagai tooling, bukan bagian runtime aplikasi.

- **Prisma 7** memakai ESM, generator `prisma-client` dengan `output` wajib, serta driver adapter `@prisma/adapter-pg`. Konfigurasi CLI ada di `prisma.config.ts`.
- **PostgreSQL 18** memakai volume `/var/lib/postgresql`, bukan `/var/lib/postgresql/data`.
- **SvelteKit** memakai `@sveltejs/adapter-bun` (resmi, bagian dari repo `sveltejs/kit`); server dijalankan dengan Bun (`bun ./build`). Gunakan `bun --bun run dev`/`build` agar CLI Vite berjalan di Bun, bukan Node. Sejak SvelteKit 3 konfigurasi proyek ada di `vite.config.ts` (bukan `svelte.config.js`), dan import dari `src/lib` memakai subpath import `#lib/*`.
- **ElysiaJS** dioptimalkan untuk Bun; OpenAPI dihasilkan dari schema TypeBox.

---

## 4. Struktur repositori

```text
command-center/
├── apps/
│   ├── admin/        # SvelteKit (UI + SSR) — scaffold tersedia; disebut cc-web di dokumen
│   ├── api/          # ElysiaJS (CC API) — health, envelope, error, OpenAPI, endpoint baca Prisma
│   └── worker/       # pg-boss consumer — sinkronisasi change feed L1 BU
├── packages/
│   ├── db/           # Prisma 7: schema, migrations, seed, client (tersedia)
│   ├── contracts/    # DTO bersama untuk cc-api dan cc-web, type-only (tersedia)
│   ├── ui/           # komponen Svelte + tema daisyUI (belum di-scaffold)
│   └── config/       # tsconfig, eslint/prettier, env schema (belum di-scaffold)
├── infra/
│   ├── compose.dev.yml  # PostgreSQL 18 development (tersedia)
│   ├── compose.prod.yml # belum di-scaffold
│   ├── reverse-proxy/   # belum di-scaffold
│   └── postgres/        # belum di-scaffold
├── docs/
│   ├── api/
│   │   ├── new.md            # kebijakan arsitektur (normatif)
│   │   ├── old.md            # draf historis
│   │   └── openapi-business-unit.v1.yaml
│   ├── planning/              # rencana implementasi (00–12)
│   ├── client-vision-maw-group-os.md
│   └── clients_files/        # arsip serah terima klien (baca-saja)
├── .env.example
├── bun.lock
├── package.json
└── README.md
```

**Aturan workspace:**

- Satu `bun.lock` di root; tidak ada lockfile per aplikasi.
- `apps/admin` tidak mengimpor Prisma langsung; data diambil lewat `cc-api`.
- `apps/api` dan `apps/worker` boleh mengimpor `packages/db` dan `packages/contracts`.
- `packages/contracts` tidak boleh mengimpor kode dari `apps/*`.

---

## 5. Prasyarat

- **Bun** 1.3 atau lebih baru.
- **Docker** Engine + **Docker Compose v2**.
- PostgreSQL 18 dijalankan melalui Docker (tidak perlu instalasi lokal). `compose.dev.yml` mem-publish `127.0.0.1:5434` hanya untuk development; produksi tidak mem-publish port database.
- Port yang direncanakan (port container; hanya `cc-web`/reverse proxy yang diekspos ke host):
  - `cc-web`: `5173` (dev)
  - `cc-api`: `3000` (internal)
  - `cc-postgres`: `5434` di host development (internal `5432`, tidak dipublish di produksi)
  - reverse proxy: `443`

---

## 6. Menjalankan proyek

> `bun install` otomatis menjalankan `prisma generate` (postinstall). Login memakai SSO; isi
> variabel `SSO_*` di `.env` (lihat bagian 7). Untuk development tanpa SSO, `DEV_AUTH_BYPASS=true`
> tetap menyediakan sesi demo.

```bash
# 1. Install dependency (sekaligus generate Prisma Client)
bun install

# 2. Siapkan environment
cp .env.example .env

# 3. Jalankan PostgreSQL 18
docker compose -f infra/compose.dev.yml up -d

# 4. Terapkan migrasi
bun run db:migrate

# 5. Seed data contoh (unit, role, user, cache BU)
bun run db:seed

# 6. Jalankan web + api dengan runtime Bun
bun run dev
```

Buka `http://localhost:5173`. Admin membaca data dari `cc-api` (`USE_DEMO_DATA=false`); set
`USE_DEMO_DATA=true` bila ingin memakai dataset demo tanpa database.

### Login SSO

Command Center adalah klien OIDC untuk layanan SSO (`../SSO`). Alur login ada di `cc-api`:

| Endpoint | Fungsi |
|---|---|
| `GET /api/auth/sso/login?redirectTo=…` | Redirect ke `/oauth2/authorize` SSO (PKCE S256, `state`/`nonce` disimpan di cookie bertanda tangan; `prompt=none` untuk silent re-auth) |
| `GET /api/auth/sso/callback` | Verifikasi `state`/`iss`/ID token (JWKS), tukar kode, ambil UserInfo, petakan user lokal, buat sesi (refresh token disimpan server-side) |
| `GET /api/auth/sso/status` | Apakah SSO terkonfigurasi (`{ configured }`), tanpa data sensitif |
| `GET /api/auth/get-session` | Sesi aktif untuk `cc-web`; menyegarkan access token via refresh token bila perlu |
| `POST /api/auth/sign-out` | Hapus sesi lokal lalu arahkan ke `end-session` SSO |

Halaman `/login` mencoba `prompt=none` lebih dulu bila SSO terkonfigurasi, sehingga pengguna
dengan sesi SSO aktif langsung masuk tanpa melihat form login. Access token disegarkan
server-side (single-flight) selama sesi lokal masih valid; umur sesi lokal tetap dibatasi oleh
`AUTH_SESSION_TTL_SECONDS`/ID token sehingga logout terpusat tetap efektif.

Daftarkan klien sekali di layanan SSO (production maupun development):

```bash
# di dalam repo SSO
bun src/scripts/register-app.ts \
  --name "MAW Command Center" \
  --origin https://cc.mawgroup.co.id \
  --redirect https://cc.mawgroup.co.id/api/auth/sso/callback \
  --post-logout https://cc.mawgroup.co.id/login

# development (http://localhost otomatis didaftarkan sebagai klien native)
bun src/scripts/register-app.ts \
  --name "MAW Command Center (dev)" \
  --origin http://localhost:5173 \
  --redirect http://localhost:5173/api/auth/sso/callback \
  --post-logout http://localhost:5173/login
```

Salin `CLIENT_ID`/`CLIENT_SECRET` yang dicetak sekali ke `.env`. Role `role` dari SSO dipetakan ke
role Command Center (`superadmin`/`admin` → `system_admin`, `board`, `head_bu`, `manager`,
`finance`, `user`/`viewer`/`read_only` → `read_only`); nilai lain ditolak. Pengguna pertama kali
dicocokkan lewat `user.sso_sub`, lalu email; bila belum ada, dibuat dengan role hasil pemetaan di
unit `GROUP`. Assignment role di `GROUP` disinkronkan ulang dari klaim `role` setiap login, sehingga
perubahan role per-aplikasi di SSO (`bun src/scripts/app-role.ts --username … --client <clientId>
--role …`) langsung berlaku. Setelah SSO dikonfigurasi, route data `/v1/*` mewajibkan sesi atau
Bearer access token SSO (kecuali `/v1/health*`).

### Perintah utama

| Perintah | Fungsi |
|---|---|
| `bun run dev` | Jalankan admin + cc-api + cc-worker (Bun watch) |
| `bun run dev:api` | Jalankan cc-api saja (port 3000) |
| `bun run dev:worker` | Jalankan cc-worker saja |
| `bun run build` | Build admin dengan Bun |
| `bun run lint` | ESLint |
| `bun run format` | Prettier (write) |
| `bun run format:check` | Prettier check |
| `bun run typecheck` | TypeScript check seluruh workspace |
| `bun test` | Unit test cc-api + cc-worker |
| `bun run --filter @cc/api test` | Test scaffold cc-api |
| `bun run db:generate` | Generate Prisma Client |
| `bun run db:migrate` | Migrasi development |
| `bun run db:seed` | Seed data development |
| `bun run --filter @cc/db db:deploy` | Migrasi produksi |
| `docker compose -f infra/compose.dev.yml up -d` | PostgreSQL 18 development |
| `docker compose -f infra/compose.prod.yml up -d` | Stack produksi (belum tersedia) |

---

## 7. Environment

Salin `.env.example` menjadi `.env` untuk pengembangan. Variabel utama:

```dotenv
NODE_ENV=development
PORT=3000
LOG_LEVEL=info
CORS_ORIGINS=http://localhost:5173

DATABASE_URL=postgresql://cc:cc@localhost:5434/cc
# Opsional untuk `prisma migrate dev`:
# SHADOW_DATABASE_URL=postgresql://cc:cc@localhost:5434/cc_shadow

# SSO MAW Group (OIDC client). Lihat ../SSO untuk alamat issuer aktual.
SSO_ISSUER=https://auth.apps.internal/api/auth
SSO_CLIENT_ID=
SSO_CLIENT_SECRET=
SSO_REDIRECT_URI=http://localhost:5173/api/auth/sso/callback
SSO_AUDIENCE=http://localhost:5173
SSO_POST_LOGOUT_REDIRECT_URI=http://localhost:5173/login
AUTH_SESSION_TTL_SECONDS=43200

ORIGIN=http://localhost:5173
API_INTERNAL_URL=http://localhost:3000
USE_DEMO_DATA=false
DEV_AUTH_BYPASS=true

INTEGRATION_TIMEOUT_MS=10000
SYNC_INTERVAL_MINUTES=5
# --- cc-worker ---
SYNC_POLL_SECONDS=15
SYNC_BATCH_SIZE=100
SYNC_MAX_PAGES=20
SYNC_MAX_RETRIES=5
SYNC_RETRY_BASE_MS=500
SYNC_OVERLAP_SECONDS=300
PG_BOSS_SCHEMA=pgboss
# OAuth2 client credentials Command Center → BU (opsional untuk development/mock).
BU_AUTH_TOKEN_URL=
BU_CLIENT_ID=
BU_CLIENT_SECRET=
BU_SCOPE=bu.read
WEBHOOK_SECRET=change-me
```

**Jangan commit `.env`.** Gunakan Docker secret atau secret manager di produksi.

`cc-api` membaca konfigurasinya sendiri (lihat [apps/api/.env.example](apps/api/.env.example));
semua nilai punya default sehingga development tidak memerlukan file env tambahan.

---

## 8. Dokumen

| Dokumen | Isi |
|---|---|
| [docs/api/new.md](docs/api/new.md) | **Kebijakan arsitektur normatif**: Command Center only, PostgreSQL per app, Docker network, tanpa Cloudflare, standar API bersama |
| [docs/api/panduan-api-bu.md](docs/api/panduan-api-bu.md) | **Panduan praktis BU**: langkah membuat API L1/L2/L3, auth OAuth2, envelope, error, change feed, webhook, checklist conformance |
| [docs/planning/README.md](docs/planning/README.md) | Rencana implementasi lengkap dalam dokumen 00–12: ruang lingkup, arsitektur, stack, modul, data, API, integrasi, UX, keamanan, QA, deployment, roadmap, backlog, risiko |
| [docs/client-vision-maw-group-os.md](docs/client-vision-maw-group-os.md) | Visi produk klien dan wujudnya di kode referensi |
| [docs/api/old.md](docs/api/old.md) | Draf standar API lama (historis) |
| [docs/api/business-unit-api-standard.md](docs/api/business-unit-api-standard.md) | Dokumen kontrak hasil penyelarasan Cloudflare (historis, bukan target) |
| [docs/api/openapi-business-unit.v1.yaml](docs/api/openapi-business-unit.v1.yaml) | Kontrak OpenAPI (harus ditulis ulang mengikuti `new.md`) |
| [docs/clients_files/](docs/clients_files/) | Arsip serah terima klien — **baca-saja, jangan diubah** |

---

## 9. Prinsip pengembangan

1. **Command Center hanya tata kelola.** Jangan menambah modul operasional BU.
2. **Satu record, satu penulis.** Data operasional milik BU.
3. **Tidak ada akses langsung ke database unit lain.** Integrasi hanya via API.
4. **Tidak ada Cloudflare.** Runtime target adalah Docker + Bun + PostgreSQL.
5. **Kontrak dulu, kode kemudian.** Perubahan API dimulai dari OpenAPI dan conformance test.
6. **Semua aksi sensitif diaudit.**
7. **Semua service punya healthcheck, log, metrik, dan batas resource.**
8. **Secret tidak pernah masuk repo.**
9. **Perubahan breaking wajib `/v2` dan masa deprecation.**
10. **Backup bukan volume Docker.** Backup harus terpisah dan diuji restore.

---

## 10. Testing

| Jenis | Alat | Cakupan |
|---|---|---|
| Unit | `bun test` | Domain rules, KPI, state machine, rekonsiliasi |
| Integrasi | `bun test` + Testcontainers PostgreSQL 18 | Route, auth, envelope, error |
| Contract | Spectral + schema test | OpenAPI vs implementasi |
| E2E | Playwright | Login, dashboard, request, KPI, sync |
| Beban | k6 | Dashboard, change feed, webhook |
| Keamanan | Trivy + ZAP baseline | Image, header, auth |

Target minimum: domain coverage 80%, API coverage 70%, semua critical path E2E lulus.

---

## 11. Deployment

- **Development:** `infra/compose.dev.yml` menjalankan PostgreSQL 18; web/api/worker dijalankan dengan `bun --bun run dev` untuk hot reload.
- **Production:** `infra/compose.prod.yml` dengan image immutable, healthcheck, resource limit, dan restart policy.
- **Migrasi:** dijalankan sebagai job terpisah sebelum deploy, bukan saat API start.
- **Backup:** full harian + WAL archiving; retensi 30 hari; uji restore kuartalan.
- **Observability:** Pino → Loki/ELK, Prometheus, OpenTelemetry, alertmanager.
- **Rollback:** image tag sebelumnya + rencana migrasi forward-only.

Target awal: RPO ≤ 15 menit, RTO ≤ 4 jam.

---

## 12. Roadmap ringkas

| Fase | Fokus | Estimasi |
|---|---|---|
| F0 | Fondasi, Docker, Prisma, CI | 2 minggu |
| F1 | Identitas, sesi, role, audit | 3 minggu |
| F2 | Registry unit, admin | 2 minggu |
| F3 | Integration hub L1 + pilot BU | 4 minggu |
| F4 | Dashboard, keuangan, proyek | 3 minggu |
| F5 | KPI, workflow lintas unit, notifikasi | 3 minggu |
| F6 | L2/L3, hardening, load test | 3 minggu |
| F7 | Pilot, training, go-live | 2 minggu |

Detail ada di [docs/planning/README.md](docs/planning/README.md).

---

## 13. Keamanan

- Password dan SSO: dikelola layanan **SSO MAW Group**; Command Center tidak menyimpan password.
- Sesi lokal: cookie opaque HttpOnly/Secure/SameSite=Lax, token di-hash di database, `state`/`nonce`/PKCE `S256` diverifikasi di callback, ID token diverifikasi ke JWKS SSO.
- 2FA dan verifikasi akun: ditegakkan oleh layanan SSO.
- Logout: cookie lokal dihapus lebih dulu, lalu browser diarahkan ke `end-session` SSO.
- Otorisasi: permission per aksi + scope unit; default deny.
- Service-to-service: OAuth2 client credentials, JWT 15 menit.
- Rate limit: 120 request/menit per client; burst 240.
- Audit: append-only untuk login, akses, perubahan data, dan integrasi.
- PII: diminimalkan dan diredaksi dari log.
- Transport: TLS di reverse proxy; HTTP hanya di `maw-internal`.

Jika menemukan masalah keamanan, jangan buka issue publik. Hubungi pemilik proyek secara langsung.

---

## 14. Lisensi

Belum ditetapkan. Tambahkan `LICENSE` sebelum repositori dibuka ke publik.
