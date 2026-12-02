# Login dari Sipatuo ke website unit (SSO)

Sipatuo adalah pintu login grup. Pekerjaan tetap dilakukan di website masing-masing unit (KENDALI, TAJAMA Workspace, Bangun Nusa, dst.).
Akun dan role **tetap diatur di website unit**; Sipatuo hanya membuktikan siapa yang masuk. Akun dicocokkan lewat **username yang sama**.

## Alur

1. User login di Sipatuo → klik **Masuk** pada kartu unit.
2. Sipatuo memeriksa user punya akses ke unit itu, lalu membuat **tiket** bertanda tangan (berlaku 60 detik, sekali pakai).
3. Browser diarahkan ke `https://<website-unit>/sso?t=<tiket>`.
4. Website unit memverifikasi tiket (`docs/sso-verify.js`), mencari akun aktif dengan username yang sama, membuat sesi seperti login biasa, lalu membuka beranda.
5. Bila username tidak ditemukan / nonaktif → tampilkan pesan "Akun <username> belum ada di <unit>, hubungi admin" (jangan membuat akun otomatis).

## Kunci rahasia (per unit)

| Unit | Secret di Worker **sipatuo** | Secret di Worker unit |
| --- | --- | --- |
| Natara (KENDALI) | `SSO_NK` | `SSO_SECRET` |
| TAJAMA Workspace | `SSO_TJM` | `SSO_SECRET` |
| Bangun Nusa | `SSO_BN` | `SSO_SECRET` |
| DAARP | `SSO_DAARP` | `SSO_SECRET` |
| ATI | `SSO_ATI` | `SSO_SECRET` |

Isi kedua secret dengan nilai acak yang **sama** (minimal 32 karakter, mis. dari password manager). Kunci tiap unit berbeda, jadi bocornya satu kunci tidak membuka unit lain.
Atur di Cloudflare → Worker → Settings → Variables and Secrets → Add → tipe **Secret**.

## Tiket

`<payload>.<signature>` — keduanya base64url.

```json
{ "v": 1, "iss": "sipatuo", "aud": "NK", "sub": "username", "name": "Nama Lengkap", "iat": 1795000000, "exp": 1795000060, "jti": "32 hex acak" }
```

`signature = HMAC-SHA256(SSO_SECRET, payload)`.

## Yang dipasang di website unit

1. Salin `docs/sso-verify.js`.
2. Tambah tabel pemakaian tiket (contoh D1):
   ```sql
   CREATE TABLE IF NOT EXISTS sso_tiket_terpakai (jti TEXT PRIMARY KEY, exp INTEGER NOT NULL);
   ```
3. Tambah rute `GET /sso`:
   - `verifikasiTiketSipatuo(t, env.SSO_SECRET, '<KODE UNIT>')`
   - `INSERT INTO sso_tiket_terpakai (jti, exp)` — bila gagal karena sudah ada → tolak (tiket dipakai ulang).
   - cari user aktif `WHERE lower(username) = lower(?)`
   - buat sesi dengan fungsi login yang sudah ada, catat di audit log `login_sso`
   - redirect ke beranda, header `Referrer-Policy: no-referrer`
4. Hapus baris `sso_tiket_terpakai` yang `exp` sudah lewat (cron harian).
5. Opsional: tombol "Kembali ke Sipatuo" di menu, menuju `https://maw-group.natarakonstruksi.workers.dev/portal`.

Login biasa (username + password) di website unit tetap berjalan seperti sekarang.
