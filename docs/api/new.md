# Kebijakan Arsitektur & Standar API — MAW Group Command Center

**Status:** Normatif v1.0 — keputusan arsitektur yang mengikat.
**Tanggal:** 2 Desember 2026.
**Pemilik kebijakan:** Command Center / Integration Team.
**Berlaku untuk:** repositori Command Center ini dan seluruh aplikasi Business Unit (BU) yang terhubung ke Command Center.
**Menggantikan:** `old.md` dan bagian kontrak pada `business-unit-api-standard.md` yang menyebut Cloudflare Workers/D1.

> Kata **WAJIB**, **DILARANG**, **BOLEH**, dan **SEBAIKNYA** dipakai sebagai ketentuan normatif.
> Bila ada dokumen lain yang bertentangan dengan kebijakan ini, dokumen ini yang berlaku.

---

## 1. Ringkasan keputusan

1. **Ruang lingkup aplikasi ini hanya Command Center.** Logika operasional, layar kerja, dan database Business Unit tidak berada di repositori ini.
2. **Business Unit adalah aplikasi terpisah** — repositori, deployment, database, dan siklus rilis sendiri.
3. **Setiap aplikasi memakai PostgreSQL sendiri.** Tidak ada database bersama, tidak ada query lintas database, tidak ada foreign key lintas unit.
4. **Semua backend berjalan di Docker** dan berada dalam **satu network internal** (`maw-internal`).
5. **Tidak menggunakan Cloudflare Workers, D1, R2, KV, Service Binding, atau runtime Cloudflare apa pun.**
6. **Command Center menetapkan standar API bersama** yang wajib dipatuhi setiap BU. Kontrak mesin, mock server, dan conformance test disediakan Command Center.
7. Implementasi Cloudflare yang dikirim klien **bukan target deployment**. Kode itu hanya menjadi referensi aturan bisnis, alur layar, dan skenario uji.

---

## 2. Ruang lingkup

### 2.1 Termasuk

- Aplikasi Command Center: frontend, API, worker/queue, dan PostgreSQL-nya.
- Kontrak API bersama yang dipublikasikan Command Center.
- Topologi Docker, jaringan, autentikasi, observability, backup, dan tata kelola rilis.
- Aturan integrasi Command Center ↔ BU dan BU ↔ BU.

### 2.2 Tidak termasuk

- Implementasi internal aplikasi BU (framework, struktur kode, UI, deployment detail).
- Skema database internal BU.
- Data operasional milik BU (proyek, material, tukang, desain, keuangan unit).
- Kebijakan HR, payroll, atau akuntansi pajak di luar kebutuhan API.

### 2.3 Prinsip pemisahan

- **Command Center tidak menjadi monolith BU.** Aplikasi ini tidak boleh menambahkan modul operasional BU hanya karena “lebih mudah”.
- **BU tidak menjadi bagian dari Command Center.** BU boleh memilih stack sendiri selama memenuhi kontrak API.
- **Satu record, satu penulis.** Hanya aplikasi pemilik data yang boleh menulis record tersebut.
- **Batas sistem = batas tanggung jawab.**

---

## 3. Keputusan arsitektur (ADR)

### ADR-01 — Command Center hanya untuk tata kelola grup

**Keputusan:** Command Center menyimpan identitas, role/position, KPI template, registry unit, state workflow lintas unit, notifikasi, audit akses, dan cache ringkasan BU.

**Konsekuensi:** Command Center tidak menyimpan data operasional BU. Semua data operasional dibaca melalui API BU.

### ADR-02 — Business Unit berada di luar aplikasi ini

**Keputusan:** Setiap BU adalah aplikasi terpisah dengan repositori, pipeline, database, dan admin sendiri.

**Konsekuensi:** Perubahan pada BU tidak boleh memerlukan perubahan kode Command Center selain penambahan registry/konfigurasi. Onboarding unit baru harus mungkin tanpa deploy ulang Command Center.

### ADR-03 — PostgreSQL per aplikasi

**Keputusan:** Setiap aplikasi (Command Center dan setiap BU) memiliki instance/database PostgreSQL sendiri.

**Konsekuensi:**
- DILARANG memakai satu database bersama untuk beberapa unit.
- DILARANG membuat foreign key, join, view, atau trigger yang melintasi database unit.
- DILARANG memakai `dblink`, FDW, atau koneksi langsung ke database unit lain.
- Integrasi hanya melalui API.

### ADR-04 — Docker dan satu network internal

**Keputusan:** Semua backend berjalan sebagai container Docker dalam satu network internal `maw-internal`. Hanya frontend/reverse proxy yang terekspos ke publik.

**Konsekuensi:** API dan database memakai `expose`, bukan `ports`. Tidak ada API/DB yang dapat diakses langsung dari internet.

### ADR-05 — Tanpa Cloudflare Workers

**Keputusan:** DILARANG memakai Cloudflare Workers, D1, R2, KV, Durable Objects, Service Binding, Cron Trigger Cloudflare, atau API khusus Cloudflare lainnya.

