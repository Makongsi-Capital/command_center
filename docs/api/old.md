# Standar Integrasi API Business Unit

**Status:** Draf v1 — untuk disepakati sebelum aplikasi Business Unit dibangun.
**Konteks:** Command Center MAW Group OS, hasil pemisahan dari envision klien di
[`../clients_files/app/`](../clients_files/app/).
**Kontrak mesin:** [`openapi-business-unit.v1.yaml`](./openapi-business-unit.v1.yaml).

---

## 1. Jawaban singkat

**Bisa.** Aplikasi setiap Business Unit (BU) dapat dibangun, dideploy, dan dioperasikan terpisah
dari Command Center. Command Center kemudian berperan sebagai **group hub**: agregasi, orkestrasi
lintas unit, dan satu pintu bagi Board serta karyawan.

Namun pemisahan ini hanya aman jika empat hal disepakati lebih dulu:

1. **Ada kontrak API yang versi dan diuji** — bukan integrasi ad-hoc per unit.
2. **Ada identitas global** — satu `user_id` untuk Command Center dan seluruh BU.
3. **Ada pemilik data yang jelas** — satu record hanya boleh punya satu penulis.
4. **Ada mekanisme sinkronisasi dan rekonsiliasi** — karena tidak ada lagi transaksi database
   lintas unit.

Tanpa empat hal itu, pemisahan akan memindahkan kompleksitas dari satu database ke tujuh
integrasi yang berbeda-beda.

### Keuntungan

| Keuntungan | Penjelasan |
|---|---|
| Otonomi BU | Setiap BU dapat memilih stack, siklus rilis, dan prioritasnya sendiri |
| Isolasi kegagalan | Aplikasi TAJAMA down tidak mematikan aplikasi Natara |
| Kepemilikan data | Tim BU menguasai data operasionalnya |
| Skalabilitas organisasi | Unit baru cukup mengimplementasikan kontrak yang sama |
| Kejelasan audit | Batas sistem sama dengan batas tanggung jawab |

### Konsekuensi yang harus diterima

| Konsekuensi | Mitigasi |
|---|---|
| Tidak ada transaksi ACID lintas unit | Sagas + idempotency + kompensasi |
| Data eventually consistent | Target freshness eksplisit (≤5–15 menit) + webhook |
| Tujuh deployment dan tujuh kredensial | Reverse proxy/frontend, template kontrak, conformance test |
| Identitas dan role bisa terpecah | Central IdP / SSO, klaim unit & role di token |
| Laporan grup bisa tertinggal | Change feed, rekonsiliasi harian, alert drift |
| Biaya integrasi berulang | Standar ini + OpenAPI + mock server + test suite |

---

## 2. Arsitektur target

**Topologi yang dipilih:** semua API — Command Center maupun seluruh Business Unit — berada dalam
**satu Docker network terisolasi**. Setiap aplikasi memiliki frontend sendiri yang terekspos ke
publik; frontend mem-proxy request ke API-nya di dalam network. Tidak ada API yang di-publish
langsung ke internet.

```text
Internet
   │ HTTPS
   ▼
┌──────────────────── maw-public ────────────────────┐
│ reverse proxy / frontend                           │
│   cc.mawgroup.id      → cc-frontend                │
│   tajama.mawgroup.id  → tajama-frontend            │
│   natara.mawgroup.id  → natara-frontend            │
└────────────────────────┬───────────────────────────┘
                         │ proxy /api/*
┌────────────────────────▼──── maw-internal ─────────────────────────┐
│ cc-api        tajama-api       natara-api       auth-api           │
│ database      database         database         queue/worker       │
│                                                                    │
│ cc-api      ──pull / command──► http://tajama-api:8080/v1          │
│ tajama-api  ──webhook────────► http://command-center-api:8080/hooks/bu/TAJAMA
└────────────────────────────────────────────────────────────────────┘
```

Aturan topologi:

1. **Hanya frontend dan reverse proxy publik** yang mem-publish port. API dan database memakai
   `expose`, bukan `ports`.
2. **Frontend terhubung ke dua network**: `maw-public` untuk user dan `maw-internal` untuk
   mem-proxy ke API-nya sendiri.
3. **Frontend hanya mem-proxy path yang diizinkan** ke API-nya sendiri. Jangan menerima target
   host/path dari user (cegah SSRF).
4. **Isolasi network bukan autentikasi.** API tetap memakai token service-to-service karena
   frontend yang dual-homed dapat menjangkau network internal.
5. **Egress internet** (email, API eksternal) lewat network/proxy egress terpisah; jangan membuka
   `maw-internal` ke publik.
6. **TLS** berhenti di reverse proxy publik. HTTP diizinkan di `maw-internal`; mTLS opsional jika
   ada kebutuhan kepatuhan.
7. **Trade-off**: satu network lebih sederhana, tetapi blast radius lebih besar. Mitigasi dengan
   scope token per unit, read-only default, dan rate limit di frontend/proxy.

Contoh ringkas Docker Compose:

