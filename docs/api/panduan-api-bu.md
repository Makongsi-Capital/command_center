# Panduan Membuat API Business Unit untuk Command Center

Panduan praktis untuk tim Business Unit (BU) yang akan menyediakan API agar datanya dapat
dikonsumsi **cc-api**/`cc-worker` (Command Center).

> **Dokumen normatif:** [new.md](./new.md). Jika ada perbedaan, `new.md` yang berlaku. Panduan ini
> merangkum langkah implementasi, contoh kontrak, dan urutan onboarding.

---

## 0. Ringkasan cepat

API BU harus memenuhi lima hal berikut sebelum bisa diaktifkan:

1. **Endpoint L1** di bawah `/v1` (`/health`, `/meta`, `/changes`, dan resource domain).
2. **OAuth2 client credentials** dengan scope `bu.read` (dan `bu.write` untuk L3).
3. **Envelope `{ data, meta }`** untuk sukses dan **RFC 9457** untuk error.
4. **Pagination cursor + change feed** (`updated_since`, tombstone, retensi 90 hari).
5. **OpenAPI 3.1** yang sesuai implementasi dan lulus checklist conformance.

Webhook (L2) dan command endpoint (L3) ditambahkan sesuai kebutuhan, tetapi change feed tetap
wajib karena webhook tidak menggantikan polling.

---

## 1. Tentukan level kontrak

| Level | Isi | Kapan wajib |
|---|---|---|
| **L1** | Read API, pagination, filter, change feed, error standar | Sebelum go-live |
| **L2** | Webhook perubahan data ke Command Center | Disarankan; wajib bila freshness ≤5 menit diminta |
| **L3** | Command endpoint (`/requests`, `/opportunities`) | Hanya bila Command Center menjadi inisiator |

Mulai dari L1. Jangan menunda L1 karena menunggu webhook.

---

## 2. Arsitektur minimum

```text
cc-worker ── OAuth2 token ──> BU API (maw-internal) ──> PostgreSQL milik BU
    │                              │
    └── polling /v1/changes        └── webhook (L2) ──> cc-api /hooks/bu/{unit_code}
```

Aturan yang tidak boleh dilanggar:

- BU memiliki **database PostgreSQL sendiri**; Command Center tidak pernah membuka koneksi DB BU.
- API BU berjalan di network `maw-internal`; **jangan** publish port API/DB ke publik.
- Satu kredensial OAuth2 = satu unit; token hanya boleh mengakses data unit tersebut.
- BU adalah **system of record** domainnya. Command Center hanya menyimpan cache.
- Tidak ada dual-write dan tidak ada akses lintas database unit (`dblink`, FDW, dsb.).
- Tidak ada Cloudflare Worker/D1/R2/KV.

---

## 3. Langkah 1 — Sediakan endpoint L1

Base URL internal: `http://<unit>-api:8080/v1`.

Endpoint wajib:

| Method | Path | Keterangan |
|---|---|---|
| `GET` | `/health` | Liveness/readiness, **tanpa auth**, tanpa detail internal |
| `GET` | `/meta` | `api_version`, `changelog_url`, `capabilities`, profil unit |
| `GET` | `/changes` | Change feed; `since` wajib, `cursor` dan `limit` opsional |
| `GET` | `/projects` | Filter `status`, `origin`, `updated_since`, `updated_before` |
| `GET` | `/projects/{id}` | Detail project |
| `GET` | `/project-progress` | Filter `project_id`, `updated_since`, periode |
| `GET` | `/opportunities` | Filter `status`, `confidence`, `updated_since` |
| `GET` | `/requests` | Filter `status`, `request_type`, `direction`, `updated_since` |
| `GET` | `/finance-entries` | Filter `entry_type`, `source_type`, rentang tanggal |
| `GET` | `/obligations` | Filter `obligation_type`, `status`, `updated_since` |
| `GET` | `/intercompany-transactions` | Filter `status`, `direction`, `counterparty_unit` |
| `GET` | `/payment-requests` | Filter `status`, rentang tanggal |
| `GET` | `/workers` | Filter `status`, `skill`, `updated_since` |
| `GET` | `/material-requests` | Filter `status`, `project_id` |
| `GET` | `/design-signals` | Filter `status`, `owner_unit` |
| `GET` | `/kpi-actuals` | Opsional; filter `period`, `user_id` |