**Konsekuensi:**
- Kode referensi klien yang memakai `wrangler.toml`, `env.DB`, `caches.default`, Service Binding, atau `ctx.waitUntil()` tidak boleh disalin sebagai fondasi produksi.
- Runtime target adalah container Linux + Node.js/PHP/Go/Python (pilih per aplikasi) + PostgreSQL.
- Penyimpanan berkas memakai object storage internal (MinIO/S3-compatible) atau volume persisten, bukan R2/KV.

### ADR-06 — Command Center sebagai pemilik standar API

**Keputusan:** Command Center menetapkan, mempublikasikan, dan menguji standar API bersama. BU wajib lulus conformance sebelum go-live.

**Konsekuensi:** Kontrak API adalah produk yang berversi. Perubahan breaking harus melalui `/v2` dan periode deprecation.

---

## 4. Topologi & jaringan

```text
Internet
   │ HTTPS
   ▼
┌──────────────────────── maw-public ─────────────────────────┐
│ reverse proxy / frontend                                    │
│   cc.mawgroup.id       → cc-frontend                        │
│   tajama.mawgroup.id   → tajama-frontend                    │
│   natara.mawgroup.id   → natara-frontend                    │
│   ...                                                       │
└──────────────────────────────┬──────────────────────────────┘
                               │ proxy /api/* (path tetap)
┌──────────────────────────────▼──────────────────────────────┐
│                        maw-internal                          │
│  cc-api        + cc-postgres        + cc-worker              │
│  tajama-api    + tajama-postgres                             │
│  natara-api    + natara-postgres                             │
│  daarp-api     + daarp-postgres                              │
│  bangun-nusa-api + bangun-nusa-postgres                      │
│  ati-api       + ati-postgres                                │
│  auth-api      + auth-postgres                               │
│  queue (Redis/RabbitMQ) + observability                      │
└──────────────────────────────────────────────────────────────┘
```

### 4.1 Aturan jaringan

1. **Hanya frontend/reverse proxy** yang mem-publish port publik (`443`).
2. **API dan PostgreSQL** hanya memakai `expose` di `maw-internal`. DILARANG memakai `ports` untuk API/DB.
3. **Frontend dual-homed**: `maw-public` untuk pengguna dan `maw-internal` untuk mem-proxy ke API-nya sendiri.
4. **Frontend hanya mem-proxy path yang diizinkan** ke API-nya sendiri. DILARANG menerima target host/path dari pengguna (cegah SSRF).
5. **Database hanya boleh diakses oleh API pemiliknya.** Container unit lain tidak boleh memiliki kredensial database tersebut.
6. **Egress internet** melalui network/proxy egress terpisah. `maw-internal` harus `internal: true`.
7. **TLS** berhenti di reverse proxy publik. HTTP diizinkan di `maw-internal`; mTLS BOLEH ditambahkan untuk unit berisiko tinggi.
8. **Isolasi network bukan autentikasi.** Setiap API tetap memvalidasi token/scope.

### 4.2 Contoh ringkas Docker Compose

```yaml
services:
  cc-frontend:
    networks: [maw-public, maw-internal]
    ports: ["443:443"]

  cc-api:
    networks: [maw-internal]
    expose: ["8080"]
    depends_on:
      cc-postgres:
        condition: service_healthy

  cc-postgres:
    image: postgres:18-alpine
    networks: [maw-internal]
    expose: ["5432"]
    volumes: ["cc-pgdata:/var/lib/postgresql"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U cc -d cc"]
      interval: 10s
      timeout: 5s
      retries: 5

  tajama-api:
    networks: [maw-internal]
    expose: ["8080"]

  tajama-postgres:
    image: postgres:18-alpine
    networks: [maw-internal]
    expose: ["5432"]
    volumes: ["tajama-pgdata:/var/lib/postgresql"]

networks:
  maw-public: {}
  maw-internal:
    internal: true

volumes:
  cc-pgdata: {}
  tajama-pgdata: {}
```

### 4.3 Aturan Compose

- Setiap service WAJIB memiliki `healthcheck`.
- Setiap API WAJIB memiliki `depends_on` dengan `condition: service_healthy` untuk database-nya.
- WAJIB menetapkan batas resource (`deploy.resources.limits` atau `mem_limit`/`cpus`) agar satu unit tidak menghabiskan host.
- WAJIB menetapkan `restart: unless-stopped` untuk service produksi.
- DILARANG memakai tag image `latest` di produksi; gunakan versi/digest tetap.
- DILARANG menaruh secret di `docker-compose.yml`; gunakan Docker secret, file env terpisah yang tidak di-commit, atau secret manager.

---

## 5. Komponen dan tanggung jawab

| Komponen | Pemilik | Tanggung jawab |
|---|---|---|
| `cc-frontend` | Command Center | UI grup, portal, dashboard |
| `cc-api` | Command Center | Identitas, role, KPI, registry, workflow lintas unit, cache |
| `cc-postgres` | Command Center | Database Command Center |
| `cc-worker` | Command Center | Job async: sinkronisasi, rekonsiliasi, notifikasi |
| `auth-api` (atau modul di `cc-api` sampai diekstrak) | Platform | Better Auth (user), OAuth2 client credentials (service), JWKS |
| `queue` | Platform | Antrean async, retry, dead-letter |
| `observability` | Platform | Log, metrik, tracing, alert |
| `<unit>-frontend` | BU | UI unit |
| `<unit>-api` | BU | API standar + logika operasional |
| `<unit>-postgres` | BU | Database unit |

