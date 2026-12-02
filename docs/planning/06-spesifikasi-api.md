# 06 — Spesifikasi API

> Kembali ke [index](./README.md) · [sebelumnya](./05-model-data.md) · [berikutnya](./07-integrasi-bu.md)

---

## 1. Desain API Command Center

### Dua kontrak yang harus dibedakan

| Kontrak | Konsumen | Autentikasi | Tujuan |
|---|---|---|---|
| **CC API** | `cc-web` (SvelteKit) | Sesi cookie / JWT | UI Command Center |
| **BU API Standard** | `cc-api`/`cc-worker` | OAuth2 client credentials | Integrasi ke BU |

Keduanya memakai konvensi yang sama: `/v1`, JSON, `snake_case`, envelope, RFC 9457, dan `X-Request-Id`.

### Rute CC API

| Method | Path | Kegunaan |
|---|---|---|
| `POST` | `/v1/auth/login` | Login |
| `POST` | `/v1/auth/logout` | Logout |
| `GET` | `/v1/me` | Profil dan akses |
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

### OpenAPI dan tipe klien

- Elysia menghasilkan OpenAPI 3.1 di `/openapi.json` dan dokumentasi di `/docs`.
- `packages/contracts` menyimpan schema bersama yang dipakai Elysia dan SvelteKit.
- Gunakan Eden Treaty untuk memanggil API dari SvelteKit dengan tipe yang sama.
- CI menjalankan Spectral untuk lint OpenAPI.
- Breaking change wajib `/v2`.

---