Unit yang tidak memiliki domain tertentu **tetap menyediakan endpoint** dan mengembalikan
`data: []`, kecuali `/kpi-actuals`.

### Contoh `GET /v1/meta`

```json
{
  "data": {
    "unit_code": "TAJAMA",
    "unit_name": "TAJAMA",
    "api_version": "1.0",
    "changelog_url": "https://docs.mawgroup.id/tajama-api/changelog",
    "capabilities": ["projects", "finance", "sales"]
  },
  "meta": {
    "request_id": "3f1c2d3e-4a5b-4c6d-8e7f-901234567890",
    "unit_code": "TAJAMA",
    "api_version": "1.0",
    "generated_at": "2026-12-07T01:00:00.000Z"
  }
}
```

### Contoh `GET /v1/projects?updated_since=2026-12-01T00:00:00.000Z&limit=1`

```json
{
  "data": [
    {
      "id": "0f1c2d3e-4a5b-4c6d-8e7f-901234567890",
      "unit_code": "TAJAMA",
      "project_code": "MAW-TJM-2026-014",
      "name": "Tajama Residence Tahap II",
      "owner_unit": "TAJAMA",
      "origin": "INTERNAL_MAW",
      "value": 142000000000,
      "currency": "IDR",
      "status": "ACTIVE",
      "created_at": "2026-03-01T02:00:00.000Z",
      "updated_at": "2026-12-07T00:30:00.000Z",
      "version": 7
    }
  ],
  "meta": {
    "request_id": "3f1c2d3e-4a5b-4c6d-8e7f-901234567890",
    "unit_code": "TAJAMA",
    "api_version": "1.0",
    "generated_at": "2026-12-07T01:00:00.000Z",
    "has_more": true,
    "next_cursor": "eyJ1cGRhdGVkX2F0IjoiMjAyNi0xMi0wN1QwMDozMDowMC4wMDBaIiwiaWQiOiIwZjFjIn0"
  }
}
```