```yaml
services:
  cc-frontend:
    networks: [maw-public, maw-internal]
    ports: ["443:443"]
  cc-api:
    networks: [maw-internal]
    expose: ["8080"]
  tajama-frontend:
    networks: [maw-public, maw-internal]
  tajama-api:
    networks: [maw-internal]
    expose: ["8080"]

networks:
  maw-public: {}
  maw-internal:
    internal: true
```

Command Center menyimpan `base_url` internal setiap unit di registry:

```text
http://tajama-api:8080/v1
http://natara-api:8080/v1
```

Penambahan unit = tambah service + entry registry, tanpa perubahan kode.

**Command Center tetap memiliki database sendiri.** Yang dipindahkan adalah data operasional BU,
bukan seluruh sistem. Database Command Center menyimpan identitas, position, KPI, work item,
notifikasi, state lintas unit, registry, audit, dan cache data BU. Dengan kata lain: aplikasi BU
bisa dipisahkan, tetapi **kontrak, identitas, dan tata kelola grup tidak boleh ikut terpisah**.

---

## 3. Pembagian kepemilikan data

Prinsip: **satu record, satu penulis** (*single writer*). Command Center tidak mengubah data
operasional hasil kerja BU; ia hanya mengirim command untuk object lintas unit. BU tetap penulis
tunggal salinan eksekusinya, dan BU tidak menjadi sumber kebenaran data grup.

| Domain | System of record | Peran Command Center |
|---|---|---|
| Unit, registry, konfigurasi integrasi | Command Center | Sumber kebenaran |
| Identitas user, role, position, KPI template | Command Center | Sumber kebenaran; BU menerima lewat token/referensi |
| KPI bulanan, work item, notifikasi | Command Center | Sumber kebenaran |
| Request lintas unit & sinyal opportunity lintas unit | Command Center | Sumber kebenaran alur; BU mengeksekusi |
| Opportunity pipeline milik unit | BU | Pull, agregasi |
| Project & progress | BU | Pull, cache, agregasi |
| Finance entry, obligation, payment request | BU | Pull, agregasi, alert |
| Intercompany transaction | BU (masing-masing sisi) | Rekonsiliasi pasangan `pair_id` |
| Worker, material request, design signal | BU | Pull, agregasi |
| Audit akses API | Command Center + BU | Log terpusat dan log lokal |

### Mengapa request/opportunity lintas unit dimiliki Command Center

Object lintas unit melibatkan dua pihak atau lebih. Jika masing-masing BU menyimpan versi sendiri,
status akan bercabang. Karena itu:

- Command Center menyimpan **state kanonik**.
- BU tujuan menerima **command** dan menyimpan salinan eksekusi.
- BU melaporkan perubahan status kembali lewat webhook.
- Command Center menjadi satu-satunya tempat yang boleh mengubah status akhir.

Opportunity yang dibuat dan dikelola satu unit tetap milik BU; yang dipusatkan hanya sinyal
lintas unit sebelum diterima pemiliknya.

Alternatifnya adalah Command Center read-only dan semua aksi dilakukan di aplikasi BU. Itu lebih
sederhana untuk integrasi, tetapi membuat Board dan My Workspace tidak bisa menjadi satu pintu.
Keputusan ini perlu dikonfirmasi (lihat §13).

**Batas approval:** Command Center **tidak** menyetujui pembayaran. Approval tetap dilakukan
Finance BU di aplikasi BU; Command Center hanya membaca status dan menampilkan audit trail.

---

## 4. Tingkat kematangan API

Standar ini bertingkat agar BU bisa dibangun bertahap.

| Level | Nama | Isi | Wajib? |
|---|---|---|---|
| **L1** | Read API | Endpoint baca, pagination, filter, change feed, error standar | **Ya** |
| **L2** | Event API | Webhook perubahan data ke Command Center | Disarankan |
| **L3** | Command API | Endpoint untuk membuat/mengubah object lintas unit | Hanya jika Command Center menjadi inisiator (lihat §13) |

BU tidak boleh go-live sebelum lulus L1. L2 dan L3 dapat menyusul dengan tanggal yang disepakati.
Jika Command Center hanya menjadi tempat pelaporan/pusat data, L3 tidak diperlukan.

---

## 5. Standar umum

### 5.1 Transport dan format

| Aspek | Ketentuan |
|---|---|
| Protokol | HTTPS untuk publik; HTTP diizinkan di `maw-internal`, TLS/mTLS opsional |
| Format | JSON UTF-8, `Content-Type: application/json` |
| Penamaan field | `snake_case` |
| Path | Plural, kebab-case: `/finance-entries`, `/payment-requests` |
| Versi | Di URL: `/v1`, `/v2` |
| Ukuran respons | Maksimum 1 MB per halaman |
| Kompresi | `gzip` bila `Accept-Encoding: gzip` |

Base URL API BU di jaringan internal: `http://{unit}-api:8080/v1` (contoh). Tidak ada URL API
publik; frontend mem-proxy `/api/*` ke base URL ini.

### 5.2 Autentikasi dan otorisasi

**Rekomendasi: OAuth 2.0 Client Credentials.**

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
| `bu.webhook` | Registrasi/uji webhook (opsional) |