**Command Center DILARANG** memegang kredensial database BU, menjalankan migrasi BU, atau menulis langsung ke database BU.

---

## 6. Standar API bersama

Standar ini wajib diimplementasikan setiap BU. Command Center menyediakan OpenAPI 3.1, mock server, dan conformance test.

### 6.1 Prinsip

- API adalah **kontrak**, bukan implementasi.
- Perubahan aditif BOLEH dalam versi yang sama; perubahan breaking WAJIB `/v2`.
- Klien WAJIB mengabaikan field yang tidak dikenal.
- API BU adalah **system of record** untuk domainnya.
- Command Center adalah **system of record** untuk identitas, role/position, KPI, registry, dan workflow lintas unit.

### 6.2 Transport dan format

| Aspek | Ketentuan |
|---|---|
| Protokol | HTTPS untuk publik; HTTP diizinkan di `maw-internal` |
| Format | JSON UTF-8, `Content-Type: application/json` |
| Penamaan field | `snake_case` |
| Path | Plural, kebab-case: `/finance-entries`, `/payment-requests` |
| Versi | Di URL: `/v1`, `/v2` |
| Ukuran respons | Maksimum 1 MB per halaman |
| Kompresi | `gzip` bila `Accept-Encoding: gzip` |
| Base URL internal | `http://<unit>-api:8080/v1` |

### 6.3 Autentikasi dan otorisasi

**User di Command Center:** WAJIB memakai **Better Auth** yang dijalankan di Elysia (`apps/api`, atau `apps/auth` bila diekstrak) dengan adapter Prisma/PostgreSQL.

