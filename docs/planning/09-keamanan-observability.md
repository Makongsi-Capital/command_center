# 09 — Keamanan & Observability

> Kembali ke [index](./README.md) · [sebelumnya](./08-frontend-ux.md) · [berikutnya](./10-qa-testing.md)

---

## 1. Keamanan

| Area | Kontrol |
|---|---|
| Password | Dikelola **Better Auth** (algoritma default dapat dikonfigurasi); minimum panjang diatur di config |
| Sesi | Dikelola **Better Auth**: cookie HttpOnly, Secure, SameSite, `expiresIn`/`updateAge` |
| 2FA | Plugin Better Auth; wajib untuk `system_admin` bila diaktifkan |
| CSRF | Better Auth `trustedOrigins` + SameSite + origin check di SvelteKit |
| Verifikasi email | Better Auth; dapat diwajibkan sebelum akses |
| Otorisasi | Permission per aksi + scope unit; default deny |
| Service auth | OAuth2 client credentials; JWT 15 menit; scope minimum |
| Secret | Docker secret/secret manager; rotasi 90 hari |
| Rate limit | Better Auth rate limit untuk auth + rate limit aplikasi 120 req/menit per client |
| Audit | Hook Better Auth + audit log Command Center; login, akses, perubahan data, integrasi |
| PII | Minimalkan; redaksi log; akses berbasis role |
| Transport | TLS di reverse proxy; HTTP hanya di `maw-internal` |
| Container | Non-root, read-only root filesystem bila memungkinkan, image scan |
| Dependency | `bun audit`, pin versi, review pembaruan |

**Threat model ringkas:**

- Pencurian sesi → cookie HttpOnly, Better Auth session revocation, deteksi user-agent/IP anomali.
- SSRF dari frontend → proxy path allowlist, bukan target bebas.
- Akses lintas unit → validasi `unit_code` di setiap request.
- Replay webhook → signature + timestamp + dedupe.
- SQL injection → Prisma parameterized query; tidak ada raw SQL tanpa binding.
- Kebocoran PII di log → redaksi otomatis.

---

## 2. Observability

| Sinyal | Alat | Ambang alert |
|---|---|---|
| Log | Pino → Loki/ELK | Error rate > 1% selama 5 menit |
| Metrik | prom-client → Prometheus | p95 latency > 1 s |
| Tracing | OpenTelemetry → Tempo/Jaeger | Trace error pada integrasi |
| Health | `/v1/health`, `/v1/health/ready` | Gagal 3× berturut |
| Sync | `sync_runs` + metrik | Tidak ada sync sukses > 15 menit |
| Queue | pg-boss | Job gagal > 10 dalam 10 menit |
| Database | `pg_stat_statements`, exporter | Koneksi > 80%, disk > 80% |
| Backup | Job backup | Backup gagal atau > 24 jam |

**Dashboard minimum:**

- Grup: unit aktif, sync terakhir, error rate, latency.
- Per unit: status, stale age, error terakhir.
- Database: koneksi, query lambat, ukuran.
- Queue: depth, retry, dead-letter.

---
