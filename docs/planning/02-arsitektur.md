# 02 — Arsitektur

> Kembali ke [index](./README.md) · [sebelumnya](./01-ruang-lingkup-dan-tujuan.md) · [berikutnya](./03-stack-dan-repositori.md)

---

## 1. Arsitektur

### Diagram logis

```text
Browser
   │ HTTPS
   ▼
cc-web (SvelteKit + Bun, adapter-node)
   │  /api/* proxy + SSR fetch
   ▼
cc-api (ElysiaJS + Bun)
   ├── Better Auth (user) + service client OAuth2
   ├── governance module (users, roles, positions, KPI, units)
   ├── integration hub (sync, webhook, reconciliation)
   ├── reporting module (group summary, finance, projects)
   └── audit & notification module
   │
   ├──> cc-postgres (PostgreSQL 18)
   └──> cc-worker (pg-boss jobs: sync, reconcile, notify)
            │
            └──> BU APIs (maw-internal)
```

### Alur request

1. Browser memanggil `cc-web` melalui HTTPS.
2. `cc-web` mem-proxy `/api/*` (termasuk `/api/auth/*`) ke `cc-api` di `maw-internal`, meneruskan cookie dan `set-cookie`.
3. `cc-api` memvalidasi sesi dengan **Better Auth** (`auth.api.getSession`), mengecek role/permission, menjalankan query ke `cc-postgres`, dan mengembalikan envelope standar.
4. Untuk data BU, `cc-api` **tidak** membuka koneksi database. Ia memanggil API BU dengan OAuth2 client credentials.
5. Job sinkronisasi berjalan di `cc-worker`, menyimpan cursor dan cache, serta menulis error ke tabel integrasi.

### Aturan deployment

- `cc-web` adalah satu-satunya service yang mem-publish port publik (443 melalui reverse proxy).
- `cc-api`, `cc-worker`, `cc-postgres` hanya ada di `maw-internal`.
- `cc-postgres` tidak boleh diakses dari container BU.
- `cc-api` tidak boleh menyimpan kredensial database BU.
- Semua service memiliki healthcheck dan batas resource.
- Egress internet melalui network/proxy terpisah.

---