- Access token JWT berlaku **15 menit**; Command Center melakukan cache dan refresh.
- BU memvalidasi `iss`, `aud`, `exp`, `scope`, dan `unit_code` di token.
- Token hanya boleh mengakses unit yang tertera di klaim. Satu kredensial = satu unit.
- Untuk BU dengan stack sangat sederhana, **API key + HMAC** boleh dipakai sebagai fallback:
  `X-API-Key` + `X-Signature: sha256=<hmac(timestamp + "." + body)>` + `X-Timestamp`
  (toleransi ±5 menit, tolak replay). Ini bukan default.
- Secret disimpan di secret manager, bukan di kode atau repository.
- Opsional untuk unit berisiko tinggi: **mTLS** dan **IP allowlist** di reverse proxy internal.
- Secret dirotasi maksimum setiap **90 hari**, dengan masa overlap dua kunci 7 hari.

**Isolasi network bukan autentikasi.** Frontend bersifat dual-homed dan dapat menjangkau API,
jadi setiap API tetap memvalidasi token/scope. Default akses Command Center adalah read-only
(`bu.read`); `bu.write` hanya diberikan ke unit yang memang menerima command.

**Identitas user:** Command Center (atau group IdP) menerbitkan token user dengan klaim:

```json
{
  "sub": "b1f0...",
  "unit_code": "TAJAMA",
  "role": "admin",
  "position_code": "TJ_BD",
  "email": "user@mawgroup.id"
}
```

BU wajib memakai `sub` sebagai `user_id` global. BU **tidak** membuat user ID sendiri.

### 5.3 Header wajib

| Header | Arah | Keterangan |
|---|---|---|
| `Authorization: Bearer <token>` | Request | Wajib |
| `X-Request-Id` | Request | UUID dari Command Center; wajib untuk POST/PATCH, disarankan untuk GET; BU mengembalikan nilai yang sama |
| `Accept: application/json` | Request | Wajib |
| `Idempotency-Key` | Request (POST) | UUID; wajib untuk L3 |
| `If-Match` | Request (PATCH) | Nilai `version`/ETag untuk optimistic locking |
| `X-RateLimit-Limit` | Response | Batas request per menit |
| `X-RateLimit-Remaining` | Response | Sisa kuota |
| `X-RateLimit-Reset` | Response | Waktu reset (epoch detik) |
| `Retry-After` | Response 429/503 | Detik sampai boleh retry |

Jika request GET tidak membawa `X-Request-Id`, BU membuat ID sendiri dan mengembalikannya di
header `X-Request-Id` serta `meta.request_id`.

### 5.4 Envelope respons

Semua respons sukses data memakai envelope yang konsisten, kecuali `/health`.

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

**Daftar:**

```json
{
  "data": [],
  "meta": {
    "request_id": "3f1c2d3e-4a5b-4c6d-8e7f-901234567890",
    "unit_code": "TAJAMA",
    "api_version": "1.0",
    "generated_at": "2026-11-23T01:30:00.000Z",
    "has_more": true,
    "next_cursor": "eyJ1cGRhdGVkX2F0IjoiMjAyNi0xMS0yM1QwMTozMDowMFoiLCJpZCI6Ii4uLiJ9"
  }
}
```

`total` tidak wajib. Jika disediakan, nilainya boleh perkiraan.

### 5.5 Pagination

- `limit`: default **50**, maksimum **200**.
- `cursor`: string opaque (base64). Jangan diasumsikan bisa dibaca klien.
- Urutan untuk sinkronisasi: `updated_at ASC, id ASC` (stabil).
- Urutan untuk daftar UI: `created_at DESC`; jika ada `updated_since`, kembali ke `updated_at ASC`.
- Cursor tidak valid → `400 INVALID_CURSOR`.
- Jangan memakai offset untuk dataset besar.

### 5.6 Sinkronisasi inkremental

Dua mekanisme, keduanya wajib di L1:

1. **Per resource** — `GET /v1/projects?updated_since=2026-11-01T00:00:00Z`
2. **Change feed** — `GET /v1/changes?since=2026-11-01T00:00:00Z&cursor=...`

Aturan:

- `since` dan `updated_since` memakai **waktu server BU**, bukan waktu Command Center.
- Command Center menyimpan cursor per `(unit_code, stream)`.
- Lakukan **overlap 5 menit** saat meminta perubahan untuk mengakomodasi clock skew.
- Deduplikasi berdasarkan `event_id` (change feed) atau `(id, updated_at)` (per resource).
- Sediakan **full backfill** minimal sekali seminggu, atau saat diminta.
- Record yang dihapus tetap muncul sebagai tombstone (`deleted_at` diisi), minimal **90 hari**.
- Jika cursor lebih tua dari retensi, BU mengembalikan `410 CURSOR_EXPIRED`; Command Center wajib
  melakukan full backfill.
- Polling yang gagal di-retry dengan exponential backoff + jitter (maksimum 5 kali), menghormati
  `Retry-After`. Command Center memakai circuit breaker per unit.

### 5.7 Error

