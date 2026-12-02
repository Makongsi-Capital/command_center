# Sambungan website unit ↔ Bangun Nusa

Dipakai oleh KENDALI (Natara), TAJAMA Workspace, dan website ATI untuk mengirim order material ke Bangun Nusa
dan menerima kabar statusnya.

## Kunci

Satu kunci rahasia per unit, sama di kedua sisi:

| Unit | Secret di Bangun Nusa | Secret di website unit |
| --- | --- | --- |
| Natara (KENDALI) | `KUNCI_NK` | `BANGUN_NUSA_KEY` |
| TAJAMA Workspace | `KUNCI_TJM` | `BANGUN_NUSA_KEY` |
| ATI | `KUNCI_ATI` | `BANGUN_NUSA_KEY` |

Isi kunci: acak minimal 32 karakter. Jangan dikirim lewat chat/email; ketik langsung di Cloudflare.

## Tanda tangan (dua arah)

```
x-bn-unit: NK | TJM | ATI   (dari unit)   ·   BN   (dari Bangun Nusa)
x-bn-ts:   detik Unix saat ini
x-bn-sig:  hex( HMAC-SHA256( kunci, ts + "." + body ) )
content-type: application/json
```

Ditolak bila beda waktu lebih dari 5 menit atau tanda tangan tidak cocok (HTTP 401).

## Unit → Bangun Nusa (semua POST, body JSON)

| Endpoint | Isi | Hasil |
| --- | --- | --- |
| `/api/unit/katalog` | `{}` | `{ ok, materials:[{kode,nama,kategori,satuan,harga_jual,stok}] }` |
| `/api/unit/order` | lihat di bawah | status order (201). Ref yang sama dikirim ulang → `ulang:true`, tidak dobel |
| `/api/unit/order/status` | `{ ref }` | status order |
| `/api/unit/order/nego` | `{ ref, aksi: setuju / tawar / batal, catatan, oleh, items?:[{item_id, harga}] }` | jawaban atas penawaran harga (hanya saat status `nego`) |
| `/api/unit/order/batal` | `{ ref, alasan }` | hanya bila belum ada pengiriman (409 bila sudah) |
| `/api/unit/order/terima` | `{ ref, surat_jalan, penerima, catatan, items?:[{item_id, qty_diterima}] }` | tombol **Diterima**; tanpa `items` = semua sesuai kiriman |

Order baru:

```json
{
  "ref": "PR-MAT-2026-0012",
  "proyek": "Kayana Royal Park",
  "alamat_kirim": "Jl. ... Palopo",
  "tgl_dibutuhkan": "2026-11-25",
  "pemesan": { "nama": "Site Manager A", "kontak": "0812..." },
  "catatan": "Antar pagi",
  "cara_bayar": "per_order",
  "items": [ { "kode": "SMN-50", "qty": 120, "harga": 60000, "spesifikasi": "Tonasa PCC" }, { "nama": "Cat tembok putih", "satuan": "pail", "qty": 5 } ]
}
```

`kode` dicocokkan ke katalog; bila kosong dicocokkan lewat nama persis. `harga` = harga satuan yang diminta unit (0/kosong = ikut katalog). Bila Bangun Nusa memberi harga berbeda,
order berstatus `nego` dan unit menjawab lewat `/api/unit/order/nego`: `setuju` → order lanjut (diterima/sebagian),
`tawar` → harga diminta diganti dan order kembali `masuk` untuk diputuskan ulang, `batal` → dibatalkan.
Barang yang tidak ada di katalog tetap masuk,
lalu Bangun Nusa memetakannya atau tidak menyanggupinya.

## Bangun Nusa → unit

`POST {alamat website unit}/api/bangun-nusa/status`, ditandatangani dengan `x-bn-unit: BN`. Jawab HTTP 2xx bila diterima;
selain itu Bangun Nusa mencoba ulang tiap 15 menit (maks. 10 kali). Bisa datang lebih dari sekali — perlakukan sebagai
"status terbaru order `ref`".

```json
{
  "v": 1, "jenis": "sebagian", "pesan": "Order diterima sebagian: semen tinggal 100 sak",
  "ref": "PR-MAT-2026-0012", "nomor": "001/ORD-BN/XI/2026",
  "status": "sebagian", "label": "Diterima sebagian", "keterangan": "...", "nilai_diterima": 0,
  "items": [ { "item_id": 1, "kode": "SMN-50", "nama": "...", "satuan": "sak", "harga_satuan": 65000, "harga_diminta": 60000, "harga_tawar": 65000, "spesifikasi": "Tonasa PCC",
               "qty_diminta": 120, "qty_disanggupi": 100, "qty_dikirim": 0, "qty_diterima": 0, "keterangan": "" } ],
  "pengiriman": [ { "surat_jalan": "001/SJ-BN/XI/2026", "status": "sampai", "pengantar": "...", "kendaraan": "...",
                    "perkiraan_tiba": "2026-11-21", "items": [ { "item_id": 1, "qty": 60, "qty_diterima": null } ] } ]
}
```

`jenis`: `nego`, `diterima`, `sebagian`, `ditolak`, `disiapkan`, `dikirim`, `sampai`, `selesai`, `ada_selisih`, `dibatalkan`.
Status order: `masuk` → (`nego` ⇄ `masuk`) → `diterima` / `sebagian` / `ditolak` / `dibatalkan` → `selesai` / `ada_selisih`.
Status pengiriman: `disiapkan` → `dikirim` → `sampai` → `diterima`.

Saat menerima `jenis: "sampai"`, website unit menampilkan tombol **Diterima** pada surat jalan itu ke pemesan.
