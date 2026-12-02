// Laporan pelatihan ke Direksi: kegiatan, manfaat, output, yang didapat, kendala, tindak lanjut, dokumentasi.
// Dibuat di website ATI per pelatihan → "Kirim ke Direksi" → dibaca Direksi di MAW Group (bisa diberi catatan).
const rpL = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const escL = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let siap = false;
export async function pastikanLaporan(env) {
  if (siap) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS pelatihan_laporan (
    pelatihan_id INTEGER PRIMARY KEY REFERENCES pelatihan(id) ON DELETE CASCADE,
    kegiatan TEXT NOT NULL DEFAULT '', manfaat TEXT NOT NULL DEFAULT '', output TEXT NOT NULL DEFAULT '', didapat TEXT NOT NULL DEFAULT '',
    kendala TEXT NOT NULL DEFAULT '', tindak_lanjut TEXT NOT NULL DEFAULT '', dokumentasi TEXT NOT NULL DEFAULT '', biaya INTEGER,
    status TEXT NOT NULL DEFAULT 'DRAF', penyusun TEXT NOT NULL DEFAULT '', dikirim_pada TEXT, dibaca_oleh TEXT NOT NULL DEFAULT '', dibaca_pada TEXT,
    catatan_direksi TEXT NOT NULL DEFAULT '', diubah TEXT NOT NULL DEFAULT (datetime('now')), foto TEXT NOT NULL DEFAULT '')`).run();
  const kol = (await env.DB.prepare('PRAGMA table_info(pelatihan_laporan)').all()).results || [];
  if (!kol.some((k) => k.name === 'foto')) await env.DB.prepare("ALTER TABLE pelatihan_laporan ADD COLUMN foto TEXT NOT NULL DEFAULT ''").run();
  siap = true;
}

export const FIELD = [
  ['kegiatan', 'Kegiatan yang dilakukan', 'Apa saja yang dikerjakan selama pelatihan: materi, praktik, kunjungan, jumlah hari/jam.', true],
  ['manfaat', 'Manfaat kegiatan', 'Manfaat bagi tukang, bagi ATI, dan bagi proyek/unit grup.', true],
  ['output', 'Output / hasil', 'Hasil nyata: jumlah lulus, sertifikat, nilai keahlian naik, produk/praktik yang diselesaikan.', true],
  ['didapat', 'Yang didapat / pembelajaran', 'Pengetahuan atau keterampilan baru, temuan penting, hal yang bisa dipakai di lapangan.', true],
  ['kendala', 'Kendala', 'Hambatan selama pelatihan (boleh kosong).', false],
  ['tindak_lanjut', 'Rekomendasi & tindak lanjut', 'Langkah berikutnya: penugasan, pelatihan lanjutan, usulan ke Direksi (boleh kosong).', false],
];

// Foto dokumentasi: satu tautan per baris (maks 8). Tautan file Google Drive diubah ke gambar pratinjau Drive;
// tautan gambar langsung (https://...jpg/png/webp) dipakai apa adanya. Tautan folder tidak bisa ditampilkan sebagai foto.
export const MAKS_FOTO = 8;
export function idDrive(u) {
  const m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=|thumbnail\?(?:[^#]*&)?id=)([\w-]{20,})/) || String(u).match(/docs\.google\.com\/uc\?(?:[^#]*&)?id=([\w-]{20,})/);
  return m ? m[1] : '';
}
export function daftarFoto(teks) {
  const out = [];
  for (const baris of String(teks || '').split(/\s*[\n,]\s*/)) {
    const u = baris.trim(); if (!/^https:\/\//i.test(u)) continue;
    const id = idDrive(u);
    if (id) out.push({ href: `https://drive.google.com/file/d/${id}/view`, src: `https://drive.google.com/thumbnail?id=${id}&sz=w1200` });
    else if (/\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(u) || /googleusercontent\.com\//i.test(u)) out.push({ href: u, src: u });
    if (out.length >= MAKS_FOTO) break;
  }
  return out;
}
export function galeriFoto(teks, kecil = false) {
  const f = daftarFoto(teks); if (!f.length) return '';
  const w = kecil ? 120 : 170;
  return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(${w}px,1fr));gap:8px;margin:8px 0">${f.map((x) => `<a href="${escL(x.href)}" target="_blank" rel="noopener" style="display:block;aspect-ratio:4/3;border-radius:8px;overflow:hidden;background:#eef0ee;border:1px solid #e2e2e2"><img src="${escL(x.src)}" alt="Foto tidak bisa dimuat — cek akses berbagi Drive" loading="lazy" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;display:block;font-size:11px;color:#8a4b00"></a>`).join('')}</div>`;
}

