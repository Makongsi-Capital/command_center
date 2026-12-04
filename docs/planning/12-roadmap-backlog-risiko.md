# 12 — Roadmap, Backlog & Risiko

> Kembali ke [index](./README.md) · [sebelumnya](./11-deployment-operations.md)

---

## 1. Roadmap dan milestone

### Tim dan tanggung jawab

| Peran | Tanggung jawab | Keterlibatan |
|---|---|---|
| Product owner (Direksi/MAW) | Prioritas, UAT, sign-off | Sepanjang proyek |
| Tech lead | Arsitektur, kontrak API, review kode | Penuh |
| Backend engineer | Elysia, Prisma, integrasi, worker | Penuh |
| Frontend engineer | SvelteKit, daisyUI, UX | Penuh |
| QA/DevOps | Test, CI/CD, Docker, observability, backup | Penuh/paruh waktu |
| Perwakilan BU | Implementasi API BU, data, conformance | Per unit |
| Security reviewer | Threat model, review akses, scan | Milestone |
| Data owner | Definisi KPI, posisi, rekonsiliasi | Milestone |

### Asumsi jadwal

Asumsi tim: 1 tech lead, 1 backend, 1 frontend, 1 QA/DevOps paruh waktu, plus dukungan tim BU. Estimasi indikatif, bukan komitmen.

| Fase | Durasi | Deliverable | Gate |
|---|---|---|---|
| **F0 — Fondasi** | 2 minggu | Monorepo, Docker, Prisma, CI, health, logging | `bun run dev` jalan; Postgres 18 siap |
| **F1 — Identitas & akses** | 3 minggu | Login, sesi, role, permission, audit login | UAT admin |
| **F2 — Registry & admin** | 2 minggu | CRUD unit, user, role, posisi | UAT admin |
| **F3 — Integration hub L1** | 4 minggu | Sync, cursor, cache, mock BU, rekonsiliasi | 1 BU pilot lulus conformance |
| **F4 — Dashboard & finance** | 3 minggu | Summary, finance, projects, intercompany | UAT Direksi |
| **F5 — KPI & workflow** | 3 minggu | KPI, request lintas unit, notifikasi | UAT Direksi + BU |
| **F6 — L2/L3 & hardening** | 3 minggu | Webhook, command, load test, backup, security | Security review |
| **F7 — Pilot & launch** | 2 minggu | Pilot 1–2 unit, runbook, training, go-live | Sign-off |

**Total:** ±22 minggu (5–6 bulan) untuk cakupan penuh. MVP (F0–F4) dapat dicapai dalam ±14 minggu.

**Milestone kritis:**

- M1: fondasi + auth selesai.
- M2: BU pilot L1 lulus.
- M3: dashboard Direksi siap UAT.
- M4: KPI + workflow siap.
- M5: security & backup lulus.
- M6: go-live.

---

## 2. Backlog awal

Estimasi dalam person-day (pd), indikatif.

| ID | Epik | Item | Prioritas | Est. |
|---|---|---|---|---|
| E1 | Fondasi | Scaffold Bun workspace | P0 | 2 |
| E1 | Fondasi | Docker Compose dev + Postgres 18 | P0 | 2 |
| E1 | Fondasi | Prisma 7 setup + driver adapter | P0 | 3 |
| E1 | Fondasi | CI lint/typecheck/test/build | P0 | 3 |
| E2 | Auth | Better Auth + generate schema | P0 | 3 |
| E2 | Auth | Skema role/permission/unit | P0 | 3 |
| E2 | Auth | Login/logout/session Better Auth | P0 | 4 |
| E2 | Auth | RBAC guard Elysia | P0 | 4 |
| E2 | Auth | Audit login & akses | P0 | 3 |
| E2 | Auth | 2FA administrator (plugin) | P2 | 3 |
| E3 | Registry | CRUD unit + test koneksi | P0 | 4 |
| E3 | Admin | CRUD user/role/posisi | P0 | 6 |
| E4 | Integrasi | Kontrak L1 + mock server | P0 | 8 |
| E4 | Integrasi | Sync change feed + cursor | P0 | 10 |
| E4 | Integrasi | Cache dan normalisasi | P0 | 8 |
| E4 | Integrasi | Rekonsiliasi harian | P0 | 5 |
| E4 | Integrasi | Webhook L2 | P1 | 6 |
| E4 | Integrasi | Command L3 | P1 | 6 |
| E5 | Dashboard | Summary grup | P0 | 6 |
| E5 | Dashboard | Keuangan & eliminasi | P0 | 8 |
| E5 | Dashboard | Proyek lintas unit | P0 | 5 |
| E5 | Dashboard | Tagihan antar unit | P0 | 5 |
| E6 | KPI | Definisi & periode | P1 | 6 |
| E6 | KPI | Input/verifikasi actual | P1 | 5 |
| E6 | KPI | Skor berbobot | P1 | 4 |
| E7 | Workflow | Request lintas unit | P1 | 8 |
| E7 | Workflow | Opportunity signal | P1 | 5 |
| E8 | Notifikasi | In-app + email queue | P1 | 5 |
| E8 | Audit | Audit viewer + retensi | P1 | 4 |
| E9 | UI | Design system + tema | P0 | 6 |
| E9 | UI | Halaman utama + states | P0 | 10 |
| E9 | UI | Aksesibilitas + responsif | P0 | 4 |
| E10 | Hardening | Load test + tuning | P0 | 5 |
| E10 | Hardening | Backup/restore drill | P0 | 3 |
| E10 | Hardening | Security review + scan | P0 | 5 |
| E10 | Launch | Runbook + training | P0 | 4 |