Field wajib per resource ada di [new.md §6.14](./new.md#614-field-wajib-per-resource). Jangan
mengganti nama field kontrak dengan nama kolom database.

---

## 4. Langkah 2 — Autentikasi service-to-service

Gunakan **OAuth2 client credentials**. Command Center meminta token lalu memanggil API BU dengan
`Authorization: Bearer <token>`.

```http
POST http://auth-api:8080/oauth2/token
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials
&client_id=<client_id-dari-command-center>
&client_secret=<secret>
&scope=bu.read
```

Klaim token minimum:

```json
{
  "sub": "cc-worker",
  "unit_code": "TAJAMA",
  "scope": "bu.read",
  "iss": "https://auth.mawgroup.id",
  "aud": "tajama-api",
  "exp": 1795000900
}
```

Implementasi BU wajib:

- Menolak token tanpa `unit_code` yang cocok dengan unit pemilik API (`401`/`403`).
- Menolak token tanpa scope yang dibutuhkan (`403 FORBIDDEN`).
- Memvalidasi `iss`, `aud`, `exp`, dan signature JWKS.
- Menerima access token TTL 15 menit; tidak menerbitkan token jangka panjang.
- Menyimpan secret di secret manager, bukan di repo/compose/image.
- Rotasi secret maksimal 90 hari dengan overlap 7 hari.

Fallback HMAC (`X-API-Key` + `X-Signature`) hanya boleh dengan persetujuan tertulis dan tanggal
sunset maksimal 6 bulan.

---

## 5. Langkah 3 — Kontrak HTTP

### Header

| Header | Arah | Aturan |
|---|---|---|
| `Authorization: Bearer <token>` | Request | Wajib |
| `Accept: application/json` | Request | Wajib |
| `X-Request-Id` | Request/Response | UUID; wajib POST/PATCH, disarankan GET. Jika tidak dikirim, BU membuat sendiri dan mengembalikannya |
| `Idempotency-Key` | Request POST | UUID; wajib L3 |
| `If-Match` | Request PATCH | `"<version>"`; wajib L3 |
| `X-RateLimit-Limit` / `-Remaining` / `-Reset` | Response | Wajib pada respons normal |
| `Retry-After` | Response 429/503 | Detik sampai boleh retry |

### Format data

| Aspek | Ketentuan |
|---|---|
| Nama field | `snake_case` |
| Path | Plural, kebab-case (`/finance-entries`) |
| Versi | Di URL (`/v1`) |
| Timestamp | ISO 8601 UTC dengan milidetik, akhiran `Z` |
| Tanggal bisnis | `YYYY-MM-DD` (Asia/Jakarta) |
| Uang | `BIGINT` rupiah penuh atau `NUMERIC(18,2)`; **bukan** float |
| Persentase | `0..100`, maksimal 2 desimal |
| ID API | UUID v4/v7, immutable |
| Kunci bisnis | `project_code` unik dan tidak berubah |

### Envelope sukses

```json
{
  "data": {},
  "meta": {
    "request_id": "uuid",
    "unit_code": "TAJAMA",
    "api_version": "1.0",
    "generated_at": "2026-12-07T01:00:00.000Z",
    "has_more": false,
    "next_cursor": null
  }
}
```

`has_more`/`next_cursor` hanya untuk daftar. Jangan mengembalikan array telanjang.

### Error RFC 9457

```http
HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json
```

```json
{
  "type": "https://errors.mawgroup.id/validation",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_ERROR",
  "detail": "Field 'name' wajib diisi.",
  "instance": "/v1/projects",
  "request_id": "3f1c2d3e-4a5b-4c6d-8e7f-901234567890",
  "errors": [{ "field": "name", "code": "REQUIRED", "message": "Wajib diisi" }]
}
```

Kode yang dipakai: `BAD_REQUEST`, `INVALID_CURSOR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`,
`CONFLICT`, `VERSION_CONFLICT`, `IDEMPOTENCY_KEY_REUSED`, `CURSOR_EXPIRED`, `VALIDATION_ERROR`,
`RATE_LIMITED`, `INTERNAL`, `UNAVAILABLE`.

---

## 6. Langkah 4 — Pagination dan sinkronisasi

### Pagination

- `limit` default **50**, maksimum **200**.
- `cursor` opaque (base64), tidak boleh diasumsikan Command Center.
- Urutan sinkronisasi: `updated_at ASC, id ASC`.
- Cursor tidak valid → `400 INVALID_CURSOR`; cursor kedaluwarsa → `410 CURSOR_EXPIRED`.
- Dilarang memakai offset untuk dataset besar.

### Change feed

```http
GET /v1/changes?since=2026-12-07T00:00:00.000Z&cursor=...&limit=100
```

```json
{
  "data": [
    { "entity": "project", "action": "upsert", "record": { "id": "...", "updated_at": "..." } },
    { "entity": "project", "action": "delete", "record": { "id": "...", "deleted_at": "..." } }
  ],
  "meta": {
    "request_id": "uuid",
    "unit_code": "TAJAMA",
    "api_version": "1.0",
    "generated_at": "2026-12-07T01:00:00.000Z",
    "has_more": true,
    "next_cursor": "..."
  }
}
```

Aturan:

- `since`/`updated_since` memakai waktu server BU.
- Delete muncul sebagai **tombstone** (`deleted_at`) minimal 90 hari.
- Entity yang diizinkan: `project`, `project_progress`, `opportunity`, `request`, `finance_entry`,
  `obligation`, `intercompany_transaction`, `payment_request`, `worker`, `material_request`,
  `design_signal`, `kpi_actual`.
- Command Center melakukan overlap 5 menit dan deduplikasi `(id, updated_at)`.
- Full backfill minimal sekali seminggu.

Alur yang dijalankan Command Center:

1. Baca cursor `(unit_code, stream)`.
2. Panggil `/changes?since=<cursor>`.
3. Validasi envelope dan schema.
4. Upsert cache dalam transaksi per halaman.
5. Simpan cursor baru setelah commit.
6. Catat `sync_runs`; kegagalan di-retry dengan backoff + jitter maksimal 5 kali.

---

## 7. Langkah 5 — Webhook (L2)

Webhook dikirim BU ke Command Center, bukan sebaliknya.

```http
POST http://cc-api:8080/hooks/bu/TAJAMA
Content-Type: application/json
X-MAW-Event: record.upserted
X-MAW-Event-Id: 8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d
X-MAW-Delivery: 3f1c2d3e-4a5b-4c6d-8e7f-901234567890
X-MAW-Timestamp: 1763861400
X-MAW-Signature: t=1763861400,v1=<hmac-sha256-hex>
```

Payload minimal (bentuk final disepakati saat onboarding):

```json
{
  "event_id": "8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d",
  "entity": "project",
  "action": "upsert",
  "unit_code": "TAJAMA",
  "occurred_at": "2026-12-07T01:00:00.000Z",
  "record": { "id": "...", "updated_at": "..." }
}
```

Verifikasi signature:

```ts
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyWebhook(
  rawBody: string,
  timestamp: string,
  signatureHeader: string,
  secret: string,
): boolean {
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > 300) return false;

  const parts = Object.fromEntries(
    signatureHeader.split(',').map((part) => part.split('=') as [string, string]),
  );
  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

  const received = Buffer.from(parts.v1 ?? '', 'hex');
  const wanted = Buffer.from(expected, 'hex');
  return received.length === wanted.length && timingSafeEqual(received, wanted);
}
```

Aturan:

- Signature `HMAC-SHA256(secret, timestamp + "." + raw_body)`, hex.
- Tolak timestamp di luar ±5 menit.
- Balas `202` dalam ≤5 detik; proses berat dilakukan async.
- Retry: 1m, 5m, 15m, 1h, 6h, 24h; berhenti pada 2xx.
- Setelah 24 jam masuk dead-letter; BU wajib memberi tahu tim integrasi.
- Command Center deduplikasi `X-MAW-Event-Id` selama 7 hari dan mengabaikan `version` lebih lama.
- Webhook tidak menggantikan `/changes`.

---

## 8. Langkah 6 — Command endpoint (L3)

Hanya untuk state yang kanoniknya dimiliki Command Center.

| Method | Path | Kegunaan |
|---|---|---|
| `POST` | `/requests` | Menerima request lintas unit |
| `PATCH` | `/requests/{id}` | Memperbarui status eksekusi |
| `POST` | `/opportunities` | Menerima sinyal opportunity |

Aturan:

- `POST` wajib `Idempotency-Key`; simpan key + respons **24 jam**.
- Replay key + payload sama → respons awal + header `Idempotent-Replay: true`.
- Key sama, payload berbeda → `409 IDEMPOTENCY_KEY_REUSED`.
- Setiap record punya `version` (mulai 1); `PATCH` wajib `If-Match: "<version>"`.
- Versi lama → `409 VERSION_CONFLICT`; `GET` mengembalikan `ETag: "<version>"`.
- BU dilarang mengubah `from_unit`, `source_unit`, atau `owner_unit`.
- Status hanya bergerak maju sesuai state machine yang disepakati.
- `POST` sukses → `201`.

---

## 9. Langkah 7 — Operasional dan observability

| Aspek | Target |
|---|---|
| Availability | 99,5% per bulan |
| Latency baca | p95 < 500 ms, p99 < 1 s |
| Rate limit | 120 request/menit per client; burst 240 |
| Payload | Maksimum 1 MB per halaman |
| Retensi tombstone/log | 90 hari |
| Token TTL | 15 menit |

Wajib tersedia:

- `GET /health` tanpa auth dan tanpa detail internal.
- Log JSON terstruktur: `request_id`, `unit_code`, endpoint, status, latency, jumlah record. **Tanpa
  PII/body.**
- Metrik request/latency/error per endpoint.
- OpenAPI 3.1 yang sesuai implementasi (lolos lint).
- `GET /meta` dengan `api_version`, `changelog_url`, dan `capabilities`.

---

## 10. Contoh potongan implementasi (Elysia/Bun)

Contoh ini hanya kerangka kontrak; ganti sumber data dengan PostgreSQL BU.

```ts
import { Elysia } from 'elysia';

const UNIT_CODE = 'TAJAMA';
const API_VERSION = '1.0';

function envelope<T>(data: T, requestId: string, extra: Record<string, unknown> = {}) {
  return {
    data,
    meta: {
      request_id: requestId,
      unit_code: UNIT_CODE,
      api_version: API_VERSION,
      generated_at: new Date().toISOString(),
      ...extra,
    },
  };
}

function problem(status: number, code: string, detail: string, requestId: string, path: string) {
  return {
    type: `https://errors.mawgroup.id/${code.toLowerCase().replaceAll('_', '-')}`,
    title: status === 422 ? 'Validation failed' : 'Request failed',
    status,
    code,
    detail,
    instance: path,
    request_id: requestId,
  };
}

