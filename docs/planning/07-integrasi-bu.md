# 07 — Integrasi Business Unit

> Kembali ke [index](./README.md) · [sebelumnya](./06-spesifikasi-api.md) · [berikutnya](./08-frontend-ux.md)

> Panduan langkah-demi-langkah untuk tim BU: [`../api/panduan-api-bu.md`](../api/panduan-api-bu.md).
> Dokumen di bawah menjelaskan keputusan integrasi; panduan tersebut menjelaskan cara
> mengimplementasikannya.

---

## 1. Integrasi Business Unit

### Tingkat kontrak

| Level | Isi | Wajib |
|---|---|---|
| L1 | Read API, pagination, filter, change feed, error standar | Ya, sebelum go-live |
| L2 | Webhook perubahan data | Disarankan |
| L3 | Command endpoint untuk request/opportunity lintas unit | Hanya jika CC menjadi inisiator |

### Sinkronisasi

1. `cc-worker` membaca `sync_cursors` per unit dan stream.
2. Memanggil `GET /v1/changes?since=<cursor>` atau resource dengan `updated_since`.
3. Memvalidasi envelope dan schema.
4. Upsert ke tabel cache dalam transaksi per halaman.
5. Menyimpan cursor baru setelah commit.
6. Mencatat `sync_runs` dan error.
7. Overlap 5 menit dan deduplikasi `(id, updated_at)`.

**Jadwal:**

- Unit aktif: setiap 5 menit untuk change feed.
- Full backfill: mingguan atau manual.
- Rekonsiliasi: harian.
- Health check: setiap menit.

### Webhook

- Endpoint `POST /hooks/bu/{unitCode}`.
- Verifikasi signature `HMAC-SHA256(secret, timestamp + "." + raw_body)`.
- Tolak timestamp di luar ±5 menit.
- Deduplikasi `event_id` selama 7 hari.
- Balas `202` dalam ≤5 detik; proses async.
- Retry dari BU: 1m, 5m, 15m, 1h, 6h, 24h.
- Dead-letter setelah 24 jam; alert ke tim integrasi.

### Command (L3)

- `POST /v1/requests` ke BU tujuan.
- `PATCH /v1/requests/{id}` untuk status.
- `POST /v1/opportunities` untuk sinyal.
- Wajib `Idempotency-Key`, scope `bu.write`, dan `If-Match` untuk PATCH.
- State kanonik di Command Center; BU menyimpan salinan eksekusi.

### Onboarding BU

1. BU mendaftarkan `unit_code`, `app_url` internal, kontak, dan URL OpenAPI.
2. Command Center menerbitkan `client_id`/`client_secret`.
3. BU implementasi L1.
4. Conformance test.
5. Sandbox + data seed.
6. Backfill.
7. Rekonsiliasi awal.
8. Aktivasi.
9. L2/L3 sesuai jadwal.

**Gate:** BU tidak boleh aktif sebelum lulus checklist conformance di `new.md` §10.

---

## 2. Migrasi dari implementasi klien

| Aset klien | Tindakan |
|---|---|
| Aturan bisnis (status, bobot, formula) | Ekstrak ke dokumen + unit test |
| Alur layar dan label | Jadikan acuan UI |
| Skema D1 | Referensi domain; tulis ulang Prisma |
| `_pengujian/` | Adaptasi menjadi acceptance/E2E |
| Data contoh | Seed untuk demo |
| Cloudflare Worker/D1/R2/KV | Dibuang |
| Auth password per unit + HMAC | Diganti **Better Auth** (user) + OAuth2 client credentials (service) |

**Langkah:**

1. Bekukan kode referensi.
2. Petakan entitas D1 → tabel PostgreSQL.
3. Tentukan sumber data awal per BU.
4. Ekspor data (JSON/CSV), bersihkan, deduplikasi.
5. Import ke BU, bukan ke Command Center.
6. Command Center menarik lewat API (backfill).
7. Rekonsiliasi jumlah, total, dan sampel.
8. Hapus data uji.

---