**Total estimasi:** ±200 person-day untuk cakupan penuh; MVP ±110 person-day.

---

## 3. Risiko dan mitigasi

| # | Risiko | Dampak | Mitigasi |
|---|---|---|---|
| R1 | BU belum siap API | Integrasi tertunda | Mock server + kontrak lebih awal; pilot 1 unit |
| R2 | Identitas tersebar | User/role tidak konsisten | Better Auth untuk user + OIDC/IdP untuk BU; migrasi bertahap |
| R3 | Data BU kotor | Dashboard salah | Rekonsiliasi + status `stale`; jangan auto-koreksi |
| R4 | Scope creep ke fitur BU | Proyek melebar | [Non-tujuan di 01](./01-ruang-lingkup-dan-tujuan.md); change request formal |
| R5 | PostgreSQL 18 volume salah | Data hilang saat recreate | Volume `/var/lib/postgresql`; uji restore |
| R6 | Prisma 7 breaking changes | Waktu setup bertambah | Ikuti generator `prisma-client`, adapter pg, config |
| R7 | SvelteKit/Bun adapter | Deployment tidak stabil | adapter-bun resmi + uji produksi |
| R8 | Satu network Docker | Blast radius besar | Resource limit, least privilege, segmentasi egress |
| R9 | Kinerja reporting | Query lambat | Cache, index, materialized view, read replica |
| R10 | Keamanan/PII | Kebocoran data | RBAC, redaksi log, audit, penetration test |
| R11 | Ketergantungan satu host | Downtime | Backup, monitoring, rencana HA |
| R12 | Tidak ada SLA | Ekspektasi tidak jelas | Sepakati RTO/RPO dan jam dukungan |

---

## 4. Definition of Done

- [ ] Semua modul P0 selesai dan diuji.
- [ ] Semua endpoint memiliki OpenAPI dan contract test.
- [ ] Semua halaman utama memiliki empty/loading/error state.
- [ ] RBAC diuji untuk setiap role.
- [ ] Audit log mencatat aksi sensitif.
- [ ] Tidak ada secret di repo/image.
- [ ] Docker Compose prod berjalan dengan healthcheck.
- [ ] Migrasi dan rollback teruji.
- [ ] Backup + restore teruji.
- [ ] Load test lulus target.
- [ ] Security scan tidak menemukan critical/high.
- [ ] Runbook dan training selesai.
- [ ] UAT Direksi dan admin disetujui.
- [ ] Tidak ada ketergantungan Cloudflare.

---

## 5. Pertanyaan terbuka

1. Apakah Better Auth dipakai sebagai OIDC provider untuk BU, atau perlu IdP korporat/Keycloak?
2. Apakah OIDC untuk BU diperlukan pada fase pertama atau fase kedua?
3. Berapa jumlah pengguna dan unit pada 12 bulan pertama?
4. Di mana host produksi: on-prem, VPS, atau cloud lain?
5. Siapa pemilik domain, TLS, dan DNS?
6. Berapa RTO/RPO yang disepakati?
7. Apakah email keluar memakai SMTP internal atau relay?
8. Apakah audit log perlu retensi lebih dari 1 tahun?
9. Apakah laporan perlu tanda tangan digital?
10. Unit mana yang menjadi pilot pertama?

---

## 6. Change Log

| Versi | Tanggal | Perubahan | Oleh |
|---|---|---|---|
| 1.0 | 2 Desember 2026 | Dokumen perencanaan awal (satu file) | Tim Command Center |
| 1.1 | 2 Desember 2026 | Dipecah menjadi dokumen 00–12 dengan index; ditambah persona, runbook, environment, dan change log | Tim Command Center |

---
