# 00 — Ringkasan Eksekutif

> Kembali ke [index](./README.md) · [berikutnya](./01-ruang-lingkup-dan-tujuan.md)

---

## 1. Masalah

MAW Group memiliki beberapa unit usaha yang masing-masing menjalankan aplikasinya sendiri. Direksi tidak memiliki satu tempat untuk melihat konsolidasi grup, memantau kesehatan unit, atau menindaklanjuti pekerjaan lintas unit. Setiap unit juga memiliki cara sendiri untuk mencatat proyek, keuangan, tenaga kerja, dan material. Akibatnya:

- Angka grup mahal untuk disusun dan mudah berbeda antar laporan.
- Transaksi antar unit tidak terlihat sebagai transaksi internal yang harus dieliminasi.
- Tidak ada satu tempat untuk identitas, role, posisi, dan KPI grup.
- Integrasi antar unit bergantung pada kesepakatan ad-hoc.

## 2. Solusi

Membangun **Command Center** sebagai aplikasi tata kelola grup yang terpisah dari aplikasi unit:

- Satu pintu bagi Direksi untuk melihat konsolidasi, kesehatan unit, dan alert.
- Satu tempat bagi administrator untuk mengelola pengguna, role, posisi, KPI, dan registry unit.
- Satu standar API yang wajib dipatuhi setiap Business Unit.
- Data operasional tetap milik unit; Command Center membaca lewat API dan menyimpan cache.
- Autentikasi user memakai **Better Auth** di Elysia dengan sesi HttpOnly; integrasi service memakai OAuth2 client credentials.

## 3. Ruang lingkup

**Termasuk:** Command Center, kontrak API bersama, integrasi ke BU, dashboard grup, KPI, workflow lintas unit, notifikasi, audit, dan operasional.

**Tidak termasuk:** aplikasi KENDALI, TAJAMA, Bangun Nusa, ATI, Ruaka Studio, AZETTA, HERFEE, database operasional unit, dan Cloudflare Workers.

## 4. Ukuran keberhasilan

1. Direksi menyelesaikan review bulanan tanpa membuka 5+ aplikasi.
2. Administrator mengelola akses, posisi, dan KPI tanpa SQL manual.
3. Minimal satu BU pilot lulus conformance L1 sebelum go-live.
4. Angka konsolidasi grup dapat direkonsiliasi ke sumber unit.
5. Backup dan restore teruji; tidak ada akses langsung ke database unit lain.
6. Tidak ada ketergantungan Cloudflare.

## 5. Arsitektur ringkas

```text
Browser → cc-web (SvelteKit + Bun)
        → cc-api (ElysiaJS) → cc-postgres (PostgreSQL 18)
        → cc-worker (pg-boss)
        → BU APIs (maw-internal, OAuth2)
```

- Produksi berjalan di Docker; seluruh backend di `maw-internal`.
- Hanya frontend/reverse proxy yang publik.
- Setiap BU memiliki PostgreSQL sendiri.
- Tidak ada query lintas database; integrasi hanya lewat API.

Detail: [02 — Arsitektur](./02-arsitektur.md).

## 6. Waktu dan tim

- Cakupan penuh: **±22 minggu**; MVP: **±14 minggu**.
- Tim asumsi: 1 tech lead, 1 backend, 1 frontend, 1 QA/DevOps paruh waktu, plus perwakilan BU.
- Rincian: [12 — Roadmap, Backlog & Risiko](./12-roadmap-backlog-risiko.md).

## 7. Risiko utama

| Risiko | Dampak | Mitigasi |
|---|---|---|
| BU belum siap API | Integrasi tertunda | Mock server + pilot 1 unit |
| Data BU tidak konsisten | Dashboard salah | Rekonsiliasi + label stale |
| Scope melebar ke fitur BU | Proyek tidak selesai | Non-tujuan di [01](./01-ruang-lingkup-dan-tujuan.md) |
| Identitas tersebar | Akses tidak konsisten | Better Auth + OIDC/IdP untuk BU |
| Satu host Docker | Downtime | Backup, monitoring, rencana HA |

## 8. Keputusan yang dibutuhkan

1. Menyetujui ruang lingkup dan non-tujuan di [01](./01-ruang-lingkup-dan-tujuan.md).
2. Menyetujui arsitektur di [02](./02-arsitektur.md) dan stack di [03](./03-stack-dan-repositori.md).
3. Menyetujui backlog dan urutan fase di [12](./12-roadmap-backlog-risiko.md).
4. Menunjuk BU pilot pertama dan perwakilan teknisnya.
5. Menetapkan pemilik domain, TLS, dan host produksi.

## 9. Peta dokumen

Dokumen ini adalah ringkasan. Rincian ada di [index](./README.md) dan dokumen 01–12.

---
