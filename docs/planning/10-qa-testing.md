# 10 — QA & Testing

> Kembali ke [index](./README.md) · [sebelumnya](./09-keamanan-observability.md) · [berikutnya](./11-deployment-operations.md)

---

## 1. Prinsip

- Setiap aturan bisnis yang diturunkan dari aplikasi klien harus punya unit test.
- Setiap endpoint API harus punya integration test dan contract test.
- Setiap alur kritis harus punya E2E yang berjalan di Docker Compose.
- Pengujian integrasi BU memakai mock server dan satu BU pilot; jangan menunggu semua BU siap.
- Kegagalan harus dapat direproduksi: sertakan `request_id`, unit, dan payload.

## 2. Level pengujian

| Jenis | Alat | Cakupan | Target |
|---|---|---|---|
| Unit | `bun test` | Domain rules, KPI, state machine, rekonsiliasi | 80% domain |
| Integrasi API | `bun test` + Testcontainers PostgreSQL 18 | Route, auth, envelope, error | 70% API |
| Komponen | Vitest + Testing Library | Form, tabel, state | Critical UI |
| Contract | Spectral + schema test | OpenAPI vs implementasi | 100% endpoint |
| E2E | Playwright | Login, dashboard, request, KPI, sync | Critical path |
| Beban | k6 | Dashboard, change feed, webhook | p95 < 1 s pada 100 VU |
| Keamanan | Trivy, ZAP baseline | Image, header, auth | No critical/high |

## 3. Environment dan data uji

| Environment | Isi | Data |
|---|---|---|
| Unit test | Tanpa DB | Fixture domain |
| Integration | PostgreSQL 18 sementara (Testcontainers) | Seed minimal |
| Staging | Docker Compose penuh + mock BU | Seed sintetis + 1 BU pilot |
| E2E | Staging | Skenario kritikal |
| Load | Staging terisolasi | Volume sintetis |

**Data uji wajib:**

- Unit contoh + 3 BU mock.
- Mock server BU untuk L1/L2/L3.
- Skenario gagal: timeout, 401, 403, 409, 429, cursor expired, payload invalid, webhook replay.
- Data PII sintetis; jangan memakai data produksi.

## 4. Matriks skenario kritis

| Skenario | Level | Ekspektasi |
|---|---|---|
| Login berhasil/gagal | Integration + E2E | Sesi dibuat/ditolak; audit tercatat |
| RBAC per role | Integration | 403 untuk aksi tanpa izin |
| Sync satu unit | Integration | Cursor maju; cache terisi; error tercatat |
| Webhook valid/invalid | Integration | Valid diproses; invalid 401 |
| Webhook replay | Integration | Diduplikasi, tidak dobel |
| Cursor expired | Integration | 410 → full backfill |
| Ringkasan grup | E2E | Angka sesuai sumber; eliminasi benar |
| Request lintas unit | E2E | State machine tidak melompat |
| KPI berbobot | Unit + Integration | Skor sesuai formula, dibatasi 100% |
| Unit down | Integration + E2E | Data terakhir + label stale |
| Backup/restore | Ops drill | Data kembali sesuai RPO |

## 5. Kriteria rilis

- Semua test P0 lulus.
- Tidak ada bug critical/high terbuka.
- Contract test 100% endpoint lulus.
- Load test memenuhi target p95.
- Security scan tidak menemukan critical/high.
- Backup/restore teruji.
- UAT Direksi dan admin disetujui.

## 6. Pelaporan

- Coverage dilaporkan per modul, bukan hanya total.
- Setiap kegagalan E2E menyertakan screenshot, trace, dan `request_id`.
- Hasil load test disimpan sebagai baseline untuk rilis berikutnya.

---
