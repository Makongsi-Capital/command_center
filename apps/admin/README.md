# @cc/admin — Command Center Admin

Frontend **cc-web** pada arsitektur Command Center: SvelteKit 3 + Svelte 5, Tailwind CSS 4,
daisyUI 5, Iconify (`@iconify/tailwind4`), dan adapter-bun. Aplikasi ini hanya menyajikan UI dan SSR; data diambil dari
`cc-api` melalui server load. Browser tidak pernah memanggil `cc-api` langsung.

## Menjalankan

```bash
# dari root repositori
bun install
cp .env.example .env
bun run docker:dev
bun run db:migrate
bun run db:seed
bun run dev
```

Buka `http://localhost:5173`. Default `.env` memakai `USE_DEMO_DATA=false`, sehingga halaman
membaca data nyata dari `cc-api` (yang terhubung ke PostgreSQL melalui Prisma). Set
`USE_DEMO_DATA=true` untuk memakai dataset demo tanpa database/API. `DEV_AUTH_BYPASS=true` masih
diperlukan sampai Better Auth diintegrasikan.

## Variabel environment

| Variabel | Fungsi |
|---|---|
| `ORIGIN` | Origin publik admin (dipakai adapter-bun). |
| `API_INTERNAL_URL` | Alamat internal `cc-api`, dipanggil dari server SvelteKit. |
| `USE_DEMO_DATA` | `true` → halaman memakai `src/lib/server/demo.ts` tanpa memanggil API. |
| `DEV_AUTH_BYPASS` | `true` → sesi demo dipakai bila `cc-api` tidak tersedia. **Wajib `false` di produksi.** |

## Struktur

```text
apps/admin/
├── src/
│   ├── app.css                  # Tailwind + tema daisyUI "maw" & "maw-dark"
│   ├── app.html                 # shell HTML, preload font, tema awal
│   ├── env.ts                   # definisi env var untuk $app/env/private
│   ├── hooks.server.ts          # request id + resolusi sesi
│   ├── lib/
│   │   ├── components/          # sidebar, topbar, panel, badge, table, dll.
│   │   ├── icons.ts             # peta nama ikon lucide → kelas @iconify/tailwind4
│   │   ├── nav.ts               # konfigurasi navigasi
│   │   ├── types.ts             # re-export DTO dari @cc/contracts
│   │   ├── server/
│   │   │   ├── api.ts           # apiGet/apiPost + fallback demo
│   │   │   ├── demo.ts          # dataset demo
│   │   │   └── session.ts       # sesi Better Auth + bypass dev
│   │   └── utils/format.ts      # IDR, tanggal WITA, relative time
│   └── routes/
│       ├── api/[...path]/       # proxy /api/* → cc-api (cookie Better Auth)
│       ├── login/
│       └── (app)/               # shell ber-sidebar + seluruh modul
└── static/
```

Konfigurasi SvelteKit (adapter, direktori `.env`) ada di `vite.config.ts` melalui plugin
`sveltekit()`; SvelteKit 3 tidak lagi memakai `svelte.config.js`. Import dari `src/lib` memakai
subpath import `#lib/*` yang dideklarasikan di `package.json`.

## Peta rute

| Rute | Modul |
|---|---|
| `/login` | Login Better Auth + masuk mode demo |
| `/` | Dashboard konsolidasi |
| `/units`, `/units/[code]` | Registry unit + detail integrasi |
| `/people`, `/kpi` | Identitas/role dan KPI |
| `/finance`, `/finance/intercompany`, `/finance/obligations` | Keuangan grup |
| `/projects`, `/projects/[id]` | Project 360 |
| `/requests`, `/requests/[id]` | Workflow lintas unit + timeline |
| `/opportunities` | Sinyal opportunity |
| `/notifications`, `/audit` | Notifikasi dan audit log |
| `/settings/integrations`, `/settings/users`, `/settings/kpi` | Administrasi |

## Integrasi dengan cc-api

- `src/lib/server/api.ts` memanggil `API_INTERNAL_URL` dengan meneruskan cookie sesi dan
  `X-Request-Id`.
- DTO di `src/lib/types.ts` di-re-export dari `@cc/contracts` (`import type`, tanpa runtime Prisma).
- Endpoint yang dipakai: `/v1/units`, `/v1/integrations`, `/v1/group/*`, `/v1/requests`,
  `/v1/opportunities`, `/v1/users`, `/v1/roles`, `/v1/kpi-definitions`, `/v1/kpi-scores`,
  `/v1/audit`, dan `/v1/notifications`. Semua mengikuti envelope `{ data, meta }` dan error
  RFC 9457.
- Proxy `/api/[...path]` mempertahankan semua header `set-cookie` agar sesi Better Auth bekerja
  lewat origin admin.

## Perintah

| Perintah | Fungsi |
|---|---|
| `bun run dev` | Vite dev server (port 5173) |
| `bun run build` | Build adapter-bun (`bun ./build` untuk menjalankan) |
| `bun run check` | `svelte-kit sync` + `svelte-check` |
| `bun run lint` (root) | ESLint |
| `bun run format` (root) | Prettier (write) |
| `bun run format:check` (root) | Prettier check |

## Catatan scaffold

- Registry unit sudah bisa ditulis oleh role `system_admin`: form "Tambah unit" di `/units` dan
  "Ubah unit" di `/units/[code]` memanggil `POST /v1/units` dan `PATCH /v1/units/:code`
  (permission `unit.write`, diaudit). Bila API menolak, pesan error ditampilkan di form.
- Tombol mutasi tulis lain (ubah status/KPI/pengguna, request, ekspor) masih `disabled` sampai
  endpoint tulis dan permission-nya tersedia.
- Aksi backend yang sudah terhubung: form sinkronisasi integrasi
  (`POST /v1/integrations/sync`, membuat `sync_runs` berstatus `QUEUED`), yang menjadi no-op
  berpesan di mode demo; serta mutasi registry unit di atas.
- Autentikasi memakai SSO MAW Group; `/login` mencoba silent auth (`prompt=none`) bila SSO
  terkonfigurasi sebelum menampilkan tombol masuk. `DEV_AUTH_BYPASS` hanya fallback development.
- Tema mengikuti referensi visual klien: sidebar teal gelap, kartu putih, sage, aksen rust.
