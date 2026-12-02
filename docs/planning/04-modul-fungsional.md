# 04 — Modul Fungsional

> Kembali ke [index](./README.md) · [sebelumnya](./03-stack-dan-repositori.md) · [berikutnya](./05-model-data.md)

---

## 1. Modul fungsional

### Fondasi (M0)

- Scaffold monorepo Bun.
- Docker Compose dev: PostgreSQL 18; web/api/worker dijalankan dengan Bun.
- Prisma baseline + migrasi awal.
- Konfigurasi environment tervalidasi.
- CI: lint, typecheck, test, build.
- Health check dan logging dasar.

### Identitas dan akses (M1)

| Fitur | Detail |
|---|---|
| Login | **Better Auth** email/password; OAuth provider opsional |
| Logout | Better Auth `sign-out`; sesi dihapus |
| Session | Dikelola Better Auth (cookie HttpOnly, `expiresIn` dapat dikonfigurasi) |
| Verifikasi email | Better Auth; dapat diwajibkan sebelum akses |
| 2FA | Plugin Better Auth; diaktifkan untuk admin |
| Role | `system_admin`, `board`, `head_bu`, `manager`, `finance`, `admin`, `operational`, `read_only` |
| Permission | Berbasis aksi (`user.read`, `user.write`, `unit.read`, `kpi.write`, `integration.run`, `audit.read`) |
| Unit access | Satu user dapat punya role di beberapa unit (`user_unit_roles`) |
| Service client | OAuth2 client ID/secret untuk Command Center → BU (terpisah dari Better Auth) |
| Audit | Hook Better Auth + audit log Command Center untuk login, logout, perubahan role, perubahan akses |

**Catatan:** Better Auth dimulai sebagai modul di `apps/api` (`src/auth.ts`); dapat diekstrak menjadi `apps/auth` saat OIDC provider untuk BU diaktifkan. Tabel auth (`user`, `session`, `account`, `verification`) dihasilkan Better Auth, bukan ditulis manual.

### Registry unit (M2)

- CRUD unit: `kode`, `nama`, `slug`, `jenis`, `app_url_internal`, `status`, `kapabilitas`.
- Kontak teknis dan URL OpenAPI.
- Status koneksi: `UNREGISTERED`, `PENDING`, `CONFORMANT`, `ACTIVE`, `SUSPENDED`.
- Pengujian koneksi: `GET /health`, `GET /meta`.

### Integration hub (M3)

- Sinkronisasi L1 per resource dan change feed.
- Cursor per `(unit_code, stream)`.
- Full backfill manual dan terjadwal.
- Webhook receiver L2.
- Command sender L3 untuk request/opportunity lintas unit.
- Circuit breaker per unit.
- Tabel `integration_errors`, `webhook_deliveries`, `sync_runs`.
- Rekonsiliasi harian.

### Dashboard dan pelaporan (M4)

- Ringkasan grup: external revenue, intercompany, piutang/utang, kas, proyek aktif, alert.
- Kesehatan unit: terhubung, stale, gagal, kapabilitas.
- Keuangan grup: per unit + eliminasi antar unit.
- Proyek lintas unit: satu `project_code`, status per unit.
- Tagihan antar unit: aging, status, selisih.
- Ekspor Excel/PDF.

### KPI dan posisi (M5)

- Position catalog dan position KPI.
- KPI definition: kode, nama, target, unit, arah, bobot, source type.
- KPI period dan actual.
- Perhitungan skor berbobot, dibatasi 100%.
- Verifikasi actual manual.
- Riwayat perubahan definisi.

### Workflow lintas unit (M6)

- Request types: `MANPOWER`, `MATERIAL`, `SPECIALIST`, `DESIGN`, `RND`, `PAYMENT`, `GENERAL`.
- State machine request.
- Opportunity signal lintas unit.
- Komentar, lampiran, due date, PIC.
- Eskalasi dan notifikasi.

### Notifikasi dan audit (M7)

- In-app notification.
- Email queue (SMTP internal/relay).
- Preferensi notifikasi per user.
- Audit trail: siapa, unit, aksi, objek, sebelum/sesudah, request_id, IP.
- Retensi audit minimum 1 tahun (kebijakan dapat menyesuaikan).

### Administrasi (M8)

- Manajemen pengguna, role, unit, posisi.
- Pengaturan integrasi: client, scope, secret rotation.
- Pengaturan KPI dan periode.
- Feature flag.
- Audit log viewer.

### Kriteria penerimaan per modul

| Modul | Kriteria minimum |
|---|---|
| M0 Fondasi | `bun --bun run dev` jalan; Postgres 18 sehat; CI hijau |
| M1 Identitas | Login/logout, sesi kedaluwarsa, role guard, audit login |
| M2 Registry | CRUD unit; uji koneksi `health`/`meta`; status unit berubah |
| M3 Integrasi | Satu BU pilot tersinkron; cursor benar; webhook terverifikasi; rekonsiliasi cocok |
| M4 Dashboard | Angka grup = sumber BU setelah eliminasi; label stale tampil saat gagal |
| M5 KPI | Skor berbobot sesuai formula; verifikasi actual tercatat |
| M6 Workflow | State machine request tidak bisa melompat; komentar dan due date tersimpan |
| M7 Notifikasi/Audit | Notifikasi masuk; audit memuat aktor, objek, sebelum/sesudah |
| M8 Admin | Admin dapat mengelola user/role/unit tanpa SQL manual |

---