export async function ambilLaporan(env, id) {
  await pastikanLaporan(env);
  return env.DB.prepare('SELECT * FROM pelatihan_laporan WHERE pelatihan_id = ?').bind(id).first();
}

export async function statistikPeserta(env, id) {
  const r = await env.DB.prepare(`SELECT COUNT(*) AS peserta, COALESCE(SUM(hasil='LULUS'),0) AS lulus, COALESCE(SUM(hasil='REMEDIAL'),0) AS remedial, COALESCE(SUM(hasil='TIDAK LULUS'),0) AS tidak_lulus,
    ROUND(AVG(nilai),1) AS rata, COALESCE(SUM(sertifikat != ''),0) AS sertifikat FROM pelatihan_peserta WHERE pelatihan_id = ?`).bind(id).first();
  return r || { peserta: 0, lulus: 0, remedial: 0, tidak_lulus: 0, rata: null, sertifikat: 0 };
}

export async function simpanLaporan(env, user, id, f) {
  await pastikanLaporan(env);
  const v = (n, max = 3000) => String(f.get(n) ?? '').trim().slice(0, max);
  const kirim = String(f.get('aksi')) === 'kirim';
  const d = Object.fromEntries(FIELD.map(([k]) => [k, v(k)]));
  if (kirim) { const kosong = FIELD.filter(([k, , , wajib]) => wajib && !d[k]).map(([, l]) => l); if (kosong.length) return { ok: false, pesan: `Lengkapi dulu: ${kosong.join(', ')}.` }; }
  let dok = v('dokumentasi', 500); if (dok && !/^https:\/\//i.test(dok)) return { ok: false, pesan: 'Tautan dokumentasi harus diawali https:// (mis. folder Google Drive).' };
  const fotoMentah = String(f.get('foto') ?? '').split(/\s*\n\s*/).map((x) => x.trim()).filter(Boolean);
  const salah = fotoMentah.filter((u) => !daftarFoto(u).length);
  // Tautan yang tidak bisa jadi foto tidak menggagalkan simpan (isi laporan tidak hilang) — dibuang dan diberi tahu.
  const bagus = fotoMentah.filter((u) => daftarFoto(u).length);
  const catatanFoto = (salah.length ? ` ${salah.length} tautan foto diabaikan karena bukan tautan file foto (mis. tautan folder) — pakai drive.google.com/file/d/….` : '')
    + (bagus.length > MAKS_FOTO ? ` Hanya ${MAKS_FOTO} foto pertama yang disimpan.` : '');
  const foto = bagus.slice(0, MAKS_FOTO).join('\n').slice(0, 4000);
  const bRaw = String(f.get('biaya') ?? '').replace(/[^\d]/g, ''); const biaya = bRaw ? Number(bRaw) : null;
  const lama = await ambilLaporan(env, id);
  const status = kirim ? 'DIKIRIM' : (lama?.status && lama.status !== 'DRAF' ? lama.status : 'DRAF');
  await env.DB.prepare(`INSERT INTO pelatihan_laporan (pelatihan_id, kegiatan, manfaat, output, didapat, kendala, tindak_lanjut, dokumentasi, foto, biaya, status, penyusun, dikirim_pada, diubah)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))
    ON CONFLICT(pelatihan_id) DO UPDATE SET kegiatan=excluded.kegiatan, manfaat=excluded.manfaat, output=excluded.output, didapat=excluded.didapat, kendala=excluded.kendala,
      tindak_lanjut=excluded.tindak_lanjut, dokumentasi=excluded.dokumentasi, foto=excluded.foto, biaya=excluded.biaya, status=excluded.status, penyusun=excluded.penyusun,
      dikirim_pada=COALESCE(excluded.dikirim_pada, pelatihan_laporan.dikirim_pada), diubah=datetime('now')`)
    .bind(id, d.kegiatan, d.manfaat, d.output, d.didapat, d.kendala, d.tindak_lanjut, dok, foto, biaya, status, String(user.nama || user.username || '').slice(0, 100), kirim ? new Date().toISOString() : null).run();
  // Dikirim ulang setelah dibaca → kembali menunggu dibaca Direksi.
  if (kirim) await env.DB.prepare("UPDATE pelatihan_laporan SET dibaca_oleh='', dibaca_pada=NULL WHERE pelatihan_id=?").bind(id).run();
  return { ok: true, pesan: (kirim ? 'Laporan terkirim ke Direksi (tampil di MAW Group).' : 'Draf laporan tersimpan.') + catatanFoto };
}

// Kartu di halaman detail pelatihan.
export function kartuLaporan(p, lap, st, ubah) {
  const s = lap?.status || 'DRAF';
  const label = { DRAF: 'Draf — belum dikirim', DIKIRIM: 'Terkirim — menunggu dibaca Direksi', DIBACA: 'Sudah dibaca Direksi' }[s] || s;
  const auto = `<div class="small" style="background:#f4f6f5;border-radius:8px;padding:10px 12px;margin:8px 0 12px">Data otomatis dari peserta: <b>${st.peserta}</b> peserta · <b>${st.lulus}</b> lulus${st.remedial ? ` · ${st.remedial} remedial` : ''}${st.tidak_lulus ? ` · ${st.tidak_lulus} tidak lulus` : ''}${st.rata != null ? ` · rata-rata nilai <b>${st.rata}</b>` : ''}${st.sertifikat ? ` · ${st.sertifikat} sertifikat` : ''}</div>`;
  const tanggapan = lap?.catatan_direksi || lap?.dibaca_oleh ? `<div class="alert ok" style="margin:8px 0"><b>Tanggapan Direksi</b>${lap.dibaca_oleh ? ` — ${escL(lap.dibaca_oleh)}` : ''}${lap.dibaca_pada ? `, ${escL(String(lap.dibaca_pada).slice(0, 10))}` : ''}<br>${escL(lap.catatan_direksi || 'Sudah dibaca.')}</div>` : '';
  const isi = FIELD.map(([k, l, h, w]) => ubah
    ? `<div class="f"><label>${l}${w ? ' *' : ''}</label><textarea name="${k}" rows="3" maxlength="3000" placeholder="${escL(h)}">${escL(lap?.[k] || '')}</textarea></div>`
    : (lap?.[k] ? `<h4 style="margin:12px 0 4px">${l}</h4><p class="small" style="white-space:pre-wrap;margin:0">${escL(lap[k])}</p>` : '')).join('');
  const lain = ubah
    ? `<div class="two"><div class="f"><label>Tautan dokumentasi (foto/daftar hadir di Google Drive)</label><input name="dokumentasi" type="url" maxlength="500" placeholder="https://drive.google.com/..." value="${escL(lap?.dokumentasi || '')}"></div>
       <div class="f"><label>Biaya pelatihan (Rp, boleh kosong)</label><input name="biaya" inputmode="numeric" value="${lap?.biaya != null ? escL(lap.biaya) : ''}"></div></div>
       <div class="f"><label>Foto dokumentasi — tampil di laporan (maks ${MAKS_FOTO}, satu tautan per baris)</label><textarea name="foto" rows="3" maxlength="4000" placeholder="https://drive.google.com/file/d/.../view">${escL(lap?.foto || '')}</textarea>
       <div class="small muted">Di Google Drive: klik kanan foto → Bagikan → Akses umum “Siapa saja yang memiliki link” → Salin link. Tempel per foto, bukan link folder.</div></div>${galeriFoto(lap?.foto, true)}`
    : `${galeriFoto(lap?.foto)}${lap?.dokumentasi ? `<p class="small"><a href="${escL(lap.dokumentasi)}" target="_blank" rel="noopener">Buka dokumentasi</a></p>` : ''}${lap?.biaya != null ? `<p class="small">Biaya: ${rpL(lap.biaya)}</p>` : ''}`;
  return `<div class="card" id="laporan" style="margin-top:16px"><h3>Laporan ke Direksi <span class="pill ${s === 'DIBACA' ? 'selesai' : s === 'DIKIRIM' ? 'berjalan' : 'rencana'}">${escL(label)}</span></h3>
    <p class="small muted">Diisi setelah pelatihan: apa yang dilakukan, manfaat, output, dan yang didapat. Setelah dikirim, laporan tampil di MAW Group untuk Direksi.${lap?.dikirim_pada ? ` Terakhir dikirim ${escL(String(lap.dikirim_pada).slice(0, 10))} oleh ${escL(lap.penyusun)}.` : ''}</p>
    ${tanggapan}${auto}
    ${ubah ? `<form method="post" action="/ati/pelatihan/${p.id}/laporan">${isi}${lain}
      <div class="row" style="gap:8px;margin-top:8px"><button class="btn sm sec" name="aksi" value="simpan">Simpan draf</button><button class="btn sm" name="aksi" value="kirim">${s === 'DRAF' ? 'Kirim ke Direksi' : 'Kirim ulang ke Direksi'}</button>${lap ? `<a class="btn sm sec" href="/ati/pelatihan/${p.id}/laporan/cetak" target="_blank" rel="noopener">Cetak / PDF</a>` : ''}</div></form>`
    : `${isi || '<p class="small muted">Belum ada laporan.</p>'}${lain}${lap ? `<p><a class="btn sm sec" href="/ati/pelatihan/${p.id}/laporan/cetak" target="_blank" rel="noopener">Cetak / PDF</a></p>` : ''}`}</div>`;
}

// Halaman siap cetak — dipakai juga oleh MAW Group (data dikirim lewat ringkasan).
export function htmlCetakLaporan(L) {
  const bagian = FIELD.map(([k, l]) => (L[k] ? `<h2>${l}</h2><p>${escL(L[k])}</p>` : '')).join('');
  const peserta = (L.daftarPeserta || []).length ? `<h2>Peserta</h2><table><tr><th>Nama</th><th>ID ATI</th><th>Hasil</th><th class="n">Nilai</th><th>Sertifikat</th></tr>${L.daftarPeserta.map((x) => `<tr><td>${escL(x.nama)}</td><td>${escL(x.ati_id || '')}</td><td>${escL(x.hasil)}</td><td class="n">${x.nilai ?? '—'}</td><td>${escL(x.sertifikat || '')}</td></tr>`).join('')}</table>` : '';
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laporan Pelatihan — ${escL(L.nama)}</title>
<style>*{box-sizing:border-box}body{font:13.5px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1a1a1a;background:#f2f2ef;margin:0;padding:20px}.doc{background:#fff;max-width:820px;margin:auto;padding:40px 44px;border-radius:10px}
h1{margin:0 0 4px;font-size:22px;color:#17323C}h2{font-size:14.5px;color:#17323C;margin:22px 0 6px;border-bottom:2px solid #17323C;padding-bottom:3px}p{margin:0;white-space:pre-wrap}.m{color:#666;font-size:12.5px}
.k{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}.k div{border:1px solid #e2e2e2;border-radius:8px;padding:8px 10px}.k b{display:block;font-size:18px;color:#17323C}
table{width:100%;border-collapse:collapse;margin-top:4px}th,td{padding:5px 8px;border-bottom:1px solid #e2e2e2;text-align:left}th{background:#f4f5f3;font-size:11px;text-transform:uppercase}.n{text-align:right}
.ttd{display:flex;justify-content:space-between;margin-top:42px}.ttd div{text-align:center;min-width:200px}.ttd .g{height:64px}.dir{background:#f4f6f5;border-left:3px solid #2F6B5E;padding:10px 12px;border-radius:6px;margin-top:16px}
.bar{max-width:820px;margin:0 auto 12px;display:flex;justify-content:flex-end}.bar button{font:inherit;background:#17323C;color:#fff;border:0;border-radius:8px;padding:9px 14px;cursor:pointer}
@media print{body{background:#fff;padding:0}.doc a[target]{break-inside:avoid}.doc{padding:16px}.bar{display:none}}@media(max-width:700px){.doc{padding:20px}.k{grid-template-columns:1fr 1fr}}</style></head><body>
<div class="bar"><button onclick="window.print()">Cetak / Simpan PDF</button></div><div class="doc">
<div class="m">Akademi Tukang Indonesia · MAW Group · Laporan kepada Direksi</div><h1>Laporan Pelatihan: ${escL(L.nama)}</h1>
<div class="m">${escL(L.skill || 'Umum')} · ${escL(L.mulai || '-')} s.d. ${escL(L.selesai || '-')} · Instruktur ${escL(L.instruktur || '-')} · ${escL(L.lokasi || '-')}</div>
<div class="k"><div><span class="m">Peserta</span><b>${L.peserta ?? 0}</b></div><div><span class="m">Lulus</span><b>${L.lulus ?? 0}</b></div><div><span class="m">Rata-rata nilai</span><b>${L.rata ?? '—'}</b></div><div><span class="m">Biaya</span><b style="font-size:15px">${L.biaya != null ? rpL(L.biaya) : '—'}</b></div></div>
${bagian}${peserta}${L.foto || L.dokumentasi ? `<h2>Dokumentasi</h2>${galeriFoto(L.foto)}${L.dokumentasi ? `<p class="m">Folder lengkap: <a href="${escL(L.dokumentasi)}">${escL(L.dokumentasi)}</a></p>` : ''}` : ''}
${L.catatan_direksi ? `<div class="dir"><b>Tanggapan Direksi</b>${L.dibaca_oleh ? ` — ${escL(L.dibaca_oleh)}` : ''}<br>${escL(L.catatan_direksi)}</div>` : ''}
<div class="ttd"><div>Disusun oleh<div class="g"></div>${escL(L.penyusun || '( ................................ )')}</div><div>Mengetahui, Direksi<div class="g"></div>( ................................ )</div></div>
<p class="m" style="margin-top:22px">Dikirim ${escL(String(L.dikirim_pada || '').slice(0, 10) || '-')} · dibuat otomatis oleh sistem ATI.</p></div></body></html>`;
}

export async function dataLengkap(env, id) {
  const p = await env.DB.prepare('SELECT * FROM pelatihan WHERE id = ?').bind(id).first();
  if (!p) return null;
  const lap = (await ambilLaporan(env, id)) || {};
  const st = await statistikPeserta(env, id);
  const daftarPeserta = (await env.DB.prepare('SELECT t.nama, t.ati_id, x.hasil, x.nilai, x.sertifikat FROM pelatihan_peserta x JOIN tukang t ON t.id = x.tukang_id WHERE x.pelatihan_id = ? ORDER BY t.nama').bind(id).all()).results || [];
  return { ...p, ...lap, id: p.id, ...st, daftarPeserta, status_laporan: lap.status || 'DRAF', status: p.status };
}

// Untuk MAW Group: laporan yang sudah dikirim (terbaru dulu).
export async function laporanUntukMaw(env) {
  await pastikanLaporan(env);
  const ids = (await env.DB.prepare("SELECT pelatihan_id FROM pelatihan_laporan WHERE status IN ('DIKIRIM','DIBACA') ORDER BY dikirim_pada DESC LIMIT 30").all()).results || [];
  const out = [];
  for (const r of ids) { const d = await dataLengkap(env, r.pelatihan_id); if (d) out.push(d); }
  return out;
}

export async function tanggapiDireksi(env, b) {
  await pastikanLaporan(env);
  const id = Number(b.id);
  const lap = await ambilLaporan(env, id);
  if (!lap || lap.status === 'DRAF') return { ok: false, message: 'Laporan tidak ditemukan atau belum dikirim.' };
  await env.DB.prepare("UPDATE pelatihan_laporan SET status='DIBACA', dibaca_oleh=?, dibaca_pada=datetime('now'), catatan_direksi=? WHERE pelatihan_id=?")
    .bind(String(b.oleh || 'Direksi').slice(0, 100), String(b.catatan || '').slice(0, 2000), id).run();
  return { ok: true };
}
