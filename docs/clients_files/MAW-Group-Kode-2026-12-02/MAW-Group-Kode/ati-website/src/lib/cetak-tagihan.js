// Invoice & kwitansi tagihan antar unit MAW Group — halaman siap cetak / simpan PDF.
// File ini identik di Bangun Nusa, ATI, Ruaka Studio, dan TAJAMA (dan disalin ke KENDALI).
const escC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rpC = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const tglC = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? `${Number(m[3])} ${BLN[Number(m[2]) - 1]} ${m[1]}` : '-'; };
const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
export function terbilang(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  if (n < 12) return SATUAN[n];
  if (n < 20) return terbilang(n - 10) + ' belas';
  if (n < 100) return terbilang(Math.floor(n / 10)) + ' puluh' + (n % 10 ? ' ' + terbilang(n % 10) : '');
  if (n < 200) return 'seratus' + (n - 100 ? ' ' + terbilang(n - 100) : '');
  if (n < 1000) return terbilang(Math.floor(n / 100)) + ' ratus' + (n % 100 ? ' ' + terbilang(n % 100) : '');
  if (n < 2000) return 'seribu' + (n - 1000 ? ' ' + terbilang(n - 1000) : '');
  if (n < 1e6) return terbilang(Math.floor(n / 1000)) + ' ribu' + (n % 1000 ? ' ' + terbilang(n % 1000) : '');
  if (n < 1e9) return terbilang(Math.floor(n / 1e6)) + ' juta' + (n % 1e6 ? ' ' + terbilang(n % 1e6) : '');
  if (n < 1e12) return terbilang(Math.floor(n / 1e9)) + ' miliar' + (n % 1e9 ? ' ' + terbilang(n % 1e9) : '');
  return terbilang(Math.floor(n / 1e12)) + ' triliun' + (n % 1e12 ? ' ' + terbilang(n % 1e12) : '');
}
const kapital = (s) => s.replace(/(^|\s)\S/g, (c) => c.toUpperCase());

