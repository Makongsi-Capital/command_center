# Dokumen Perencanaan — MAW Group Command Center

**Versi:** 1.0
**Tanggal:** 2 Desember 2026
**Status:** Menunggu persetujuan pemilik produk
**Dasar kebijakan:** [`../api/new.md`](../api/new.md) — dokumen ini tidak boleh menyimpang dari kebijakan tersebut.
**Stack:** SvelteKit · Tailwind CSS + daisyUI + Iconify · ElysiaJS · Prisma 7 · PostgreSQL 18 · TypeScript · Bun.

Dokumen ini adalah rencana lengkap pembangunan **Command Center MAW Group** — dari ruang lingkup, arsitektur, stack, model data, API, integrasi BU, UX, keamanan, QA, deployment, hingga roadmap, backlog, dan risiko.

---

## 1. Ringkasan dalam satu paragraf

Command Center adalah aplikasi tata kelola grup untuk Direksi dan administrator MAW Group. Aplikasi ini menyimpan identitas, role/position, KPI, registry unit, workflow lintas unit, notifikasi, audit, dan cache ringkasan BU; membaca data operasional dari API Business Unit; serta menetapkan dan menguji standar API bersama. Aplikasi berjalan di Docker dengan frontend SvelteKit, API ElysiaJS, worker, dan PostgreSQL 18 dalam satu network internal. Aplikasi Business Unit — KENDALI, TAJAMA, Bangun Nusa, ATI, Ruaka Studio, AZETTA, HERFEE — berada di luar repositori ini dan memiliki database PostgreSQL sendiri.

---

## 2. Peta dokumen

| # | Dokumen | Isi | Pembaca utama |
|---|---|---|---|
| 00 | [Ringkasan Eksekutif](./00-ringkasan-eksekutif.md) | Masalah, solusi, ruang lingkup, ukuran keberhasilan, ringkasan waktu & risiko | Manajemen, stakeholder |
| 01 | [Ruang Lingkup & Tujuan](./01-ruang-lingkup-dan-tujuan.md) | Tujuan, non-tujuan, asumsi, ketergantungan, persona | Produk, manajemen |
| 02 | [Arsitektur](./02-arsitektur.md) | Diagram logis, alur request, aturan deployment, batas sistem | Developer, DevOps |
| 03 | [Stack & Repositori](./03-stack-dan-repositori.md) | Stack, Prisma 7, SvelteKit + Bun, Elysia, struktur monorepo | Developer |
| 04 | [Modul Fungsional](./04-modul-fungsional.md) | Modul M0–M8, ruang lingkup, kriteria penerimaan | Produk, developer, QA |
| 05 | [Model Data](./05-model-data.md) | Tabel inti, cache BU, aturan data, contoh Prisma | Backend, DBA |
| 06 | [Spesifikasi API](./06-spesifikasi-api.md) | Kontrak CC API, rute, envelope, error, OpenAPI | Backend, frontend |
| 07 | [Integrasi Business Unit](./07-integrasi-bu.md) | L1/L2/L3, sinkronisasi, webhook, onboarding, migrasi | Backend, tim BU |
| 08 | [Frontend & UX](./08-frontend-ux.md) | Peta rute, pola UI, data loading, aksesibilitas | Desainer, frontend |
| 09 | [Keamanan & Observability](./09-keamanan-observability.md) | Kontrol keamanan, threat model, log, metrik, alert | Security, DevOps |
| 10 | [QA & Testing](./10-qa-testing.md) | Strategi, matriks tes, environment, kriteria rilis | QA, developer |
| 11 | [Deployment & Operasional](./11-deployment-operations.md) | Docker, CI/CD, migrasi, backup, kapasitas, env, script | DevOps |
| 12 | [Roadmap, Backlog & Risiko](./12-roadmap-backlog-risiko.md) | Tim, fase, backlog, risiko, DoD, pertanyaan terbuka | Semua pihak |

**Urutan baca yang disarankan:**

- **Manajemen:** 00 → 01 → 12
- **Produk/desain:** 00 → 01 → 04 → 08 → 12
- **Engineering:** 02 → 03 → 05 → 06 → 07 → 09 → 10 → 11
- **Tim BU:** 06 → 07 → 10
- **QA/DevOps:** 02 → 09 → 10 → 11

---

## 3. Keputusan kunci

