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
- Login/registrasi memakai endpoint Better Auth (`/api/auth/sign-in/email`, `/api/auth/sign-up/email`) melalui proxy; tampilkan pesan error dari respons Better Auth.
- Mutasi: optimistic update untuk aksi ringan; konfirmasi untuk aksi destruktif.
- Angka: format `id-ID`, mata uang IDR, persentase 2 desimal.
- Tanggal: tampilkan WITA, simpan UTC.
- Aksesibilitas: label, fokus, kontras, `aria-*`.
- Cetak: halaman laporan siap cetak/PDF.

### Data loading

- `+page.server.ts` memanggil `cc-api` melalui API client tipis (`apps/web/src/lib/api.ts`, `fetch`) dengan tipe DTO dari `@cc/contracts` dan cookie sesi.
- Proxy `/api/*` di `src/routes/api/[...path]/+server.ts` meneruskan cookie dan `set-cookie` Better Auth; browser tidak memanggil `cc-api` langsung.
- Jangan memanggil API langsung dari browser untuk data sensitif.
- Gunakan `refreshAll` (SvelteKit 3; pengganti `invalidateAll`) setelah mutasi.
- Tampilkan `stale since` bila data cache unit gagal.

---