function encodeCursor(row: { updated_at: string; id: string }): string {
  return Buffer.from(JSON.stringify(row)).toString('base64url');
}

function decodeCursor(value: string): { updated_at: string; id: string } {
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('INVALID_CURSOR');
  }
}

const app = new Elysia()
  .derive(({ request }) => ({
    requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
  }))
  .onAfterHandle(({ requestId, set }) => {
    set.headers['x-request-id'] = requestId;
  })
  .get('/v1/health', () => ({ status: 'ok' }))
  .get('/v1/meta', ({ requestId }) =>
    envelope(
      {
        unit_code: UNIT_CODE,
        unit_name: 'TAJAMA',
        api_version: API_VERSION,
        changelog_url: 'https://docs.mawgroup.id/tajama-api/changelog',
        capabilities: ['projects', 'finance', 'sales'],
      },
      requestId,
    ),
  )
  .get('/v1/projects', ({ requestId, query, set }) => {
    // Ganti dengan query PostgreSQL: WHERE updated_at > $since ORDER BY updated_at, id LIMIT n+1
    const limit = Math.min(Number(query.limit ?? 50), 200);
    const rows = [
      {
        id: '0f1c2d3e-4a5b-4c6d-8e7f-901234567890',
        unit_code: UNIT_CODE,
        project_code: 'MAW-TJM-2026-014',
        name: 'Tajama Residence Tahap II',
        owner_unit: UNIT_CODE,
        origin: 'INTERNAL_MAW',
        value: 142000000000,
        currency: 'IDR',
        status: 'ACTIVE',
        created_at: '2026-03-01T02:00:00.000Z',
        updated_at: '2026-12-07T00:30:00.000Z',
        version: 7,
      },
    ];

    if (query.cursor) {
      try {
        decodeCursor(query.cursor);
      } catch {
        set.status = 400;
        set.headers['content-type'] = 'application/problem+json';
        return problem(400, 'INVALID_CURSOR', 'Cursor tidak valid.', requestId, '/v1/projects');
      }
    }

    const page = rows.slice(0, limit);
    return envelope(page, requestId, {
      has_more: false,
      next_cursor: page.length > 0 ? encodeCursor(page[page.length - 1]!) : null,
    });
  })
  .onError(({ request, set }) => {
    const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID();
    set.headers['content-type'] = 'application/problem+json';
    set.status = 500;
    return problem(
      500,
      'INTERNAL',
      'Terjadi kesalahan internal.',
      requestId,
      new URL(request.url).pathname,
    );
  });