Gunakan **RFC 9457 Problem Details** dengan `Content-Type: application/problem+json`.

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
| 401 | `UNAUTHENTICATED` | Token tidak ada/kadaluarsa |
| 403 | `FORBIDDEN` | Scope/unit tidak sesuai |
| 404 | `NOT_FOUND` | Resource tidak ada |
| 409 | `CONFLICT`, `VERSION_CONFLICT`, `IDEMPOTENCY_KEY_REUSED` | Konflik konkurensi/idempotensi |
| 410 | `CURSOR_EXPIRED` | Cursor lebih tua dari retensi; lakukan full backfill |
| 422 | `VALIDATION_ERROR` | Payload tidak valid |
| 429 | `RATE_LIMITED` | Kuota habis |
| 500 | `INTERNAL` | Kesalahan BU |
| 503 | `UNAVAILABLE` | Maintenance/dependency down |

Jangan mengembalikan stack trace, SQL, atau PII di error.

### 5.8 Idempotency dan konkurensi

- Setiap `POST` wajib menyertakan `Idempotency-Key` (UUID).
- BU menyimpan key + respons selama **24 jam**.
- Replay dengan key dan payload sama → respons awal + header `Idempotent-Replay: true`.
- Key sama dengan payload berbeda → `409 IDEMPOTENCY_KEY_REUSED`.
- Setiap record memiliki `version` (integer, mulai 1). Naik setiap update.
- `PATCH` wajib menyertakan `If-Match: "<version>"`; mismatch → `409 VERSION_CONFLICT`.
- `GET` mengembalikan `ETag: "<version>"`.

### 5.9 Waktu, uang, dan ID

| Tipe | Ketentuan |
|---|---|
| Timestamp | ISO 8601 UTC dengan milidetik, akhiran `Z` — `2026-11-23T01:30:00.000Z` |
| Tanggal bisnis | `YYYY-MM-DD`, diinterpretasikan pada zona `Asia/Jakarta` |
| Uang | Integer dalam satuan terkecil mata uang; untuk IDR = rupiah penuh (tanpa desimal) |
| Mata uang | ISO 4217; saat ini `IDR` |
| Persentase | Number `0..100`, maksimum 2 desimal |
| ID record | UUID v4, immutable |
| Kunci bisnis | `project_code` unik per grup, contoh `MAW-PRJ-2026-001` |
| Identitas global | `(unit_code, resource, id)`; `external_ref` opsional untuk sistem lama |

Jangan memakai float untuk uang. Jangan memakai waktu lokal tanpa offset.

### 5.10 Versi dan deprecation

- Major version di URL (`/v1`). Perubahan aditif (field baru opsional, enum baru) diizinkan dalam
  versi yang sama; klien wajib mengabaikan field yang tidak dikenal.
- Perubahan breaking → `/v2`.
- Versi lama didukung minimal **6 bulan** setelah `/v2` tersedia.
- Header `Deprecation` dan `Sunset` wajib dikirim pada endpoint yang akan dihentikan.
- Setiap BU menyediakan `GET /v1/meta` berisi `api_version`, `changelog_url`, dan `capabilities`.

---

## 6. Katalog endpoint (Level 1)

Semua endpoint di bawah ini wajib ada di setiap BU. `{id}` adalah UUID record. Unit yang tidak
memiliki domain terkait tetap menyediakan endpoint dan mengembalikan data kosong, kecuali
`/kpi-actuals` yang bersifat opsional.

| Method | Path | Kegunaan | Filter penting |
|---|---|---|---|
| `GET` | `/health` | Liveness/readiness, tanpa auth | — |
| `GET` | `/meta` | Profil unit, versi API, kapabilitas | — |
| `GET` | `/changes` | Change feed untuk sinkronisasi | `since` (wajib), `cursor`, `limit` |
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

- Setiap daftar resource mendukung `limit`, `cursor`, dan `updated_since`; `/changes` memakai
  `since` sebagai gantinya.
- `direction` pada request/intercompany: `IN` (unit sebagai penerima/pembeli) atau `OUT`
  (unit sebagai pengirim/penjual). Ini menghindari kebingungan pihak mana yang dimaksud.
- Endpoint yang tidak relevan untuk suatu unit tetap harus ada dan mengembalikan
  `{"data":[],"meta":{...}}`, kecuali disepakati lain di `/meta.capabilities`.
- `GET /health` tidak memerlukan autentikasi dan tidak boleh membocorkan detail internal.

### Contoh: change feed

```http
GET /v1/changes?since=2026-11-23T00:00:00Z&limit=200
Authorization: Bearer <token>
X-Request-Id: 3f1c2d3e-4a5b-4c6d-8e7f-901234567890
```

