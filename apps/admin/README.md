# @cc/admin — Command Center Admin

Frontend **cc-web** pada arsitektur Command Center: SvelteKit 2 + Svelte 5, Tailwind CSS 4,
daisyUI 5, Iconify, dan adapter-node. Aplikasi ini hanya menyajikan UI dan SSR; data diambil dari
`cc-api` melalui server load. Browser tidak pernah memanggil `cc-api` langsung.

## Menjalankan

```bash
# dari root repositori
cp .env.example .env
bun install
bun run dev
```

Buka `http://localhost:5173`.

Selama `cc-api` belum berjalan, `.env` default memakai `USE_DEMO_DATA=true` dan
`DEV_AUTH_BYPASS=true` sehingga seluruh halaman dapat ditinjau dengan dataset demo. Matikan kedua
flag tersebut sebelum menguji integrasi nyata.

## Variabel environment

| Variabel | Fungsi |
|---|---|
| `ORIGIN` | Origin publik admin (dipakai adapter-node). |
| `API_INTERNAL_URL` | Alamat internal `cc-api`, dipanggil dari server SvelteKit. |
| `USE_DEMO_DATA` | `true` → halaman memakai `src/lib/server/demo.ts` tanpa memanggil API. |
| `DEV_AUTH_BYPASS` | `true` → sesi demo dipakai bila `cc-api` tidak tersedia. **Wajib `false` di produksi.** |

## Struktur

```text
apps/admin/
├── src/
│   ├── app.css                  # Tailwind + tema daisyUI "maw" & "maw-dark"
│   ├── app.html                 # shell HTML, preload font, tema awal
│   ├── hooks.server.ts          # request id + resolusi sesi
│   ├── lib/
│   │   ├── components/          # sidebar, topbar, panel, badge, table, dll.
│   │   ├── nav.ts               # konfigurasi navigasi
│   │   ├── types.ts             # DTO sementara (nanti pindah ke @cc/contracts)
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
- Endpoint yang diharapkan mengikuti `docs/planning/06-spesifikasi-api.md`
  (envelope `{ data, meta }`, error RFC 9457).
- Saat `packages/contracts` tersedia, ganti DTO di `src/lib/types.ts` dengan `import type` dari
  `@cc/contracts`.
- Proxy `/api/[...path]` mempertahankan semua header `set-cookie` agar sesi Better Auth bekerja
  lewat origin admin.

## Perintah

| Perintah | Fungsi |
|---|---|
| `bun run dev` | Vite dev server (port 5173) |
| `bun run build` | Build adapter-node |
| `bun run check` | `svelte-kit sync` + `svelte-check` |
| `bun run lint` (root) | Biome check |

## Catatan scaffold

- Tombol mutasi (tambah unit, ubah status, ekspor) sengaja `disabled` sampai `cc-api` tersedia.
- Satu-satunya aksi backend yang sudah terhubung adalah form sinkronisasi integrasi
  (`POST /v1/integrations/sync`), yang otomatis menjadi no-op berpesan di mode demo.
- Tema mengikuti referensi visual klien: sidebar teal gelap, kartu putih, sage, aksen rust.
