# TAJAMA Workspace

- `/` — halaman umum (tentang TAJAMA, formulir kerja sama perusahaan, pendaftaran mitra/vendor, cek status tiket)
- `/app/` — sistem internal (login per pengguna, alur peluang → penawaran → pekerjaan → keuangan)

Cloudflare Worker + D1 + Workers KV. Deploy otomatis dari GitHub (Workers Builds) dengan perintah:

```
npx wrangler d1 migrations apply tajama-db --remote && npx wrangler deploy
```

Struktur:
- `src/index.js` — API & routing
- `public/` — halaman umum (`index.html`, `assets/`) dan aplikasi internal (`app/`)
- `migrations/` — skema database (ditambah file baru bila struktur berubah, tidak pernah mengubah file lama)
- `src/static.js` — salinan `public/` untuk mode unggah-manual; dibuat ulang dengan `node build-static.mjs`
- `tests/e2e.mjs` — uji alur end-to-end (`BASE=http://localhost:8787 node tests/e2e.mjs`)