```json
{
  "data": [
    {
      "event_id": "8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d",
      "entity": "project",
      "entity_id": "0f1c2d3e-4a5b-4c6d-8e7f-901234567890",
      "operation": "upsert",
      "occurred_at": "2026-11-23T01:29:58.412Z",
      "record": {
        "id": "0f1c2d3e-4a5b-4c6d-8e7f-901234567890",
        "unit_code": "TAJAMA",
        "project_code": "MAW-PRJ-2026-001",
        "name": "Workshop Fit-Out",
        "status": "ACTIVE",
        "version": 4,
        "updated_at": "2026-11-23T01:29:58.412Z"
      }
    }
  ],
  "meta": {
    "request_id": "3f1c2d3e-4a5b-4c6d-8e7f-901234567890",
    "unit_code": "TAJAMA",
    "api_version": "1.0",
    "generated_at": "2026-11-23T01:30:00.000Z",
    "has_more": false,
    "next_cursor": null
  }
}
```

`entity` yang diizinkan: `project`, `project_progress`, `opportunity`, `request`,
`finance_entry`, `obligation`, `intercompany_transaction`, `payment_request`, `worker`,
`material_request`, `design_signal`, `kpi_actual`.

---

## 7. Field wajib per resource

Skema lengkap ada di [OpenAPI](./openapi-business-unit.v1.yaml). Ringkasan field wajib:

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

- `unit_code` harus sama dengan unit pemilik API. BU tidak boleh menyajikan data unit lain.
- `owner_unit` pada `project` normalnya sama dengan `unit_code`. Jika berbeda, project tersebut
  harus merupakan project lintas unit yang disepakati.
- `outstanding_value` dihitung BU: `max(0, original_value - paid_value)`.
- `project_code` harus unik dan tidak berubah setelah dibuat.
- Field PII (`name`, `email`, `phone`) harus ditandai di OpenAPI dan tidak boleh masuk query
  string atau log.

---

## 8. Level 2 — Webhook

Webhook membuat dashboard mendekati realtime tanpa polling agresif.

### 8.1 Kontrak

**Endpoint Command Center (disediakan oleh Command Center, dipanggil oleh BU):**

```http
POST http://command-center-api:8080/hooks/bu/{unit_code}
Content-Type: application/json
X-MAW-Event: record.upserted
X-MAW-Event-Id: 8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d
X-MAW-Delivery: 3f1c2d3e-4a5b-4c6d-8e7f-901234567890
X-MAW-Timestamp: 1763861400
X-MAW-Signature: t=1763861400,v1=5f2c...
```

Body:

```json
{
  "event_id": "8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d",
  "event": "record.upserted",
  "unit_code": "TAJAMA",
  "occurred_at": "2026-11-23T01:29:58.412Z",
  "entity": "project",
  "entity_id": "0f1c2d3e-4a5b-4c6d-8e7f-901234567890",
  "version": 4,
  "record": { "...": "..." }
}
```

`event` hanya dua: `record.upserted` dan `record.deleted`. Jenis entity ada di field `entity`.

### 8.2 Aturan pengiriman

| Aspek | Ketentuan |
|---|---|
| Signature | `HMAC-SHA256(secret, timestamp + "." + raw_body)`, hex |
| Replay window | ±5 menit dari `X-MAW-Timestamp` |
| Respons sukses | HTTP `202` dalam ≤5 detik; body diabaikan |
| Retry | 1m, 5m, 15m, 1h, 6h, 24h; berhenti pada 2xx |
| Setelah 24 jam | Masuk dead-letter; BU wajib memberi tahu Command Center |
| Semantik | At-least-once; Command Center deduplikasi dengan `event_id` selama 7 hari |
| Urutan | Tidak dijamin; Command Center mengabaikan `version` yang lebih lama |
| Rotasi secret | Dual secret dengan overlap 7 hari |

### 8.3 Fallback

Jika webhook gagal atau belum tersedia (L2 belum selesai), Command Center tetap melakukan
polling `/changes` setiap **5 menit**. Webhook tidak menggantikan change feed; keduanya harus
konsisten.

---

## 9. Level 3 — Command endpoint

Diperlukan hanya jika Command Center menjadi inisiator aksi lintas unit (model B/C di §13).
Jika Command Center hanya pelaporan/pusat data, L3 tidak diperlukan dan aksi lintas unit
dilakukan langsung antar-frontend/API BU.

| Method | Path | Kegunaan |
|---|---|---|
| `POST` | `/requests` | Mengirim request lintas unit ke BU tujuan |
| `PATCH` | `/requests/{id}` | Memperbarui status eksekusi request |
| `POST` | `/opportunities` | Mengirim sinyal opportunity ke BU pemilik |

Aturan:

- Wajib `Idempotency-Key` dan scope `bu.write`.
- `POST` mengembalikan `201` dengan object hasil; replay mengembalikan hasil yang sama.
- `PATCH` wajib `If-Match`; status hanya boleh bergerak maju sesuai state machine.
- BU tidak boleh mengubah `from_unit`, `source_unit`, atau `owner_unit`.
- Command Center tetap pemilik state kanonik; BU menyimpan salinan eksekusi dan melaporkan
  perubahan lewat webhook.

State machine request:

| Dari | Ke | Oleh |
|---|---|---|
| `NEW` | `ACKNOWLEDGED` | BU tujuan |
| `ACKNOWLEDGED` | `IN_PROGRESS` | BU tujuan |
| `IN_PROGRESS` | `BLOCKED` | BU tujuan |
| `BLOCKED` | `IN_PROGRESS` | BU tujuan |
| `IN_PROGRESS` | `DONE` | BU tujuan |
| `NEW`, `ACKNOWLEDGED`, `IN_PROGRESS` | `CANCELLED` | Peminta |
| `NEW`, `ACKNOWLEDGED` | `REJECTED` | BU tujuan |