app.listen(8080);
```

Tambahkan guard OAuth2 sebelum handler resource:

```ts
const claims = await verifyAccessToken(request.headers.get('authorization'));

if (!claims) throw new Error('UNAUTHENTICATED');
if (claims.unit_code !== UNIT_CODE) throw new Error('FORBIDDEN');
if (!claims.scope.split(' ').includes('bu.read')) throw new Error('FORBIDDEN');
```

`verifyAccessToken` adalah placeholder; implementasi nyata wajib mengembalikan
`401 UNAUTHENTICATED` atau `403 FORBIDDEN` dalam format RFC 9457, bukan error generik.

---

## 11. Uji manual dengan curl

```bash
# 1. Ambil token
TOKEN=$(curl -s -X POST http://auth-api:8080/oauth2/token \
  -H 'content-type: application/x-www-form-urlencoded' \
  -d 'grant_type=client_credentials&client_id=...&client_secret=...&scope=bu.read' \
  | jq -r '.access_token')

# 2. Health tanpa auth
curl -s http://tajama-api:8080/v1/health

# 3. Meta
curl -s http://tajama-api:8080/v1/meta -H "Authorization: Bearer $TOKEN"

# 4. Sinkronisasi bertahap
curl -s "http://tajama-api:8080/v1/projects?updated_since=2026-12-01T00:00:00.000Z&limit=50" \
  -H "Authorization: Bearer $TOKEN" -H 'X-Request-Id: 3f1c2d3e-4a5b-4c6d-8e7f-901234567890'