| Topik | Keputusan |
|---|---|
| Ruang lingkup | **Command Center saja**; aplikasi BU di luar repositori |
| Database | **PostgreSQL 18 per aplikasi**; tidak ada database bersama |
| Deployment | **Docker**, seluruh backend di network `maw-internal` |
| Cloudflare | **Dilarang** — tidak ada Worker, D1, R2, KV, atau Service Binding |
| Frontend | **SvelteKit** + Tailwind CSS + daisyUI + Iconify |
| API | **ElysiaJS** + TypeScript |
| ORM | **Prisma 7** dengan `prisma-client` generator dan `@prisma/adapter-pg` |
| Tipe bersama | **Prisma generated types** di `packages/db`; `@cc/types` re-export type-only; `@cc/contracts` untuk DTO; frontend tidak mengimpor `@cc/db` |
| Runtime | **Bun** untuk web, API, dan worker |
| Auth user | **Better Auth** di Elysia; sesi HttpOnly; plugin admin/2FA opsional |
| Auth service | OAuth2 client credentials untuk integrasi BU; OIDC provider Better Auth untuk SSO bila diperlukan |
| Queue | **pg-boss** di PostgreSQL; Redis/BullMQ bila throughput naik |
| Standar API | Dimiliki Command Center; BU wajib lulus conformance |
| Data operasional | Milik BU; Command Center hanya membaca dan menyimpan cache |
| Target waktu | ±22 minggu untuk cakupan penuh; MVP ±14 minggu |

---

## 4. Konvensi penulisan

- **Mata uang:** Rupiah penuh tanpa desimal, `Rp 1.500.000`; persentase maksimum 2 desimal.
- **Waktu:** simpan UTC (`timestamptz`), tampilkan WITA untuk pengguna.
- **ID:** UUID untuk ID API; `project_code` untuk kunci bisnis.
- **Penamaan:** `camelCase` untuk TypeScript/JSON, `PascalCase` untuk model Prisma, `snake_case` untuk kolom DB hasil `@map`.
- **Status dokumen:** draft → review → disetujui. Perubahan besar dicatat di [12 §6](./12-roadmap-backlog-risiko.md#6-change-log).
- **Referensi kebijakan:** [`../api/new.md`](../api/new.md) adalah normatif; dokumen planning menjelaskan cara mencapainya.

---

## 5. Glosarium

| Istilah | Arti |
|---|---|
| **BU** | Business Unit — unit usaha MAW Group |
| **CC** | Command Center |
| **L1/L2/L3** | Tingkat kontrak API: read, webhook, command |
| **Change feed** | Daftar perubahan inkremental per entity |
| **Cursor** | Penanda posisi sinkronisasi |
| **Tombstone** | Record bertanda `deleted_at` |
| **Conformance** | Uji kesesuaian BU terhadap standar API |
| **Stale** | Data cache yang melewati batas kesegaran |
| **Eliminasi** | Penghapusan transaksi antar unit dari konsolidasi grup |
| **RTO/RPO** | Target waktu pemulihan / toleransi kehilangan data |
| **Prisma generated types** | Types yang dihasilkan Prisma di `packages/db/generated/prisma`, dipakai backend dan frontend (type-only) |
| **`@cc/contracts`** | Schema TypeBox Elysia dan tipe DTO request/response bersama |

---

## 6. Cara memakai dokumen ini

1. Setujui ruang lingkup dan non-tujuan di [01](./01-ruang-lingkup-dan-tujuan.md).
2. Setujui keputusan arsitektur di [02](./02-arsitektur.md) dan stack di [03](./03-stack-dan-repositori.md).
3. Setujui modul dan backlog di [04](./04-modul-fungsional.md) dan [12](./12-roadmap-backlog-risiko.md).
4. Gunakan [06](./06-spesifikasi-api.md) dan [07](./07-integrasi-bu.md) sebagai kontrak kerja dengan tim BU.
5. Setelah disetujui, dokumen ini menjadi baseline; perubahan lingkup dicatat sebagai change request di [12 §6](./12-roadmap-backlog-risiko.md#6-change-log).

---

## 7. Catatan penting

- Dokumen ini **belum** berisi kode. Implementasi mengikuti backlog di [12](./12-roadmap-backlog-risiko.md).
- Aplikasi BU tidak dibangun di repositori ini.
- Kode referensi klien di [`../clients_files/`](../clients_files/) bersifat **baca-saja**.
- Semua estimasi bersifat indikatif dan bergantung pada kesiapan tim BU.