`DONE`, `CANCELLED`, dan `REJECTED` bersifat terminal. Transisi di luar tabel ini → `409 CONFLICT`.

### Contoh: kirim request ke ATI

```http
POST /v1/requests
Authorization: Bearer <token>
Idempotency-Key: 5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4
X-Request-Id: 3f1c2d3e-4a5b-4c6d-8e7f-901234567890

{
  "from_unit": "NATARA",
  "request_type": "MANPOWER",
  "title": "Tukang besi untuk struktur lantai 2",
  "description": "6 orang, 10 hari kerja, mulai 1 Desember",
  "priority": "HIGH",
  "due_date": "2026-12-01"
}
```

```json
{
  "data": {
    "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
    "unit_code": "ATI",
    "from_unit": "NATARA",
    "to_unit": "ATI",
    "request_type": "MANPOWER",
    "title": "Tukang besi untuk struktur lantai 2",
    "priority": "HIGH",
    "status": "NEW",
    "version": 1,
    "created_at": "2026-11-23T01:35:00.000Z",
    "updated_at": "2026-11-23T01:35:00.000Z"
  },
  "meta": { "...": "..." }
}
```

---

## 10. Non-functional requirement

| Aspek | Target |
|---|---|
| Availability | 99,5% per bulan |
| Latency baca | p95 < 500 ms, p99 < 1 s |
| Freshness data | ≤5 menit dengan webhook; ≤15 menit dengan polling |
| Full backfill | 30 hari data < 10 menit per resource |
| Rate limit | 120 request/menit per client; burst 240 |
| Halaman maksimum | 200 record |
| Payload maksimum | 1 MB |
| Retensi tombstone | 90 hari |
| Retensi log API | 90 hari |
| Token TTL | 15 menit |
| Rotasi secret | 90 hari |
| Deployment | Semua API dan database di `maw-internal`; hanya frontend/reverse proxy publik |
| Egress | Lewat network/proxy egress terpisah; `maw-internal` tidak terbuka ke internet |
| Maintenance window | Diumumkan 48 jam sebelumnya |

**Perilaku klien integrasi:**

- Timeout request 10 detik; retry maksimum 5 kali dengan exponential backoff + jitter.
- Menghormati `Retry-After` pada `429` dan `503`.
- Circuit breaker per unit: setelah 5 kegagalan beruntun, hentikan sementara dan tampilkan data
  terakhir dengan label `stale since`.
- Satu unit gagal tidak boleh menggagalkan sinkronisasi unit lain.

**Observability yang wajib disediakan BU:**

- `X-Request-Id` dikembalikan di semua respons dan dicatat di log.
- Metrik: request count, error rate, latency p50/p95/p99, rate-limit hits, last successful sync.
- Log akses: `client_id`, `request_id`, endpoint, status, latency, jumlah record; tanpa PII/body.
- Health check yang membedakan *liveness* dan *readiness* (database, dependency).
- Dashboard/status page per unit atau satu status page grup.

---

## 11. Onboarding dan conformance

### 11.1 Alur onboarding unit baru

1. **Registrasi** — BU mendaftarkan `unit_code`, `base_url` internal
   (mis. `http://tajama-api:8080/v1`), kontak teknis, dan URL OpenAPI.
2. **Kredensial** — Command Center menerbitkan `client_id` dan `client_secret` khusus unit.
3. **Implementasi L1** — endpoint, envelope, pagination, error, change feed.
4. **Conformance test** — BU lulus test suite dari Command Center.
5. **Sandbox** — BU menyediakan data seed dan reset endpoint (hanya sandbox).
6. **Backfill** — Command Center menarik seluruh data historis yang disepakati.
7. **Rekonsiliasi awal** — jumlah record, total nilai, dan sampel acak harus cocok.
8. **Aktivasi** — unit diaktifkan di registry dan dashboard.
9. **L2/L3** — webhook dan command endpoint menyusul sesuai jadwal.

### 11.2 Checklist conformance

- [ ] `GET /health` dan `GET /meta` tersedia
- [ ] Autentikasi menolak token tanpa scope/unit yang benar
- [ ] `X-Request-Id` dikembalikan
- [ ] Envelope `data`/`meta` konsisten
- [ ] Pagination cursor stabil dan tidak duplikat
- [ ] `updated_since` mengembalikan perubahan yang benar
- [ ] Delete muncul sebagai tombstone
- [ ] Error memakai format RFC 9457 dan kode yang disepakati
- [ ] `Idempotency-Key` berfungsi (L3)
- [ ] `If-Match` menolak versi lama (L3)
- [ ] Rate limit mengembalikan header dan `429`
- [ ] Webhook signature valid dan retry berjalan (L2)
- [ ] Tidak ada PII di query string/log
- [ ] OpenAPI lolos lint dan sesuai implementasi