# 5. Pastikan token unit lain ditolak
curl -s -o /dev/null -w '%{http_code}\n' \
  http://kendali-api:8080/v1/projects -H "Authorization: Bearer $TOKEN"
```

Uji juga: cursor tidak valid (`400`), `updated_since` mengembalikan perubahan yang benar,
tombstone muncul, error memakai `application/problem+json`, dan `X-Request-Id` dikembalikan.

---

## 12. Checklist conformance

BU belum boleh aktif sebelum seluruh poin berikut lulus:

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

## 13. Onboarding bersama Command Center

1. BU mendaftarkan `unit_code`, `app_url` internal, kontak teknis, dan URL OpenAPI.
2. Command Center menerbitkan `client_id`/`client_secret`.
3. BU mengimplementasikan L1.
4. Conformance test dijalankan.
5. Sandbox + data seed disiapkan.
6. Backfill awal.
7. Rekonsiliasi jumlah record, total nilai, dan sampel acak.
8. Aktivasi unit.
9. L2/L3 ditambahkan sesuai jadwal.

Gate aktivasi: lulus checklist conformance dan rekonsiliasi awal cocok.

---

## 14. Kesalahan umum

| Kesalahan | Perbaikan |
|---|---|
| Mengembalikan array telanjang | Bungkus dengan `{ data, meta }` |
| Memakai `camelCase` di JSON | Gunakan `snake_case` |
| Pagination offset | Gunakan cursor opaque + `updated_at, id` |
| Tidak ada tombstone | Kirim `deleted_at` minimal 90 hari |
| Error selalu `200` | Gunakan status HTTP + RFC 9457 |
| Token satu untuk semua unit | Satu kredensial/token per unit, klaim `unit_code` wajib |
| Menyimpan salinan data Command Center sebagai sumber kebenaran | BU tetap system of record domainnya |
| Publish port API/DB | Hanya `maw-internal`; tidak ada port publik |
| PII di query string/log | Redaksi dan pindahkan ke body/header yang aman |
| Webhook tanpa signature | HMAC-SHA256 + timestamp + dedupe `event_id` |
| Breaking change tanpa versi baru | Perubahan breaking wajib `/v2` + deprecation ≥6 bulan |

---

## 15. Rujukan

- [new.md](./new.md) — kebijakan normatif lengkap (auth, envelope, error, field wajib, conformance).
- [openapi-business-unit.v1.yaml](./openapi-business-unit.v1.yaml) — kontrak OpenAPI (perlu
  disesuaikan dengan kebijakan `new.md`).
- [07-integrasi-bu.md](../planning/07-integrasi-bu.md) — level kontrak, jadwal sinkronisasi,
  webhook, onboarding.
- [06-spesifikasi-api.md](../planning/06-spesifikasi-api.md) — kontrak CC API dan pemisahan dengan
  API BU.