- Better Auth menangani pendaftaran dan login email+password, sesi HttpOnly, verifikasi email, OAuth provider opsional, rate limit, serta plugin admin/2FA bila diaktifkan.
- Tabel `user`, `session`, `account`, dan `verification` dikelola Better Auth. Command Center DILARANG membuat tabel password/sesi sendiri.
- Handler dipasang di `/api/auth/*` (basePath default) melalui `app.mount(auth.handler)`. Route yang dilindungi memakai macro `auth: true` dan `auth.api.getSession`.
- Environment wajib: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`; origin frontend didaftarkan di `trustedOrigins`.
- Peran dan akses per unit tetap menjadi data Command Center (`user_unit_roles`, `roles`, `permissions`) dan tidak disimpan di tabel Better Auth.

**Untuk identitas user yang dipakai BU (SSO):** gunakan OIDC provider dari Better Auth atau IdP korporat. Token yang diterima BU memuat klaim:

```json
{
  "sub": "b1f0...",
  "unit_code": "TAJAMA",
  "role": "admin",
  "position_code": "TJ_BD",
  "email": "user@mawgroup.id",
  "iss": "https://auth.mawgroup.id",
  "aud": "tajama-api",
  "exp": 1795000900
}
```

- BU WAJIB memakai `sub` sebagai `user_id` global.
- BU DILARANG membuat user ID sendiri untuk identitas grup.
- Bila satu pengguna memiliki akses ke beberapa unit, token diterbitkan **per unit** (satu `unit_code` per token). Jangan menggabungkan beberapa unit dalam satu klaim.

**Service-to-service:** OAuth2 Client Credentials.

```http
POST http://auth-api:8080/oauth2/token
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials
&client_id=<command-center-client>
&client_secret=<secret>
&scope=bu.read bu.write
```

| Scope | Hak |
|---|---|
| `bu.read` | Semua endpoint L1 |
| `bu.write` | Endpoint L3 (command) |
| `bu.webhook` | Registrasi/uji webhook |

- Access token JWT berlaku **15 menit**; Command Center melakukan cache dan refresh.
- Satu kredensial = satu unit. Token hanya boleh mengakses unit pada klaim `unit_code`.
- Secret disimpan di secret manager; rotasi maksimum **90 hari** dengan overlap 7 hari.
- **Fallback HMAC** (`X-API-Key` + `X-Signature: sha256=<hmac(timestamp + "." + body)>`) hanya BOLEH untuk unit yang belum mampu OAuth2, dengan persetujuan tertulis dan tanggal sunset maksimum 6 bulan.

### 6.4 Header wajib

| Header | Arah | Keterangan |
|---|---|---|
| `Authorization: Bearer <token>` | Request | WAJIB |
| `X-Request-Id` | Request | UUID; WAJIB untuk POST/PATCH, disarankan untuk GET |
| `Accept: application/json` | Request | WAJIB |
| `Idempotency-Key` | Request POST | UUID; WAJIB untuk L3 |
| `If-Match` | Request PATCH | Nilai `version`/ETag |
| `X-RateLimit-Limit` | Response | Batas request per menit |
| `X-RateLimit-Remaining` | Response | Sisa kuota |
| `X-RateLimit-Reset` | Response | Waktu reset (epoch detik) |
| `Retry-After` | Response 429/503 | Detik sampai boleh retry |

Bila GET tidak membawa `X-Request-Id`, BU membuat ID sendiri dan mengembalikannya di header serta `meta.request_id`.

`Authorization: Bearer` berlaku untuk **service-to-service ke BU**. Untuk pengguna di Command Center, autentikasi memakai **cookie sesi Better Auth** dan tidak mengirim header `Authorization`.

### 6.5 Envelope respons

**Satu object:**

```json
{
  "data": {
    "id": "0f1c2d3e-4a5b-4c6d-8e7f-901234567890",
    "unit_code": "TAJAMA",
    "project_code": "MAW-PRJ-2026-001",
    "name": "Workshop Fit-Out"
  },
  "meta": {
    "request_id": "3f1c2d3e-4a5b-4c6d-8e7f-901234567890",
    "unit_code": "TAJAMA",
    "api_version": "1.0",
    "generated_at": "2026-11-23T01:30:00.000Z"
  }
}
```

**Daftar:** `data: []`, plus `meta.has_more` dan `meta.next_cursor`.

### 6.6 Error

WAJIB memakai **RFC 9457 Problem Details** dengan `Content-Type: application/problem+json`.

```json
{
  "type": "https://errors.mawgroup.id/validation",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_ERROR",
  "detail": "Field 'name' wajib diisi.",
  "instance": "/v1/projects",
  "request_id": "3f1c2d3e-4a5b-4c6d-8e7f-901234567890",
  "errors": [
    { "field": "name", "code": "REQUIRED", "message": "Wajib diisi" }
  ]
}
```

| HTTP | `code` | Kapan |
|---|---|---|
| 400 | `BAD_REQUEST`, `INVALID_CURSOR` | Parameter tidak valid |
| 401 | `UNAUTHENTICATED` | Token tidak ada/kedaluwarsa |
| 403 | `FORBIDDEN` | Scope/unit tidak sesuai |
| 404 | `NOT_FOUND` | Resource tidak ada |
| 409 | `CONFLICT`, `VERSION_CONFLICT`, `IDEMPOTENCY_KEY_REUSED` | Konflik konkurensi/idempotensi |
| 410 | `CURSOR_EXPIRED` | Cursor lebih tua dari retensi |
| 422 | `VALIDATION_ERROR` | Payload tidak valid |
| 429 | `RATE_LIMITED` | Kuota habis |
| 500 | `INTERNAL` | Kesalahan BU |
| 503 | `UNAVAILABLE` | Maintenance/dependency down |

DILARANG mengembalikan stack trace, SQL, atau PII di error.

### 6.7 Pagination dan sinkronisasi

- `limit`: default **50**, maksimum **200**.
- `cursor`: string opaque (base64), tidak boleh diasumsikan klien.
- Urutan sinkronisasi: `updated_at ASC, id ASC`.
- Urutan UI: `created_at DESC`.
- Cursor tidak valid → `400 INVALID_CURSOR`.
- DILARANG memakai offset untuk dataset besar.

Dua mekanisme sinkronisasi, keduanya WAJIB di L1:

1. Per resource: `GET /v1/projects?updated_since=...`
2. Change feed: `GET /v1/changes?since=...&cursor=...`

Aturan:

- `since`/`updated_since` memakai waktu server BU.
- Command Center menyimpan cursor per `(unit_code, stream)`.
- Overlap 5 menit saat meminta perubahan (clock skew).
- Deduplikasi berdasarkan `event_id` atau `(id, updated_at)`.
- Full backfill minimal sekali seminggu.
- Delete muncul sebagai tombstone (`deleted_at`), minimum **90 hari**.
- Cursor lebih tua dari retensi → `410 CURSOR_EXPIRED`, Command Center wajib full backfill.
- Polling gagal di-retry dengan exponential backoff + jitter, maksimum 5 kali, menghormati `Retry-After`.
- Command Center memakai circuit breaker per unit.

### 6.8 Idempotensi dan konkurensi

- Setiap `POST` WAJIB menyertakan `Idempotency-Key` (UUID).
- BU menyimpan key + respons selama **24 jam**.
- Replay dengan key dan payload sama → respons awal + `Idempotent-Replay: true`.
- Key sama dengan payload berbeda → `409 IDEMPOTENCY_KEY_REUSED`.
- Setiap record memiliki `version` (integer, mulai 1), naik setiap update.
- `PATCH` WAJIB `If-Match: "<version>"`; mismatch → `409 VERSION_CONFLICT`.
- `GET` mengembalikan `ETag: "<version>"`.

### 6.9 Waktu, uang, dan ID

| Tipe | Ketentuan |
|---|---|
| Timestamp | ISO 8601 UTC dengan milidetik, akhiran `Z` |
| Tanggal bisnis | `YYYY-MM-DD`, zona `Asia/Jakarta` |
| Uang | `BIGINT` satuan terkecil (IDR = rupiah penuh) atau `NUMERIC(18,2)`; DILARANG `float`/`double` |
| Mata uang | ISO 4217; saat ini `IDR` |
| Persentase | Number `0..100`, maksimum 2 desimal |
| ID API | UUID v4/v7, immutable |
| Kunci bisnis | `project_code` unik per grup, contoh `MAW-PRJ-2026-001` |
| Identitas global | `(unit_code, resource, id)`; `external_ref` opsional untuk sistem lama |

Di PostgreSQL:

- `timestamptz` untuk waktu.
- `uuid` untuk ID API.
- `numeric`/`bigint` untuk uang.
- `citext` atau `lower()` + unique index untuk email/username.

### 6.10 Versi dan deprecation

- Major version di URL (`/v1`).
- Perubahan aditif diizinkan dalam versi yang sama.
- Perubahan breaking → `/v2`.
- Versi lama didukung minimum **6 bulan** setelah `/v2`.
- Header `Deprecation` dan `Sunset` WAJIB pada endpoint yang akan dihentikan.
- Setiap BU WAJIB menyediakan `GET /v1/meta` berisi `api_version`, `changelog_url`, dan `capabilities`.

### 6.11 Webhook

**Endpoint Command Center (disediakan Command Center, dipanggil BU):**

```http
POST http://cc-api:8080/hooks/bu/{unit_code}
Content-Type: application/json
X-MAW-Event: record.upserted
X-MAW-Event-Id: 8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d
X-MAW-Delivery: 3f1c2d3e-4a5b-4c6d-8e7f-901234567890
X-MAW-Timestamp: 1763861400
X-MAW-Signature: t=1763861400,v1=5f2c...
```

Aturan:

- Signature `HMAC-SHA256(secret, timestamp + "." + raw_body)`, hex.
- Replay window ±5 menit.
- Respons sukses `202` dalam ≤5 detik.
- Retry: 1m, 5m, 15m, 1h, 6h, 24h; berhenti pada 2xx.
- Setelah 24 jam → dead-letter; BU wajib memberi tahu Command Center.
- At-least-once; Command Center deduplikasi `event_id` selama 7 hari.
- Urutan tidak dijamin; Command Center mengabaikan `version` lebih lama.
- Rotasi secret dual-key dengan overlap 7 hari.

Jika webhook belum tersedia, Command Center tetap polling `/changes` setiap **5 menit**. Webhook tidak menggantikan change feed.

### 6.12 Command endpoint (L3)

Diperlukan hanya untuk objek lintas unit yang state kanoniknya dimiliki Command Center.

| Method | Path | Kegunaan |
|---|---|---|
| `POST` | `/requests` | Mengirim request lintas unit ke BU tujuan |
| `PATCH` | `/requests/{id}` | Memperbarui status eksekusi request |
| `POST` | `/opportunities` | Mengirim sinyal opportunity ke BU pemilik |

Aturan:

- WAJIB `Idempotency-Key` dan scope `bu.write`.
- `POST` mengembalikan `201`; replay mengembalikan hasil yang sama.
- `PATCH` WAJIB `If-Match`; status hanya bergerak maju sesuai state machine.
- BU DILARANG mengubah `from_unit`, `source_unit`, atau `owner_unit`.
- Command Center tetap pemilik state kanonik; BU menyimpan salinan eksekusi dan melaporkan perubahan lewat webhook.

### 6.13 Katalog endpoint baseline (L1)

Setiap BU WAJIB menyediakan endpoint berikut. Unit yang tidak memiliki domain terkait tetap menyediakan endpoint dan mengembalikan data kosong, kecuali `/kpi-actuals` yang opsional.

| Method | Path | Kegunaan | Filter penting |
|---|---|---|---|
| `GET` | `/health` | Liveness/readiness, tanpa auth | — |
| `GET` | `/meta` | Profil unit, versi API, kapabilitas | — |
| `GET` | `/changes` | Change feed | `since` (wajib), `cursor`, `limit` |
| `GET` | `/projects` | Daftar project | `status`, `origin`, `updated_since`, `updated_before` |
| `GET` | `/projects/{id}` | Detail project | — |
| `GET` | `/project-progress` | Progress per project/periode | `project_id`, `updated_since`, `period_from`, `period_to` |
| `GET` | `/opportunities` | Opportunity milik unit | `status`, `confidence`, `updated_since` |
| `GET` | `/requests` | Request yang melibatkan unit | `status`, `request_type`, `direction`, `updated_since` |
| `GET` | `/finance-entries` | Entri keuangan | `entry_type`, `source_type`, `date_from`, `date_to`, `updated_since` |
| `GET` | `/obligations` | Kewajiban unit | `obligation_type`, `status`, `updated_since` |
| `GET` | `/intercompany-transactions` | Transaksi antarunit | `status`, `direction`, `counterparty_unit`, `updated_since` |
| `GET` | `/payment-requests` | Permintaan pembayaran | `status`, `date_from`, `date_to`, `updated_since` |
| `GET` | `/workers` | Database tenaga kerja | `status`, `skill`, `updated_since` |
| `GET` | `/material-requests` | Kebutuhan material | `status`, `project_id`, `updated_since` |
| `GET` | `/design-signals` | Sinyal desain | `status`, `owner_unit`, `updated_since` |
| `GET` | `/kpi-actuals` | Actual KPI (opsional) | `period`, `user_id`, `updated_since` |

Catatan:

- Setiap daftar mendukung `limit`, `cursor`, `updated_since`; `/changes` memakai `since`.
- `direction`: `IN` (unit penerima/pembeli) atau `OUT` (unit pengirim/penjual).
- `GET /health` tidak memerlukan autentikasi dan tidak boleh membocorkan detail internal.
- `entity` yang diizinkan di change feed: `project`, `project_progress`, `opportunity`, `request`, `finance_entry`, `obligation`, `intercompany_transaction`, `payment_request`, `worker`, `material_request`, `design_signal`, `kpi_actual`.

### 6.14 Field wajib per resource

| Resource | Field wajib | Enum penting |
|---|---|---|
| `project` | `id`, `unit_code`, `project_code`, `name`, `owner_unit`, `origin`, `value`, `currency`, `status`, `created_at`, `updated_at`, `version` | `origin`: `EXTERNAL_DIRECT`, `RUMSY`, `AZETTA`, `INTERNAL_MAW`, `OTHER`; `status`: `DRAFT`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, `CANCELLED` |
| `project_progress` | `id`, `unit_code`, `project_id`, `reported_at`, `progress_pct`, `status`, `created_at`, `updated_at`, `version` | `progress_pct` 0–100 |
| `opportunity` | `id`, `unit_code`, `source_unit`, `owner_unit`, `title`, `value`, `currency`, `confidence`, `status`, `created_at`, `updated_at`, `version` | `confidence`: `LOW`, `MEDIUM`, `HIGH`; `status`: `SIGNAL`, `IDENTIFIED`, `QUALIFIED`, `ESTIMATING`, `PROPOSAL`, `NEGOTIATION`, `WON`, `LOST` |
| `request` | `id`, `unit_code`, `from_unit`, `to_unit`, `request_type`, `title`, `priority`, `status`, `created_at`, `updated_at`, `version` | `request_type`: `MANPOWER`, `MATERIAL`, `SPECIALIST`, `DESIGN`, `RND`, `PAYMENT`, `GENERAL`; `status`: `NEW`, `ACKNOWLEDGED`, `IN_PROGRESS`, `BLOCKED`, `DONE`, `CANCELLED`, `REJECTED` |
| `finance_entry` | `id`, `unit_code`, `entry_type`, `source_type`, `amount`, `currency`, `description`, `transaction_date`, `created_at`, `updated_at`, `version` | `entry_type`: `REVENUE`, `EXPENSE`, `RECEIVABLE`, `PAYABLE`; `source_type`: `EXTERNAL`, `INTERCOMPANY`, `HOLDING`, `KSPPS_PROGRAM` |
| `obligation` | `id`, `unit_code`, `obligation_type`, `counterparty`, `original_value`, `paid_value`, `outstanding_value`, `monthly_installment`, `currency`, `status`, `created_at`, `updated_at`, `version` | `obligation_type`: `HOLDING_LOAN`, `RUMSY`, `RUMANI`, `TRADE_PAYABLE`, `OTHER` |
| `intercompany_transaction` | `id`, `unit_code`, `pair_id`, `buyer_unit`, `seller_unit`, `direction`, `value`, `currency`, `status`, `created_at`, `updated_at`, `version` | `status`: `OPEN`, `CONFIRMED`, `SETTLED`, `DISPUTED`; `direction`: `IN`, `OUT` |
| `payment_request` | `id`, `unit_code`, `amount`, `currency`, `description`, `status`, `requested_by`, `created_at`, `updated_at`, `version` | `status`: `PENDING`, `APPROVED`, `REJECTED`, `PAID`, `CANCELLED` |
| `worker` | `id`, `unit_code`, `name`, `primary_skill`, `skill_level`, `status`, `created_at`, `updated_at`, `version` | `skill_level`: `BEGINNER`, `INTERMEDIATE`, `ADVANCED`; `status`: `AVAILABLE`, `ASSIGNED`, `TRAINING`, `LEAVE`, `NOT_ACTIVE` |
| `material_request` | `id`, `unit_code`, `requesting_unit`, `item`, `qty`, `unit`, `needed_date`, `status`, `created_at`, `updated_at`, `version` | `status`: `REQUESTED`, `APPROVED`, `PROCURING`, `DELIVERED`, `CANCELLED` |
| `design_signal` | `id`, `unit_code`, `owner_unit`, `title`, `description`, `status`, `created_at`, `updated_at`, `version` | `status`: `DRAFT`, `SENT`, `QUALIFIED`, `CONVERTED`, `DROPPED` |
| `kpi_actual` | `id`, `unit_code`, `period`, `user_id`, `kpi_code`, `actual_value`, `status`, `created_at`, `updated_at`, `version` | `status`: `SUBMITTED`, `VERIFIED` |

Aturan tambahan:

- `unit_code` harus sama dengan unit pemilik API.
- `outstanding_value = max(0, original_value - paid_value)`.
- `project_code` unik dan tidak berubah setelah dibuat.
- PII (`name`, `email`, `phone`) WAJIB ditandai di OpenAPI dan DILARANG masuk query string/log.

### 6.15 Non-functional dan rate limit

| Aspek | Target |
|---|---|
| Availability | 99,5% per bulan |
| Latency baca | p95 < 500 ms, p99 < 1 s |
| Freshness | ≤5 menit dengan webhook; ≤15 menit dengan polling |
| Full backfill | 30 hari data < 10 menit per resource |
| Rate limit | 120 request/menit per client; burst 240 |
| Halaman maksimum | 200 record |
| Payload maksimum | 1 MB |
| Retensi tombstone | 90 hari |
| Retensi log API | 90 hari |
| Token TTL | 15 menit |
| Rotasi secret | 90 hari |
| Maintenance window | Diumumkan 48 jam sebelumnya |

Perilaku klien integrasi:

- Timeout 10 detik; retry maksimum 5 kali dengan exponential backoff + jitter.
- Menghormati `Retry-After` pada `429`/`503`.
- Circuit breaker per unit: setelah 5 kegagalan beruntun, tampilkan data terakhir dengan label `stale since`.
- Satu unit gagal tidak boleh menggagalkan sinkronisasi unit lain.

---

## 7. Kepemilikan data

| Domain | System of record | Peran Command Center |
|---|---|---|
| Unit, registry, konfigurasi integrasi | Command Center | Sumber kebenaran |
| Identitas user, role, position, KPI template | Command Center | Sumber kebenaran |
| KPI bulanan, work item, notifikasi | Command Center | Sumber kebenaran |
| Request lintas unit & sinyal opportunity lintas unit | Command Center | Sumber kebenaran alur |
| Opportunity pipeline milik unit | BU | Pull, agregasi |
| Project & progress | BU | Pull, cache, agregasi |
| Finance entry, obligation, payment request | BU | Pull, agregasi, alert |
| Intercompany transaction | BU (masing-masing sisi) | Rekonsiliasi `pair_id` |
| Worker, material request, design signal | BU | Pull, agregasi |
| Audit akses API | Command Center + BU | Log terpusat dan log lokal |

Aturan:

- Command Center **tidak** menyetujui pembayaran. Approval tetap di Finance BU.
- Command Center **tidak** menulis data operasional BU kecuali command lintas unit di §6.12.
- BU **tidak** menjadi sumber kebenaran data grup.
- DILARANG dual-write. Gunakan satu penulis, lalu shadow-read untuk verifikasi.

---

## 8. PostgreSQL dan operasi

### 8.1 Standar database

- PostgreSQL **18** (image resmi `postgres:18-alpine`).
- Pada PostgreSQL 18+, volume WAJIB di-mount ke `/var/lib/postgresql` (bukan `/var/lib/postgresql/data`); `PGDATA` default image adalah `/var/lib/postgresql/18/docker`.
- Satu database per aplikasi; satu role aplikasi; DILARANG memakai superuser untuk aplikasi.
- Migrasi WAJIB berversi dan forward-only (Flyway, Alembic, Prisma Migrate, atau setara).
- DILARANG mengubah migrasi yang sudah diterapkan.
- DILARANG menjalankan SQL manual di produksi; semua perubahan melalui migrasi.
- DILARANG menyimpan uang sebagai `float`/`double`.
- WAJIB memakai `timestamptz`.
- WAJIB membuat index untuk kolom filter API (`updated_at`, `status`, `unit_code`, `project_code`).
- WAJIB mengaktifkan `pg_stat_statements` dan slow query log.
- WAJIB memakai connection pool (PgBouncer atau pool di aplikasi) dan membatasi `max_connections`.
- Migrasi WAJIB dijalankan sebagai job/step terpisah, bukan otomatis saat container API start.

### 8.2 Backup dan pemulihan

- Backup logis harian + WAL archiving/PITR.
- Retensi minimum 30 hari.
- Uji restore minimum sekali per kuartal.
- Backup disimpan di lokasi terpisah dari host produksi.
- DILARANG menganggap volume Docker sebagai backup.

### 8.3 Observability

Setiap API WAJIB menyediakan:

- `GET /health` (liveness) dan `GET /health/ready` (readiness: DB + dependency).
- Log terstruktur JSON: `request_id`, `unit_code`, `endpoint`, `status`, `latency`, `record_count`; tanpa PII/body.
- Metrik: request count, error rate, latency p50/p95/p99, rate-limit hits, last successful sync.
- Tracing bila memungkinkan.
- Dashboard dan alert per unit.

### 8.4 Lingkungan dan rilis

- Tiga lingkungan: `dev`, `staging`, `prod`.
- DILARANG mengakses database produksi dari lingkungan dev.
- Pipeline WAJIB: lint → unit test → contract test → build image → scan → deploy staging → smoke test → deploy prod.
- Rilis WAJIB dapat di-rollback.
- SEBAIKNYA tidak deploy produksi pada akhir pekan atau menjelang hari libur tanpa persetujuan tertulis.

---

## 9. Migrasi dari implementasi Cloudflare klien

Implementasi klien di `docs/clients_files/MAW-Group-Kode-2026-12-02/` adalah **referensi**, bukan target.

| Yang dipakai ulang | Yang dibuang |
|---|---|
| Aturan bisnis per unit (status, bobot tahap, formula asesmen, perhitungan tagihan) | Cloudflare Workers, `wrangler.toml`, D1, R2, KV, Service Binding, Cron Trigger |
| Alur layar, label, cetakan, ekspor Excel/PDF | Skema D1 sebagai skema produksi |
| Skema domain sebagai referensi | Autentikasi password per unit + HMAC sebagai standar final |
| Skenario uji `_pengujian/` | Ketergantungan pada `caches.default`, `ctx.waitUntil`, dan runtime edge |
| Data contoh untuk validasi | Arsitektur satu Worker per unit |

Langkah migrasi:

1. **Bekukan** kode referensi; jangan diubah.
2. **Ekstrak** aturan bisnis dan skenario uji menjadi dokumen + test.
3. **Bangun Command Center** (`cc-frontend`, `cc-api`, `cc-postgres`, `cc-worker`).
4. **Bangun API BU** dengan PostgreSQL sendiri, mengikuti §6.
5. **Implementasikan L1** (read + change feed), lalu L2 (webhook), lalu L3 (command) bila diperlukan.
6. **Conformance test** sebelum go-live.
7. **Cutover per unit**; shadow-read untuk verifikasi; tanpa dual-write.
8. **Rekonsiliasi** penuh, lalu hapus cache lama.

DILARANG menyalin kode Cloudflare apa adanya ke produksi. Penyalinan aturan bisnis BOLEH dilakukan setelah diuji.

---

## 10. Tata kelola standar

- **Pemilik standar:** Command Center / Integration Team.
- **Kontrak mesin:** OpenAPI 3.1 yang dipublikasikan Command Center.
- **Perubahan:** melalui RFC; wajib mencantumkan alasan, dampak, versi, dan rencana migrasi.
- **Breaking change:** wajib `/v2`, changelog, dan periode deprecation minimum 6 bulan.
- **Conformance:** setiap BU wajib lulus test suite sebelum go-live dan setiap kali ada perubahan major.
- **Pengecualian:** hanya dengan persetujuan tertulis, berlaku maksimum 90 hari, dan wajib punya rencana penutupan.
- **Tinjauan:** standar ditinjau minimum setiap 6 bulan.

### Checklist conformance BU

- [ ] `GET /health` dan `GET /meta` tersedia
- [ ] Autentikasi menolak token tanpa scope/unit yang benar
- [ ] `X-Request-Id` dikembalikan
- [ ] Envelope `data`/`meta` konsisten
- [ ] Pagination cursor stabil dan tidak duplikat
- [ ] `updated_since` mengembalikan perubahan yang benar
- [ ] Delete muncul sebagai tombstone
- [ ] Error memakai RFC 9457
- [ ] `Idempotency-Key` berfungsi (L3)
- [ ] `If-Match` menolak versi lama (L3)
- [ ] Rate limit mengembalikan header dan `429`
- [ ] Webhook signature valid dan retry berjalan (L2)
- [ ] Tidak ada PII di query string/log
- [ ] OpenAPI lolos lint dan sesuai implementasi

---

## 11. Larangan eksplisit

1. DILARANG memakai Cloudflare Workers, D1, R2, KV, Durable Objects, Service Binding, atau Cron Trigger Cloudflare di lingkungan mana pun.
2. DILARANG menaruh logika operasional atau database BU di repositori Command Center.
3. DILARANG menghubungkan API ke database unit lain, termasuk melalui `dblink`, FDW, atau kredensial bersama.
4. DILARANG mem-publish port API atau PostgreSQL ke publik.
5. DILARANG memakai satu database/schema bersama untuk beberapa unit.
6. DILARANG dual-write antar sistem.
7. DILARANG menyimpan secret di repositori, `docker-compose.yml`, atau image.
8. DILARANG memakai `latest` untuk image produksi.
9. DILARANG mengandalkan cron tunggal untuk outbox; gunakan queue + dead-letter.
10. DILARANG menganggap volume Docker sebagai backup.
11. DILARANG melakukan perubahan breaking tanpa `/v2` dan masa deprecation.
12. DILARANG mengakses database produksi dari lingkungan dev.

---

## 12. Definition of Done

Sebuah unit dianggap siap terhubung bila:

- [ ] Memiliki repositori, pipeline, dan database PostgreSQL sendiri.
- [ ] Berjalan sebagai container di `maw-internal` tanpa port publik.
- [ ] Lulus seluruh checklist conformance §10.
- [ ] OpenAPI-nya sesuai implementasi dan lolos lint.
- [ ] Health check, log, metrik, dan alert tersedia.
- [ ] Backup + restore teruji.
- [ ] Tidak ada ketergantungan Cloudflare.
- [ ] Tidak ada akses langsung ke database unit lain.
- [ ] Rekonsiliasi awal dengan Command Center cocok (jumlah record, total nilai, sampel acak).
- [ ] Runbook operasional dan kontak teknis tersedia.

---

## 13. Referensi

- Panduan implementasi praktis BU: [`panduan-api-bu.md`](./panduan-api-bu.md)
- Rencana implementasi: [`../planning/README.md`](../planning/README.md)
- Visi produk klien: [`../client-vision-maw-group-os.md`](../client-vision-maw-group-os.md)
- Draf lama (historis): [`old.md`](./old.md)
- Dokumen kontrak hasil penyelarasan Cloudflare (historis, bukan target): [`business-unit-api-standard.md`](./business-unit-api-standard.md)
- Kontrak OpenAPI (harus ditulis ulang mengikuti kebijakan ini): [`openapi-business-unit.v1.yaml`](./openapi-business-unit.v1.yaml)
- Kode referensi klien (baca-saja): `../clients_files/MAW-Group-Kode-2026-12-02/MAW-Group-Kode/`