Command Center menyediakan **mock server** dan **Postman/Bruno collection** agar tim BU dapat
berkembang tanpa menunggu integrasi penuh.

---

## 12. Rekonsiliasi dan kualitas data

Karena tidak ada transaksi lintas database, rekonsiliasi adalah kontrol utama.

| Kontrol | Frekuensi | Aksi jika gagal |
|---|---|---|
| Selisih jumlah record per resource | Harian | Alert ke tim integrasi; proses ulang halaman yang gagal |
| Selisih total `amount`/`value` per periode | Harian | Bekukan KPI periode; investigasi |
| `max(updated_at)` per resource | Setiap sync | Deteksi data tertinggal |
| Pasangan intercompany (`pair_id`) | Harian | Alert bila nilai/status tidak cocok |
| Duplikat `project_code` | Harian | Karantina record; minta BU perbaiki |
| Enum/field wajib tidak valid | Setiap ingest | Tolak record, masukkan error queue |
| Snapshot tutup bulan | Bulanan | Hash + total dibekukan; dibandingkan dengan BU |

Aturan data:

- `updated_at` wajib berubah setiap mutasi dan tidak boleh mundur.
- Tidak ada hard delete; gunakan `deleted_at`.
- Backfill harus idempotent.
- Record yang gagal validasi tidak boleh masuk tabel normalized; simpan di `integration_errors`
  beserta `raw_payload`, `error_code`, dan `request_id`.
- `raw_payload` disimpan maksimum **90 hari** untuk replay/audit, lalu dihapus; data yang sudah
  dinormalisasi tetap disimpan.

---

## 13. Keputusan dan pertanyaan terbuka

### 13.1 Keputusan topologi (sudah diambil)

Semua API Command Center dan BU berada dalam **satu Docker network terisolasi** (`maw-internal`).
Setiap aplikasi memiliki frontend sendiri yang publik; frontend mem-proxy request ke API-nya.
Tidak ada API gateway publik.

Implikasi:

- `base_url` BU adalah DNS internal, mis. `http://tajama-api:8080/v1`.
- Autentikasi service-to-service tetap wajib.
- Egress internet lewat network/proxy terpisah.
- Trade-off: sederhana, tetapi blast radius satu network; mitigasi dengan token per unit,
  read-only default, dan rate limit di frontend/proxy.

### 13.2 Dua pertanyaan yang menentukan bentuk integrasi

**P1 — Apakah Command Center hanya tempat pelaporan/pusat data?**

Envision menunjukkan Command Center **bukan hanya laporan**: My Workspace, KPI, task, approval
akses, opportunity, request, project, finance, obligation, payment, dan worker semuanya memiliki
aksi tulis. Tetapi semua itu berada dalam satu aplikasi dan satu database.

Setelah dipisah, pertanyaannya menjadi: **aksi tulis mana yang tetap di Command Center?**

- Jika Command Center hanya pelaporan/pusat data: Command Center read-only untuk data operasional.
- Jika Command Center adalah front door: Command Center perlu aksi tulis terbatas atau penuh.

**P2 — Apakah ada aliran POST dari Command Center ke BU?**

Dalam envision saat ini **tidak ada** POST antarsistem, karena hanya ada satu database. POST baru
muncul setelah aplikasi dipisah.

Ada tiga kemungkinan:

1. **Tidak ada POST** — semua aksi operasional di frontend BU; Command Center hanya pull + webhook.
2. **POST terbatas** — Command Center mengirim request/opportunity lintas unit ke BU tujuan.
3. **POST luas** — Command Center menjadi UI utama dan menulis hampir semua object ke BU.

### 13.3 Pilihan model

| Model | Command Center | POST dari Command Center | L3 | Cocok jika |
|---|---|---|---|---|
| **A. Reporting / central data** | Read-only data operasional + tulis data grup (user, position, KPI, task) | Tidak | Tidak | Klien ingin Command Center sederhana; semua operasional di frontend BU |
| **B. Group hub (rekomendasi)** | Read-only data operasional + tulis data grup + workflow lintas unit | Terbatas: request & opportunity | Ya | Klien ingin satu audit trail dan satu pintu untuk aksi lintas unit |
| **C. Single front door** | UI utama untuk hampir semua aksi | Luas | Ya | Klien ingin semua karyawan bekerja dari satu aplikasi |

Catatan untuk model A: request/opportunity lintas unit tetap bisa dilakukan, tetapi **BU sumber
POST langsung ke API BU tujuan**; Command Center hanya mengamati. Ini menghindari Command Center
menjadi workflow engine, dengan konsekuensi audit lintas unit tersebar.

**Rekomendasi: B.** Alasannya:

- Board dan My Workspace tetap mendapat satu pintu.
- BU tetap system of record untuk data operasional.
- POST hanya untuk object lintas unit, sehingga surface area kecil.
- Audit lintas unit tetap terpusat.

Jika klien memilih **A**, standar ini tetap berlaku; cukup nonaktifkan L3 dan gunakan pull +
webhook. Jika memilih **C**, L3 perlu diperluas untuk project, finance, obligation, payment, dan
worker.

