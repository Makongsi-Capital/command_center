# 08 — Frontend & UX

> Kembali ke [index](./README.md) · [sebelumnya](./07-integrasi-bu.md) · [berikutnya](./09-keamanan-observability.md)

---

## 1. Frontend SvelteKit

### Peta rute

| Rute | Isi |
|---|---|
| `/login` | Login |
| `/` | Dashboard grup |
| `/units` | Daftar unit + status integrasi |
| `/units/[code]` | Detail unit |
| `/finance` | Keuangan grup |
| `/finance/intercompany` | Tagihan antar unit |
| `/finance/obligations` | Kewajiban |
| `/projects` | Proyek lintas unit |
| `/projects/[id]` | Project 360 |
| `/opportunities` | Pipeline/sinyal |
| `/requests` | Request lintas unit |
| `/requests/[id]` | Detail + timeline |
| `/kpi` | KPI periodik |
| `/people` | Pengguna, role, posisi |
| `/audit` | Audit log |
| `/notifications` | Notifikasi |
| `/settings/integrations` | Client, unit, sinkronisasi |
| `/settings/kpi` | Definisi KPI |
| `/settings/users` | Admin pengguna |

### Pola UI

- Layout: sidebar + topbar, responsif, keyboard navigable.
- Tema daisyUI kustom (warna MAW, light/dark).
- Ikon Iconify konsisten.
- Tabel: filter, sort, pagination cursor, empty state, error state, skeleton.
- Form: SvelteKit form actions, validasi server, pesan error per field.
- Mutasi: optimistic update untuk aksi ringan; konfirmasi untuk aksi destruktif.
- Angka: format `id-ID`, mata uang IDR, persentase 2 desimal.
- Tanggal: tampilkan WITA, simpan UTC.
- Aksesibilitas: label, fokus, kontras, `aria-*`.
- Cetak: halaman laporan siap cetak/PDF.

### Data loading

- `+page.server.ts` memanggil `cc-api` melalui Eden Treaty dengan cookie sesi.
- Jangan memanggil API langsung dari browser untuk data sensitif.
- Gunakan `invalidateAll` setelah mutasi.
- Tampilkan `stale since` bila data cache unit gagal.

---