// t: { nomor, dari, ke, tanggal, judul, ref, keterangan, nominal, jatuhTempo, rekening, status,
//      bayarTanggal, bayarNominal, rekeningAsal, logo }  — kwitansi bila status Dibayar.
export function htmlCetakTagihan(t) {
  const lunas = /^dibayar$/i.test(String(t.status || ''));
  const judulDok = lunas ? 'KWITANSI' : 'INVOICE';
  const nominal = lunas ? (t.bayarNominal || t.nominal) : t.nominal;
  const batal = /batal/i.test(String(t.status || ''));
  const isi = lunas
    ? `<p class="lead">Telah diterima dari <b>${escC(t.ke)}</b> uang sejumlah</p>
       <div class="besar">${rpC(nominal)}</div><p class="tb"><i>${escC(kapital(terbilang(nominal)))} rupiah</i></p>
       <p>Untuk pembayaran <b>${escC(t.judul)}</b>${t.ref ? ` (ref. ${escC(t.ref)})` : ''} sesuai tagihan ${escC(t.nomor)}.</p>
       <table class="kv"><tr><td>Tanggal bayar</td><td>${tglC(t.bayarTanggal)}</td></tr>${t.rekeningAsal ? `<tr><td>Dari rekening</td><td>${escC(t.rekeningAsal)}</td></tr>` : ''}${t.rekening ? `<tr><td>Ke rekening</td><td>${escC(t.rekening)}</td></tr>` : ''}</table>`
    : `<table class="kv"><tr><td>Kepada</td><td><b>${escC(t.ke)}</b></td></tr><tr><td>Tanggal</td><td>${tglC(t.tanggal)}</td></tr><tr><td>Jatuh tempo</td><td>${t.jatuhTempo ? tglC(t.jatuhTempo) : '-'}</td></tr>${t.ref ? `<tr><td>Referensi</td><td>${escC(t.ref)}</td></tr>` : ''}</table>
       <table class="it"><tr><th>Uraian</th><th class="r">Jumlah</th></tr><tr><td><b>${escC(t.judul)}</b>${t.keterangan ? `<div class="m">${escC(t.keterangan)}</div>` : ''}</td><td class="r">${rpC(nominal)}</td></tr>
       <tr class="tot"><td>Total</td><td class="r">${rpC(nominal)}</td></tr></table>
       <p class="tb">Terbilang: <i>${escC(kapital(terbilang(nominal)))} rupiah</i></p>
       <div class="rek"><b>Pembayaran ditransfer ke:</b><br>${t.rekening ? escC(t.rekening) : '<span class="m">Rekening belum diisi unit penagih — hubungi unit penagih.</span>'}<br><span class="m">Bayar lewat menu Keuangan dengan melampirkan bukti transfer.</span></div>`;
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${judulDok} ${escC(t.nomor)}</title>
<style>*{box-sizing:border-box}body{font:14px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1a1a1a;background:#f2f2ef;margin:0;padding:24px}
.doc{background:#fff;max-width:780px;margin:auto;padding:44px 48px;border-radius:10px;box-shadow:0 2px 14px #0001;position:relative}
.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #17323C;padding-bottom:16px;margin-bottom:22px;gap:16px}
.hd h1{margin:0;font-size:26px;letter-spacing:.12em;color:#17323C}.hd .no{color:#555;font-size:13px;margin-top:4px}.hd .dari{text-align:right}.hd .dari b{font-size:16px;display:block}.hd img{max-height:54px;max-width:160px;display:block;margin-left:auto;margin-bottom:6px}
.kv{border-collapse:collapse;margin:8px 0 18px}.kv td{padding:4px 14px 4px 0;vertical-align:top}.kv td:first-child{color:#666;width:140px}
.it{width:100%;border-collapse:collapse;margin:10px 0}.it th,.it td{border-bottom:1px solid #ddd;padding:10px 8px;text-align:left}.it th{background:#f4f5f3;font-size:12px;text-transform:uppercase;letter-spacing:.05em}.r{text-align:right!important;white-space:nowrap}.tot td{font-weight:700;border-bottom:2px solid #17323C}
.m{color:#666;font-size:12.5px}.tb{color:#333}.rek{background:#f4f6f5;border-left:3px solid #2F6B5E;padding:12px 14px;border-radius:6px;margin-top:16px}
.lead{margin:4px 0}.besar{font-size:30px;font-weight:800;color:#17323C;margin:6px 0}
.ttd{display:flex;justify-content:flex-end;margin-top:46px}.ttd div{text-align:center;min-width:200px}.ttd .g{height:70px}
.st{position:absolute;top:270px;right:56px;transform:rotate(-12deg);border:3px solid;border-radius:8px;padding:4px 14px;font-weight:800;letter-spacing:.1em;font-size:20px;opacity:.75}
.st.ok{color:#2F6B5E}.st.x{color:#A4372A}.bar{max-width:780px;margin:0 auto 14px;display:flex;justify-content:flex-end;gap:8px}
.bar button{font:inherit;background:#17323C;color:#fff;border:0;border-radius:8px;padding:9px 16px;cursor:pointer}
@media print{body{background:#fff;padding:0}.doc{box-shadow:none;border-radius:0;padding:24px}.bar{display:none}}</style></head><body>
<div class="bar"><button onclick="window.print()">Cetak / Simpan PDF</button></div>
<div class="doc">${lunas ? '<div class="st ok">LUNAS</div>' : batal ? '<div class="st x">DIBATALKAN</div>' : ''}
<div class="hd"><div><h1>${judulDok}</h1><div class="no">No. ${escC(t.nomor)}</div></div><div class="dari">${t.logo ? `<img src="${escC(t.logo)}" alt="">` : ''}<b>${escC(t.dari)}</b><span class="m">MAW Group</span></div></div>
${isi}
<div class="ttd"><div>${escC(t.dari)}<div class="g"></div><span class="m">( ................................ )</span></div></div>
<p class="m" style="margin-top:26px">Dokumen dibuat otomatis oleh sistem MAW Group${t.dicetak ? ' · ' + escC(t.dicetak) : ''}.</p></div></body></html>`;
}
