# 06 — Spesifikasi API

> Kembali ke [index](./README.md) · [sebelumnya](./05-model-data.md) · [berikutnya](./07-integrasi-bu.md)

---

## 1. Desain API Command Center

### Dua kontrak yang harus dibedakan

| Kontrak | Konsumen | Autentikasi | Tujuan |
|---|---|---|---|
| **CC API** | `cc-web` (SvelteKit) | **Better Auth** session cookie | UI Command Center |
| **BU API Standard** | `cc-api`/`cc-worker` | OAuth2 client credentials | Integrasi ke BU |

Keduanya memakai konvensi yang sama: `/v1`, JSON, `snake_case`, envelope, RFC 9457, dan `X-Request-Id`.

**Pengecualian:** endpoint Better Auth (`/api/auth/*`) mengikuti kontrak Better Auth dan mengelola cookie sesi sendiri. Route Command Center yang dilindungi memakai macro Elysia `auth: true` yang memanggil `auth.api.getSession({ headers })`.

### Rute CC API

**Better Auth** dipasang di `/api/auth/*` melalui `app.mount(auth.handler)`. Endpoint ini memakai format dan cookie Better Auth, bukan envelope `{data, meta}`. Browser memanggil cc-web, lalu cc-web mem-proxy `/api/*` ke cc-api; karena itu cookie dan `BETTER_AUTH_URL` memakai origin publik cc-web.

**Proxy:** cc-web menyediakan catch-all `src/routes/api/[...path]/+server.ts` yang meneruskan method, body, `cookie`, `origin`, dan `x-forwarded-*` ke `API_INTERNAL_URL`, serta mengembalikan `set-cookie` dari cc-api. Gunakan `headers.getSetCookie()` (atau penanganan multi-cookie setara) agar beberapa cookie (session + cache) tidak tergabung. Jangan memanggil cc-api langsung dari browser.

| Method | Path | Kegunaan |
|---|---|---|
| `POST` | `/api/auth/sign-up/email` | Registrasi (bila diaktifkan) |
| `POST` | `/api/auth/sign-in/email` | Login email/password |
| `POST` | `/api/auth/sign-out` | Logout |
| `GET` | `/api/auth/get-session` | Sesi aktif |
| `GET` | `/v1/me` | Profil + role/unit dari Command Center |
| `GET` | `/v1/users` | Daftar pengguna |
| `POST` | `/v1/users` | Buat pengguna |
| `PATCH` | `/v1/users/{id}` | Ubah pengguna |
| `GET` | `/v1/roles` | Daftar role |
| `GET` | `/v1/units` | Registry unit |
| `POST` | `/v1/units` | Buat unit |
| `PATCH` | `/v1/units/{id}` | Ubah unit |
| `POST` | `/v1/units/{id}/test` | Uji koneksi |
| `GET` | `/v1/positions` | Katalog posisi |
| `POST` | `/v1/positions` | Buat posisi |
| `GET` | `/v1/kpi-definitions` | Definisi KPI |
| `POST` | `/v1/kpi-definitions` | Buat definisi KPI |
| `GET` | `/v1/kpi-actuals` | Actual KPI |
| `POST` | `/v1/kpi-actuals` | Input actual |
| `POST` | `/v1/kpi-actuals/{id}/verify` | Verifikasi |
| `GET` | `/v1/work-items` | Tugas |
| `POST` | `/v1/work-items` | Buat tugas |
| `GET` | `/v1/requests` | Request lintas unit |
| `POST` | `/v1/requests` | Kirim request |
| `PATCH` | `/v1/requests/{id}` | Ubah status |
| `GET` | `/v1/opportunities` | Sinyal opportunity |
| `GET` | `/v1/group/summary` | Ringkasan grup |
| `GET` | `/v1/group/finance` | Keuangan grup |
| `GET` | `/v1/group/projects` | Proyek grup |
| `GET` | `/v1/group/intercompany` | Tagihan antar unit |
| `GET` | `/v1/integrations` | Status integrasi |
| `POST` | `/v1/integrations/sync` | Trigger sinkronisasi |
| `GET` | `/v1/audit` | Audit log |
| `GET` | `/v1/notifications` | Notifikasi |
| `POST` | `/v1/notifications/{id}/read` | Tandai dibaca |
| `GET` | `/v1/health` | Liveness |
| `GET` | `/v1/health/ready` | Readiness |
| `POST` | `/hooks/bu/{unitCode}` | Webhook dari BU |

### Format respons

Semua respons sukses:

```json
{
  "data": {},
  "meta": {
    "request_id": "uuid",
    "generated_at": "2026-12-02T09:00:00.000Z",
    "has_more": false,
    "next_cursor": null
  }
}
```

Error memakai RFC 9457. Validasi request memakai TypeBox Elysia; validasi environment memakai Zod.

### OpenAPI dan tipe bersama

- Elysia menghasilkan OpenAPI 3.1 di `/openapi.json` dan dokumentasi di `/docs`.
- `packages/contracts` menyimpan schema request/response Elysia (TypeBox) dan tipe DTO turunannya; dipakai API dan frontend (type-only).
- `packages/types` me-re-export **type-only** model Prisma dari `packages/db/generated/prisma` agar frontend dan backend memakai tipe yang sama.
- Frontend memakai API client tipis `apps/web/src/lib/api.ts` berbasis `fetch`, dengan tipe DTO dari `@cc/contracts`; tidak ada generated client Elysia.
- `apps/web` tidak boleh mengimpor `@cc/db` atau `PrismaClient`; CI memeriksa bundle browser.
- CI menjalankan Spectral untuk lint OpenAPI dan contract test terhadap implementasi.
- Breaking change wajib `/v2`.

---