### 13.4 Keputusan lain yang masih terbuka

| # | Keputusan | Rekomendasi |
|---|---|---|
| 1 | Autentikasi: OAuth2 client credentials atau API key + HMAC? | OAuth2; API key hanya fallback |
| 2 | Target freshness dashboard? | 5 menit (webhook), fallback 15 menit (polling) |
| 3 | Region hosting dan data residency? | Indonesia, jika ada kewajiban regulasi |
| 4 | Retensi dan klasifikasi PII? | Minimal 90 hari log; PII diminimalkan |
| 5 | Berapa lama versi lama didukung? | 6 bulan setelah versi baru |
| 6 | Siapa membangun aplikasi BU dan siapa menjamin conformance? | Tim BU membangun; Command Center menyediakan test suite |
| 7 | Apakah ada unit yang butuh on-prem/offline? | Perlu dipetakan sejak awal |

---

## 14. Migrasi dari envision satu database

Envision klien memakai satu Supabase dengan RLS. Pemisahan dilakukan bertahap, bukan big-bang.

| Fase | Isi | Hasil |
|---|---|---|
| 0 | Pertahankan Supabase tunggal sebagai baseline | Sistem saat ini tetap berjalan |
| 1 | Bangun adapter API per unit di atas view/RPC Supabase (read-only) | Kontrak diuji tanpa memindahkan data |
| 2 | Pindahkan tabel operasional milik unit ke aplikasi BU; Command Center menyimpan cache | BU menjadi system of record |
| 3 | Aktifkan webhook dan, jika dipilih, command endpoint; hentikan query lintas unit langsung | Integrasi resmi |
| 4 | Rekonsiliasi penuh, lalu hapus tabel operasional dari Command Center | Pemisahan selesai |

Aturan migrasi:

- Jangan dual-write. Gunakan satu penulis, lalu shadow-read untuk verifikasi.
- Setiap fase punya kriteria keluar terukur: rekonsiliasi, error rate, dan freshness.
- Data historis dimigrasikan dengan `external_ref` agar ID lama dapat dilacak.
- Setelah cutover, Command Center tidak boleh lagi membaca tabel BU secara langsung.
- Tabel `position_catalog`, `position_kpis`, `user_positions`, `kpi_monthly`, dan `work_items`
  tetap di Command Center; tabel operasional per unit pindah ke aplikasi BU.

---

## 15. Contoh alur end-to-end

Contoh di bawah memakai **model B (group hub)**. Untuk model A, ganti langkah `POST` dari Command
Center dengan aksi di frontend BU; Command Center hanya menerima webhook/change feed.

### 15.1 Sinyal opportunity Natara → TAJAMA

1. Natara membuat sinyal opportunity untuk TAJAMA.
2. Command Center memanggil `POST /v1/opportunities` di API TAJAMA (L3), dengan idempotency key.
3. TAJAMA menyimpan salinan eksekusi dan mengembalikan `201`.
4. Ketika status berubah, TAJAMA mengirim webhook `record.upserted` (L2).
5. Command Center memperbarui state kanonik dan menampilkan sinyal di Revenue Radar TAJAMA.
6. Jika TAJAMA memenangkan peluang, project baru dibuat di aplikasi TAJAMA dan ditarik lewat
   change feed.

### 15.2 Refresh dashboard Board

1. Scheduler memanggil `GET /v1/changes?since=<cursor>` pada ketujuh unit secara paralel.
2. Command Center memvalidasi dan melakukan upsert ke cache/normalized store.
3. KPI dihitung ulang dari data yang sudah dinormalisasi.
4. Dashboard membaca cache; tidak memanggil API BU secara langsung saat halaman dibuka.
5. Jika salah satu unit gagal, dashboard menampilkan data terakhir + label “stale since …”.

### 15.3 Request lintas unit Natara → ATI

1. Pengguna membuat request di Command Center.
2. Command Center menyimpan state `NEW` dan memanggil `POST /v1/requests` di API ATI.
3. ATI menyimpan salinan, mengembalikan `201`, lalu memproses.
4. ATI mengirim webhook setiap perubahan status (`ACKNOWLEDGED`, `IN_PROGRESS`, `DONE`).
5. Command Center memperbarui state dan memberi notifikasi ke peminta.
6. Jika webhook gagal, polling `/changes` tetap menangkap perubahan.

### 15.4 Intercompany Natara ↔ TAJAMA

1. Natara mencatat pembelian specialist dari TAJAMA.
2. Kedua aplikasi menyimpan record dengan `pair_id` yang sama dan `direction` berbeda.
3. Command Center menarik keduanya dan mencocokkan `pair_id`, nilai, dan status.
4. Selisih > 0 memicu alert rekonsiliasi; tidak ada auto-koreksi.

---

## 16. File terkait

- Kontrak OpenAPI 3.1: [`openapi-business-unit.v1.yaml`](./openapi-business-unit.v1.yaml)
- Envision klien: [`../client-vision-maw-group-os.md`](../client-vision-maw-group-os.md)
- Paket envision: [`../clients_files/app/`](../clients_files/app/)
