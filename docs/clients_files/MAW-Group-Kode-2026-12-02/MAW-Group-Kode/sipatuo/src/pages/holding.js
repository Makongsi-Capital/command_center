// MAW Group OS — halaman Direksi & Super Admin. Keuangan seluruh unit jadi dasbor utama.
// Semua angka dibaca dari website unit (baca saja); tidak ada input di sini.
import { esc, html, layoutInternal, ikon, redirect } from '../lib/html.js';
import { FIELD as FIELD_LAP, htmlCetakLaporan, galeriFoto } from '../lib/laporan-pelatihan.js';
import { buatXlsx } from '../lib/xlsx.js';
import { semuaRingkasan, kirimKeUnit } from '../lib/data-unit.js';

const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const rpS = (n) => {
  if (n === null || n === undefined) return '—';
  const v = Number(n) || 0, a = Math.abs(v), t = (x, d) => x.toLocaleString('id-ID', { maximumFractionDigits: d });
  if (a >= 1e12) return `Rp ${t(v / 1e12, 2)} T`;
  if (a >= 1e9) return `Rp ${t(v / 1e9, 2)} M`;
  if (a >= 1e6) return `Rp ${t(v / 1e6, 1)} jt`;
  return rp(v);
};
const angka = (n) => (Number(n) || 0).toLocaleString('id-ID');
const witaNow = () => new Date(Date.now() + 8 * 3600e3);
const tglPanjang = () => witaNow().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).toUpperCase();
const namaBulan = () => witaNow().toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const jam = (iso) => (iso ? new Date(new Date(iso).getTime() + 8 * 3600e3).toISOString().slice(11, 16) + ' WITA' : '');
const jumlah = (l, s) => (l || []).filter((x) => s.includes(x.status)).reduce((a, x) => a + (x.n || 0), 0);

const LABEL_ORDER = { masuk: 'Order masuk', diterima: 'Diterima', sebagian: 'Diterima sebagian', ditolak: 'Ditolak', dibatalkan: 'Dibatalkan', selesai: 'Selesai', ada_selisih: 'Ada selisih' };
const MONO = { NK: ['NK', '#8E3B2F'], TJM: ['TJ', '#2B2B2B'], BN: ['BN', '#A4372A'], DAARP: ['RS', '#3D4A52'], ATI: ['AT', '#C0651C'], AZT: ['AZ', '#5C6B3A'], HRF: ['HF', '#1B5E3B'] };
// Logo unit (dilayani /logo/<nama>.webp); unit tanpa logo memakai monogram.
const LOGO = { NK: ['natara', '#0F0F0F'], BN: ['bn', '#fff'], ATI: ['ati', '#fff'], DAARP: ['ruaka', '#fff'], TJM: ['tajama', '#161618'] };
const mono = (kode, s = 40) => {
  const l = LOGO[kode];
  if (l) return `<span class="lg" style="height:${s}px;width:${Math.round(s * 1.8)}px;padding:${Math.max(3, Math.round(s / 8))}px ${Math.max(3, Math.round(s / 7))}px;border-radius:${Math.round(s / 4)}px;background:${l[1]};box-sizing:border-box;flex:none"><img src="/logo/${l[0]}.webp" alt="${esc(kode)}" style="width:100%;height:100%;object-fit:contain"></span>`;
  const [t, c] = MONO[kode] || [kode.slice(0, 2), '#17323C']; return `<span class="umono" style="width:${s}px;height:${s}px;background:${c}">${esc(t)}</span>`;
};

const CSS = `<style>
.umono{display:grid;place-items:center;border-radius:11px;color:#fff;font:800 12.5px/1 Manrope,sans-serif;letter-spacing:.03em;flex:none}
.headrow{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:22px}.headrow h1{font-size:30px;letter-spacing:-.035em;margin:8px 0 4px}
.herox{position:relative;overflow:hidden;background:linear-gradient(135deg,#E3E9DC,#EDF0E7 60%,#F2F4EE);border:1px solid var(--sage2);border-radius:20px;padding:34px 36px;display:grid;grid-template-columns:1.2fr .8fr;gap:20px;align-items:center;margin-bottom:22px}
.herox h2{font-size:30px;letter-spacing:-.04em;line-height:1.1;margin:12px 0 10px}.herox h2 span{color:#6E8378}.herox p{color:#55696E;font-size:13px;margin:0}
.herox .st{display:flex;gap:22px;margin-top:22px;flex-wrap:wrap}.herox .st div{font-size:12px;color:var(--muted)}.herox .st b{font:800 15px Manrope,sans-serif;color:var(--ink);margin-right:6px}
.ring{position:relative;width:260px;height:260px;margin:0 auto}.ring svg{position:absolute;inset:0}
.ring .core{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:92px;height:92px;border-radius:50%;background:#F6F7F2;border:1px solid var(--sage2);display:grid;place-items:center;text-align:center;font:800 16px/1 Manrope,sans-serif;color:var(--ink);box-shadow:0 10px 30px -18px rgba(23,50,60,.5)}
.ring .core small{display:block;font:600 8px "DM Sans";letter-spacing:.25em;color:var(--muted);margin-top:4px}
.ring .lbl{position:absolute;transform:translate(-50%,-50%);background:#fff;border:1px solid var(--line);border-radius:8px;padding:4px 9px;font:700 9.5px "DM Sans";letter-spacing:.08em;color:#3D5158;white-space:nowrap;box-shadow:0 4px 12px -8px rgba(23,50,60,.4)}
.ring .lbl.off{opacity:.55}
.kpi4{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:22px}
.kc{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px}.kc .t{display:flex;justify-content:space-between;align-items:flex-start;color:var(--muted);font-size:12.5px;font-weight:500}
.kc .t .ic{display:grid;place-items:center;width:32px;height:32px;border-radius:9px;border:1px solid var(--line);color:#4E6268}
.kc .v{font:800 26px/1.15 Manrope,sans-serif;letter-spacing:-.03em;margin:10px 0 10px}.kc .f{display:flex;gap:8px;align-items:center;font-size:11px;color:var(--muted)}
.kc .b{white-space:nowrap;background:var(--sage);border-radius:6px;padding:2px 7px;font-size:10.5px;color:#4E6268;font-weight:600}
.cols{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(0,1fr);gap:18px;margin-bottom:18px}
.ch{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:14px}.ch h3{margin:0;font-size:16px}.ch p{margin:2px 0 0;font-size:12px;color:var(--muted)}
.ch .cnt{display:inline-block;margin-left:8px;font:600 10px "DM Sans";letter-spacing:.08em;border:1px solid var(--line);border-radius:6px;padding:2px 6px;color:var(--muted);vertical-align:2px}
.link{font-size:12.5px;color:var(--ink);text-decoration:none;font-weight:500;display:inline-flex;gap:6px;align-items:center}.link:hover{color:var(--accent)}
.ut td{vertical-align:middle}.ut .u{display:flex;gap:12px;align-items:center}.ut .u b{display:block;font-size:13.5px}.ut .u small{color:var(--muted);font-size:11.5px}
.ut .go{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;color:var(--muted);text-decoration:none}.ut .go:hover{background:var(--line2);color:var(--ink)}
.hp2{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;font-size:11px;font-weight:600;border-radius:6px;padding:3px 8px;background:#EEF0EC;color:#5B6B70}.hp2::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor}
.hp2.ok{background:#E5F0E8;color:#2F6B4F;border:0}.hp2.wr{background:#FBF0D9;color:#8A5A00}.hp2.er{background:#F8E3DE;color:#9A3524}
.al{display:flex;gap:10px;padding:10px 0;border-bottom:1px solid var(--line2);font-size:12.5px}.al:last-child{border:0}.al .d{width:8px;height:8px;border-radius:50%;margin-top:6px;flex:none;background:#C08A2B}.al .d.r{background:#B4442F}
.calm{text-align:center;padding:16px 8px 6px}.calm .sh{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:var(--sage);color:#5E7A6E;margin:0 auto 12px}
.note2{background:var(--sage);border:1px solid var(--sage2);border-radius:14px;padding:16px 18px;font-size:12.5px;color:#4E6268}.note2 b{display:block;color:var(--ink);font-family:Manrope,sans-serif;margin-bottom:4px}
.bars .bl{display:grid;grid-template-columns:120px 1fr 90px;gap:12px;align-items:center;margin:9px 0;font-size:12.5px}.bars .bl b{text-align:right;font-weight:600}
.bars .tr{height:10px;background:var(--line2);border-radius:6px;overflow:hidden}.bars .tr i{display:block;height:100%;border-radius:6px}
.ops{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ops div{border:1px solid var(--line2);border-radius:12px;padding:12px 14px}.ops b{display:block;font:800 18px Manrope,sans-serif}.ops span{font-size:11.5px;color:var(--muted)}
.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.cols.half{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
@media(max-width:1100px){.kpi4{grid-template-columns:1fr 1fr}.cols,.cols.half{grid-template-columns:minmax(0,1fr)}.herox{grid-template-columns:minmax(0,1fr)}.ring{display:none}}
@media(max-width:560px){.kpi4{gap:10px}.kc{padding:14px}.kc .v{font-size:19px}.kc .f span:last-child{display:none}.herox{padding:24px 20px}.herox h2{font-size:24px}.headrow h1{font-size:24px}.ut .u small{display:none}.bars .bl{grid-template-columns:90px 1fr 70px}}
</style>`;

async function muat(env, url) {
  const { results: units } = await env.DB.prepare("SELECT * FROM units WHERE kode != 'GRUP' ORDER BY urutan").all();
  const tersambung = units.filter((u) => u.app_url);
  const data = await semuaRingkasan(env, tersambung, { segarkan: url.searchParams.get('segarkan') === '1' });
  const d = (k) => (data[k]?.ok ? data[k].data : null);
  return { units, data, nk: d('NK'), bn: d('BN'), tjm: d('TJM'), ati: d('ATI'), daarp: d('DAARP'), hrf: d('HRF')?.herfee || null };
}

function ringkasBN(bn) {
  const tag = bn?.tagihanInternal || [];
  return {
    totalTagihan: tag.reduce((s, x) => s + x.total, 0),
    belumLunas: tag.filter((x) => x.status === 'belum').reduce((s, x) => s + x.total, 0),
    orderAktif: (bn?.order || []).filter((x) => ['masuk', 'diterima', 'sebagian'].includes(x.status)).reduce((s, x) => s + x.n, 0),
    orderMasuk: (bn?.order || []).filter((x) => x.status === 'masuk').reduce((s, x) => s + x.n, 0),
    nilaiDiterima: (bn?.nilaiDiterimaPerUnit || []).reduce((s, x) => s + x.diterima, 0),
  };
}

// Keuangan dinormalkan per unit. null = tidak tersedia di website unit itu.
// pendBulan: pendapatan/kas masuk bulan ini · pend: kumulatif · biaya: kas keluar/biaya kumulatif · piutang · berjalan: kontrak/pesanan berjalan
function keuangan(kode, d) {
  if (kode === 'NK' && d.nk) { const t = d.nk.totals; return { pendBulan: t.incomeMonth ?? null, pend: t.income, biayaBulan: t.expenseMonth ?? null, biaya: t.expense, piutang: t.receivable, utang: (t.payable || 0) + (t.utangAntarUnit || 0), berjalan: t.activeContract, sumber: `Kas masuk & keluar proyek di KENDALI; berjalan = nilai kontrak proyek aktif.${t.utangAntarUnit ? ` Utang termasuk tagihan antar unit ${rpS(t.utangAntarUnit)}.` : ''}` }; }
  if (kode === 'BN' && d.bn) { const b = ringkasBN(d.bn), ks = d.bn.kas || {}; return { pendBulan: d.bn.penjualanUmum.bulanIni + (ks.kasMasukBulan || 0), pend: d.bn.penjualanUmum.total + b.totalTagihan, biayaBulan: ks.kasKeluarBulan ?? null, biaya: ks.kasKeluar ?? null, piutang: b.belumLunas, utang: null, berjalan: null, internal: b.totalTagihan, sumber: 'Penjualan umum + tagihan material ke unit grup. Bulan ini = penjualan umum + pembayaran unit yang masuk bulan ini.' }; }
  if (kode === 'TJM' && d.tjm?.keuangan) { const k = d.tjm.keuangan; return { pendBulan: k.kasMasukBulan, pend: k.kasMasuk, biayaBulan: (k.bayarMitraBulan || 0) + (k.opexBulan || 0), biaya: (k.bayarMitra || 0) + (k.opex || 0), piutang: k.piutang, utang: k.utangAntarUnit ?? null, berjalan: k.kontrakBerjalan, pipeline: k.pipeline, sumber: 'Kas masuk, pembayaran mitra & OPEX di TAJAMA; berjalan = nilai kontrak pekerjaan aktif.' }; }
  if (kode === 'HRF' && d.hrf) { const h = d.hrf; return { pendBulan: h.penjualanBulanIni?.omzet || 0, pend: (h.omzetTotal || 0) + (h.pesananDibayar || 0), biayaBulan: null, biaya: h.hppTotal ?? null, piutang: h.piutang || 0, utang: null, berjalan: h.nilaiPesananAktif || 0, sumber: 'Omzet harian bar + pembayaran pesanan (event/catering); biaya = HPP tercatat.' }; }
  if (kode === 'DAARP' && d.daarp?.keuangan) { const k = d.daarp.keuangan, ks = d.daarp.kas || {}; return { pendBulan: (k.dibayarBulan || 0) + (ks.kasMasukBulan || 0), pend: (k.dibayar || 0) + (ks.kasMasuk || 0), biayaBulan: ks.kasKeluarBulan ?? null, biaya: ks.kasKeluar ?? null, piutang: (k.piutang || 0) + (ks.piutangAntarUnit || 0), utang: null, berjalan: k.nilaiKontrakAktif, sumber: 'Pembayaran fee desain per proyek; berjalan = nilai kontrak proyek aktif.' }; }
  if (kode === 'ATI' && d.ati?.kas) { const ks = d.ati.kas; return { pendBulan: ks.kasMasukBulan, pend: ks.kasMasuk, biayaBulan: ks.kasKeluarBulan, biaya: ks.kasKeluar, piutang: ks.piutangAntarUnit, utang: ks.utangAntarUnit, berjalan: null, sumber: `Kas ATI (tagihan jasa tukang ke unit & pembayaran material). Estimasi jasa tukang yang sedang ditugaskan ${rpS(d.ati.nilaiTugasHarian || 0)}/hari.` }; }
  if (kode === 'ATI' && d.ati) return { pendBulan: null, pend: null, biayaBulan: null, biaya: null, piutang: null, utang: null, berjalan: null, sumber: `ATI belum mencatat keuangan. Estimasi nilai jasa tukang yang sedang ditugaskan ${rpS(d.ati.nilaiTugasHarian || 0)}/hari.` };
  return null;
}

function kesehatan(kode, d, res) {
  if (!res) return ['', 'Belum tersambung'];
  if (!res.ok) return ['er', 'Gagal dibaca'];
  if (kode === 'NK' && d.nk?.totals.delayed) return ['wr', `${d.nk.totals.delayed} terlambat`];
  if (kode === 'BN' && d.bn?.stok?.menipis) return ['wr', 'Stok menipis'];
  if (kode === 'DAARP' && d.daarp?.proyekTerlambat) return ['wr', `${d.daarp.proyekTerlambat} terlambat`];
  if (kode === 'ATI' && d.ati && jumlah(d.ati.masalah, ['OPEN', 'IN PROGRESS', 'WAITING EVALUATION'])) return ['wr', 'Ada masalah lapangan'];
  return ['ok', 'Sehat'];
}

// Bagian angka unit yang berasal dari transaksi antar unit (dikurangkan saat konsolidasi grup).
function eliminasi(kode, d) {
  const z = { pend: 0, pendBulan: 0, biaya: 0, biayaBulan: 0, piutang: 0, utang: 0 };
  const dariKas = (ks) => ({ pend: ks.antarDiterima || 0, pendBulan: ks.antarDiterimaBulan || 0, biaya: ks.antarDibayar || 0, biayaBulan: ks.antarDibayarBulan || 0, piutang: ks.piutangAntarUnit || 0, utang: ks.utangAntarUnit || 0 });
  if (kode === 'NK' && d.nk) { const t = d.nk.totals; return { ...z, biaya: t.antarDibayar || 0, biayaBulan: t.antarDibayarBulan || 0, utang: t.utangAntarUnit || 0 }; }
  if (kode === 'BN' && d.bn) { const b = ringkasBN(d.bn), ks = d.bn.kas || {}; return { ...dariKas(ks), pend: b.totalTagihan, piutang: b.belumLunas }; }
  if (kode === 'TJM' && d.tjm?.keuangan) return dariKas(d.tjm.keuangan);
  if (kode === 'DAARP' && d.daarp?.kas) return dariKas(d.daarp.kas);
  if (kode === 'ATI' && d.ati?.kas) return dariKas(d.ati.kas);
  return z;
}
// Semua tagihan antar unit dari sisi unit penagih.
const SUMBER_TAGIHAN = [['BN', (d) => d.bn?.tagihanUnit], ['DAARP', (d) => d.daarp?.tagihanUnit], ['ATI', (d) => d.ati?.tagihanUnit], ['TJM', (d) => d.tjm?.keuangan?.tagihanUnit]];
const hariIniWita = () => witaNow().toISOString().slice(0, 10);
const selisihHari = (a, b) => Math.floor((Date.parse(b + 'T00:00:00Z') - Date.parse(String(a).slice(0, 10) + 'T00:00:00Z')) / 86400e3);
// Riwayat aktivitas tagihan antar unit: setiap unit mencatat tindakan penggunanya sendiri (tanpa duplikasi).
const SUMBER_LOG = [['NK', (d) => d.nk?.totals?.logTagihan], ['BN', (d) => d.bn?.logTagihan], ['DAARP', (d) => d.daarp?.logTagihan], ['ATI', (d) => d.ati?.logTagihan], ['TJM', (d) => d.tjm?.keuangan?.logTagihan]];
const keWita = (w) => { const t = Date.parse(String(w || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(w)) ? '' : 'Z')); return isNaN(t) ? String(w || '') : new Date(t + 8 * 3600e3).toISOString().slice(0, 16).replace('T', ' '); };
function riwayatAntar(d) {
  const out = [];
  for (const [pelaku, f] of SUMBER_LOG) for (const x of f(d) || []) out.push({ ...x, pelaku, w: keWita(x.waktu) });
  return out.sort((a, b) => b.w.localeCompare(a.w));
}
function tagihanAntar(d) {
  const hari = hariIniWita(), out = [];
  for (const [dari, f] of SUMBER_TAGIHAN) for (const t of f(d) || []) {
    const terbuka = ['Ditagihkan', 'Bukti ditolak'].includes(t.status);
    const umur = terbuka && t.tanggal ? Math.max(0, selisihHari(t.tanggal, hari)) : null;
    out.push({ ...t, dari, terbuka, umur, telat: terbuka && !!t.jatuh_tempo && t.jatuh_tempo < hari });
  }
  return out.sort((a, b) => (b.terbuka - a.terbuka) || String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
}

const sumNull = (arr) => { const v = arr.filter((x) => x !== null && x !== undefined); return v.length ? v.reduce((a, x) => a + Number(x || 0), 0) : null; };

function totalGrupBruto(d) {
  const per = Object.fromEntries(d.units.map((u) => [u.kode, keuangan(u.kode, d)]));
  const nilai = Object.values(per).filter(Boolean);
  return { per, pendBulan: sumNull(nilai.map((x) => x.pendBulan)), pend: sumNull(nilai.map((x) => x.pend)), biayaBulan: sumNull(nilai.map((x) => x.biayaBulan)),
    biaya: sumNull(nilai.map((x) => x.biaya)), piutang: sumNull(nilai.map((x) => x.piutang)), berjalan: sumNull(nilai.map((x) => x.berjalan)),
    pipeline: sumNull(nilai.map((x) => x.pipeline)), internal: per.BN?.internal || 0,
    tanpaBulan: d.units.filter((u) => per[u.kode] && per[u.kode].pend !== null && per[u.kode].pendBulan === null).map((u) => u.nama) };
}

function totalGrup(d) {
  const g = totalGrupBruto(d);
  const el = { pend: 0, pendBulan: 0, biaya: 0, biayaBulan: 0, piutang: 0, utang: 0 };
  for (const u of d.units) if (g.per[u.kode]) { const e = eliminasi(u.kode, d); for (const k in el) el[k] += e[k] || 0; }
  const kurang = (v, e) => (v === null ? null : Math.max(0, v - e));
  return { ...g, bruto: { pendBulan: g.pendBulan, pend: g.pend, biayaBulan: g.biayaBulan, biaya: g.biaya, piutang: g.piutang }, el,
    pendBulan: kurang(g.pendBulan, el.pendBulan), pend: kurang(g.pend, el.pend), biayaBulan: kurang(g.biayaBulan, el.biayaBulan), biaya: kurang(g.biaya, el.biaya), piutang: kurang(g.piutang, el.piutang) };
}

function alerts(d) {
  const out = [];
  const b = ringkasBN(d.bn);
  if (d.nk) for (const p of d.nk.projects.filter((x) => x.status !== 'CLOSED' && x.scheduleStatus === 'DELAY')) out.push(['r', `<b>Natara</b> — ${esc(p.name)} terlambat (progres ${p.progress}%)`]);
  if (d.nk?.totals.receivable) out.push(['', `<b>Natara</b> — piutang proyek ${rpS(d.nk.totals.receivable)}`]);
  if (d.bn && b.orderMasuk) out.push(['', `<b>Bangun Nusa</b> — ${b.orderMasuk} order unit menunggu diputuskan`]);
  if (d.bn?.stok?.menipis) out.push(['', `<b>Bangun Nusa</b> — ${d.bn.stok.menipis} material di bawah stok minimum`]);
  const nm = Object.fromEntries(d.units.map((u) => [u.kode, u.nama]));
  { const baru = (d.ati?.laporanPelatihan || []).filter((x) => x.status_laporan === 'DIKIRIM'); if (baru.length) out.push(['', `<b>Laporan pelatihan</b> — ${baru.length} laporan dari ATI belum dibaca <a href="/holding/laporan-pelatihan">Baca →</a>`]); }
  const ta = tagihanAntar(d), telat = ta.filter((t) => t.telat), cek = ta.filter((t) => t.status === 'Dibayar' && t.dicek === 0);
  if (telat.length) out.push(['r', `<b>Antar unit</b> — ${telat.length} tagihan lewat jatuh tempo ${rpS(telat.reduce((a, t) => a + t.nominal, 0))} (${esc([...new Set(telat.map((t) => nm[t.unit] || t.unit))].join(', '))} belum bayar) <a href="/holding/antar-unit">Rincian →</a>`]);
  const ditolak = ta.filter((t) => t.status === 'Bukti ditolak');
  if (ditolak.length) out.push(['', `<b>Antar unit</b> — ${ditolak.length} bukti pembayaran ditolak, menunggu bayar ulang`]);
  const terbuka = ta.filter((t) => t.terbuka);
  if (terbuka.length && !telat.length) out.push(['', `<b>Antar unit</b> — ${terbuka.length} tagihan belum dibayar ${rpS(terbuka.reduce((a, t) => a + t.nominal, 0))}`]);
  else if (!ta.length && d.bn && b.belumLunas) out.push(['', `<b>Antar unit</b> — tagihan material belum lunas ${rpS(b.belumLunas)}`]);
  if (d.tjm?.keuangan?.piutang) out.push(['', `<b>TAJAMA</b> — piutang pekerjaan ${rpS(d.tjm.keuangan.piutang)}`]);
  if (d.daarp?.proyekTerlambat) out.push(['r', `<b>Ruaka Studio</b> — ${d.daarp.proyekTerlambat} proyek desain melewati target`]);
  if (d.daarp?.keuangan?.piutang) out.push(['', `<b>Ruaka Studio</b> — sisa tagihan fee desain ${rpS(d.daarp.keuangan.piutang)}`]);
  if (d.hrf?.piutang) out.push(['', `<b>HERFEE</b> — pesanan belum dibayar ${rpS(d.hrf.piutang)}`]);
  for (const u of d.units) if (u.app_url && d.data[u.kode] && !d.data[u.kode].ok) out.push(['r', `<b>${esc(u.nama)}</b> — data tidak terbaca: ${esc(d.data[u.kode].pesan)}`]);
  return out;
}

const halaman = (user, judul, aktif, isi) => html(layoutInternal({ judul, user, aktif, isi: CSS + isi }));
const kepala = (judul, sub, kanan = '') => `<div class="headrow"><div><span class="eyebrow">Group overview · ${esc(tglPanjang())}</span><h1>${esc(judul)}</h1><p class="muted" style="margin:0">${esc(sub)}</p></div>
  <div class="row">${kanan}<a class="btn sec" href="?segarkan=1">${ikon('refresh', 16)} Segarkan data</a></div></div>`;
const kc = (label, ik, nilai, badge, ket) => `<div class="kc"><div class="t"><span>${label}</span><span class="ic">${ikon(ik, 16)}</span></div><div class="v">${nilai}</div><div class="f"><span class="b">${esc(badge)}</span><span>${ket}</span></div></div>`;

function ringSvg(units, data) {
  const ada = units.filter((u) => u.kode !== 'GRUP');
  const n = ada.length || 1, R = 112, c = 130;
  const garis = ada.map((_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return `<line x1="${c}" y1="${c}" x2="${c + Math.cos(a) * 126}" y2="${c + Math.sin(a) * 126}" stroke="#C9D3C3" stroke-width="1"/>`; }).join('');
  const lbl = ada.map((u, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; const x = c + Math.cos(a) * R, y = c + Math.sin(a) * R;
    return `<span class="lbl${data[u.kode]?.ok ? '' : ' off'}" style="left:${x}px;top:${y}px">${esc(u.nama.split(' ')[0].toUpperCase())}</span>`; }).join('');
  return `<div class="ring"><svg viewBox="0 0 260 260" width="260" height="260"><circle cx="130" cy="130" r="126" fill="none" stroke="#CFD8C9"/><circle cx="130" cy="130" r="86" fill="none" stroke="#D3DBCD" stroke-dasharray="3 5"/>${garis}</svg>
    <div class="core">MAW<small>GROUP</small></div>${lbl}</div>`;
}

export async function commandCenter(env, user, url) {
  const d = await muat(env, url);
  const g = totalGrup(d);
  const tersambung = d.units.filter((u) => d.data[u.kode]?.ok).length;
  const proyekAktif = (d.nk?.totals.active || 0) + jumlah(d.daarp?.proyek, ['Aktif']) + jumlah(d.tjm?.pekerjaan, ['Persiapan', 'Produksi', 'QC', 'Siap BAST']);
  const al = alerts(d);
  const baris = d.units.map((u) => {
    const k = g.per[u.kode], [hc, ht] = kesehatan(u.kode, d, d.data[u.kode]);
    return `<tr><td><div class="u">${mono(u.kode)}<span><b>${esc(u.nama)}</b><small>${esc(u.jenis)}</small></span></div></td>
      <td class="num">${k ? rpS(k.pendBulan) : '—'}</td><td class="num">${k ? rpS(k.pend) : '—'}</td><td class="num">${k ? rpS(k.piutang) : '—'}</td>
      <td><span class="hp2 ${hc}">${esc(ht)}</span></td><td>${u.app_url ? `<a class="go" href="/masuk/${esc(u.kode)}" title="Buka website ${esc(u.nama)}">${ikon('arrow', 16)}</a>` : ''}</td></tr>`; }).join('');
  const komposisi = d.units.map((u) => [u, g.per[u.kode]?.pend || 0]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const maks = Math.max(1, ...komposisi.map(([, v]) => v));
  const isi = `${kepala('Executive Command Center', 'Satu pandangan untuk seluruh ekosistem MAW Group. Angka dibaca langsung dari website setiap unit.', `<a class="btn" href="/holding/keuangan">${ikon('wallet', 16)} Keuangan Grup</a>`)}
  <div class="herox"><div><span class="eyebrow dot">Your ecosystem, connected</span><h2>Bergerak bersama.<br><span>Bertumbuh dalam satu arah.</span></h2>
    <p>Pantau kinerja keuangan, temukan risiko lebih awal, dan hubungkan setiap unit bisnis.</p>
    <div class="st"><div><b>${d.units.length}</b>Business Units</div><div><b>${tersambung}</b>Website tersambung</div><div><b>${angka(proyekAktif)}</b>Proyek &amp; pekerjaan aktif</div><div><b>${al.length}</b>Perlu perhatian</div></div></div>
    ${ringSvg(d.units, d.data)}</div>
  <div class="kpi4">
    ${kc('Pendapatan bulan ini', 'wallet', rpS(g.pendBulan), namaBulan(), g.tanpaBulan.length ? `belum termasuk ${esc(g.tanpaBulan.join(', '))}` : 'semua unit')}
    ${kc('Pendapatan kumulatif', 'chart', rpS(g.pend), 'Sejak mulai', 'kas masuk semua unit')}
    ${kc('Piutang grup', 'receipt', rpS(g.piutang), 'Belum tertagih', g.el.piutang ? `di luar antar unit ${rpS(g.el.piutang)}` : 'tagihan ke klien')}
    ${kc('Kontrak & pesanan berjalan', 'folder', rpS(g.berjalan), 'Aktif', g.pipeline ? `pipeline TAJAMA ${rpS(g.pipeline)}` : 'nilai yang sedang dikerjakan')}</div>
  <div class="cols"><div class="card"><div class="ch"><div><h3>Keuangan per Business Unit<span class="cnt">${d.units.length} UNITS</span></h3><p>Pendapatan, kumulatif, dan piutang setiap unit.</p></div><a class="link" href="/holding/keuangan">Rincian ${ikon('arrow', 14)}</a></div>
    <div class="tablewrap"><table class="ut"><tr><th>Business unit</th><th class="num">Bulan ini</th><th class="num">Kumulatif</th><th class="num">Piutang</th><th>Health</th><th></th></tr>${baris}</table></div></div>
  <div style="display:grid;gap:18px;align-content:start"><div class="card"><div class="ch"><div><h3>Board Alerts</h3><p>Perhatian &amp; keputusan holding.</p></div>${ikon('alert', 18)}</div>
    ${al.length ? al.slice(0, 9).map(([t, a]) => `<div class="al"><span class="d ${t}"></span><span>${a}</span></div>`).join('') : `<div class="calm"><div class="sh">${ikon('shield', 28)}</div><b>Semua dalam pantauan</b><p class="small muted">Belum ada peringatan aktif.</p></div>`}</div>
    <div class="note2"><b>Antar unit sudah dieliminasi</b>Angka grup di atas tidak menghitung dua kali tagihan antar unit: pendapatan ${rpS(g.el.pend)}, biaya ${rpS(g.el.biaya)}, dan piutang ${rpS(g.el.piutang)} antar unit dikeluarkan. <a href="/holding/keuangan">Lihat konsolidasi →</a></div></div></div>
  <div class="cols half"><div class="card"><div class="ch"><div><h3>Komposisi pendapatan</h3><p>Kumulatif per unit.</p></div></div>
    <div class="bars">${komposisi.length ? komposisi.map(([u, v]) => `<div class="bl"><span>${esc(u.nama)}</span><span class="tr"><i style="width:${Math.max(2, (v / maks) * 100)}%;background:${(MONO[u.kode] || [, '#17323C'])[1]}"></i></span><b>${rpS(v)}</b></div>`).join('') : '<p class="empty small">Belum ada pendapatan tercatat di website unit.</p>'}</div></div>
  <div class="card"><div class="ch"><div><h3>Pulse operasional</h3><p>Sinyal penting dari setiap unit.</p></div><a class="link" href="/holding/unit">Business Units ${ikon('arrow', 14)}</a></div>
    <div class="ops"><div><b>${d.nk ? angka(d.nk.totals.active) : '—'}</b><span>Proyek aktif Natara${d.nk?.totals.delayed ? ` · <span class="bad">${d.nk.totals.delayed} terlambat</span>` : ''}</span></div>
    <div><b>${d.tjm ? angka(jumlah(d.tjm.pekerjaan, ['Persiapan', 'Produksi', 'QC', 'Siap BAST'])) : '—'}</b><span>Pekerjaan TAJAMA berjalan</span></div>
    <div><b>${d.bn ? angka(ringkasBN(d.bn).orderAktif) : '—'}</b><span>Order material unit (Bangun Nusa)</span></div>
    <div><b>${d.daarp ? angka(jumlah(d.daarp.permintaan, ['Masuk', 'Diproses', 'Revisi diminta'])) : '—'}</b><span>Permintaan gambar aktif (Ruaka Studio)</span></div>
    <div><b>${d.ati ? angka(d.ati.tukang?.ditugaskan || 0) : '—'}</b><span>Tukang ditugaskan (ATI)</span></div>
    <div><b>${d.hrf ? `${angka(d.hrf.gateLulus)}/${angka(d.hrf.gateTotal)}` : '—'}</b><span>Gate peluncuran HERFEE</span></div></div></div></div>`;
  return halaman(user, 'Executive Command Center', 'cc', isi);
}

export async function keuanganGrup(env, user, url) {
  const d = await muat(env, url);
  const g = totalGrup(d);
  const baris = d.units.map((u) => { const k = g.per[u.kode];
    return `<tr><td><div class="u">${mono(u.kode, 34)}<span><b>${esc(u.nama)}</b><small>${esc(u.jenis)}</small></span></div></td>
      <td class="num">${k ? rpS(k.pendBulan) : '—'}</td><td class="num">${k ? rpS(k.biayaBulan) : '—'}</td><td class="num">${k ? rpS(k.pend) : '—'}</td><td class="num">${k ? rpS(k.biaya) : '—'}</td>
      <td class="num">${k ? rpS(k.piutang) : '—'}</td><td class="num">${k ? rpS(k.berjalan) : '—'}</td></tr>`; }).join('');
  const sumber = d.units.map((u) => { const k = g.per[u.kode], res = d.data[u.kode];
    return `<div class="card" style="padding:16px 18px"><div class="row" style="gap:10px">${mono(u.kode, 30)}<b>${esc(u.nama)}</b><span class="sp"></span>
      ${res ? (res.ok ? `<span class="hp2 ok">Data ${esc(jam(res.waktu))}</span>` : `<span class="hp2 er" title="${esc(res.pesan)}">Gagal dibaca</span>`) : '<span class="hp2">Belum tersambung</span>'}</div>
      <p class="small muted" style="margin:10px 0 0">${k ? esc(k.sumber) : u.app_url ? esc(res?.pesan || 'Data belum terbaca.') : 'Website unit belum tersedia.'}</p></div>`; }).join('');
  const isi = `${kepala('Keuangan Grup', `Konsolidasi keuangan seluruh unit · ${namaBulan()}. Angka asli tetap di website unit masing-masing.`, `<a class="btn sm" href="/holding/laporan" target="_blank" rel="noopener">${ikon('receipt', 14)} Laporan Direksi (PDF/Excel)</a>`)}
  <div class="kpi4">${kc('Pendapatan bulan ini', 'wallet', rpS(g.pendBulan), namaBulan(), 'konsolidasi, tanpa antar unit')}
    ${kc('Biaya bulan ini', 'receipt', rpS(g.biayaBulan), namaBulan(), 'kas keluar, bayar mitra, OPEX')}
    ${kc('Pendapatan kumulatif', 'chart', rpS(g.pend), 'Sejak mulai', `biaya kumulatif ${rpS(g.biaya)}`)}
    ${kc('Piutang grup', 'folder', rpS(g.piutang), 'Belum tertagih', `berjalan ${rpS(g.berjalan)}`)}</div>
  <div class="card" style="margin-bottom:18px"><div class="ch"><div><h3>Laporan per unit</h3><p>“—” berarti unit itu belum mencatat angka tersebut.</p></div></div>
    <div class="tablewrap"><table class="ut"><tr><th>Business unit</th><th class="num">Pendapatan bln ini</th><th class="num">Biaya bln ini</th><th class="num">Pendapatan kumulatif</th><th class="num">Biaya kumulatif</th><th class="num">Piutang</th><th class="num">Kontrak berjalan</th></tr>
    ${baris}<tr><td>Total bruto</td><td class="num">${rpS(g.bruto.pendBulan)}</td><td class="num">${rpS(g.bruto.biayaBulan)}</td><td class="num">${rpS(g.bruto.pend)}</td><td class="num">${rpS(g.bruto.biaya)}</td><td class="num">${rpS(g.bruto.piutang)}</td><td class="num">${rpS(g.berjalan)}</td></tr>
    <tr><td style="color:#A4372A">Eliminasi antar unit</td><td class="num" style="color:#A4372A">−${rpS(g.el.pendBulan)}</td><td class="num" style="color:#A4372A">−${rpS(g.el.biayaBulan)}</td><td class="num" style="color:#A4372A">−${rpS(g.el.pend)}</td><td class="num" style="color:#A4372A">−${rpS(g.el.biaya)}</td><td class="num" style="color:#A4372A">−${rpS(g.el.piutang)}</td><td class="num">—</td></tr>
    <tr><td><b>Konsolidasi grup</b></td><td class="num"><b>${rpS(g.pendBulan)}</b></td><td class="num"><b>${rpS(g.biayaBulan)}</b></td><td class="num"><b>${rpS(g.pend)}</b></td><td class="num"><b>${rpS(g.biaya)}</b></td><td class="num"><b>${rpS(g.piutang)}</b></td><td class="num"><b>${rpS(g.berjalan)}</b></td></tr></table></div></div>
  <div class="note2" style="margin-bottom:18px"><b>Cara membaca konsolidasi</b>Baris unit menampilkan angka asli tiap website unit. Tagihan antar unit (pendapatan unit penagih = biaya unit pembayar, dan piutangnya) dikeluarkan pada baris eliminasi sehingga angka konsolidasi hanya berisi transaksi dengan pihak luar grup. <a href="/holding/antar-unit">Rincian tagihan antar unit →</a></div>
  <h3>Sumber data</h3><div class="grid">${sumber}</div>`;
  return halaman(user, 'Keuangan Grup', 'keu', isi);
}

function metrikUnit(kode, d) {
  const { nk, bn, ati, daarp, hrf, tjm } = d;
  if (kode === 'NK' && nk) { const t = nk.totals; return `${angka(t.active)} proyek aktif · kontrak aktif ${rpS(t.activeContract)}${t.delayed ? ` · <span class="bad">${t.delayed} terlambat</span>` : ''}`; }
  if (kode === 'BN' && bn) { const b = ringkasBN(bn); return `Penjualan umum bulan ini ${rpS(bn.penjualanUmum.bulanIni)} · ${b.orderAktif} order unit berjalan`; }
  if (kode === 'TJM' && tjm) return `${jumlah(tjm.pekerjaan, ['Persiapan', 'Produksi', 'QC', 'Siap BAST'])} pekerjaan berjalan${tjm.keuangan ? ` · kas masuk bulan ini ${rpS(tjm.keuangan.kasMasukBulan)}` : ''}`;
  if (kode === 'ATI' && ati) return `${angka(ati.tukang.aktif || 0)} tukang aktif · ${angka(ati.tukang.ditugaskan || 0)} ditugaskan · ${jumlah(ati.permintaan, ['Masuk', 'Diproses'])} permintaan aktif`;
  if (kode === 'DAARP' && daarp) return `${jumlah(daarp.proyek, ['Aktif'])} proyek desain aktif · ${jumlah(daarp.permintaan, ['Masuk', 'Diproses', 'Revisi diminta'])} permintaan aktif${daarp.proyekTerlambat ? ` · <span class="bad">${daarp.proyekTerlambat} terlambat</span>` : ''}`;
  if (kode === 'HRF' && hrf) { const j = hrf.penjualanBulanIni || {}; return `Penjualan bulan ini ${rpS(j.omzet)} (${angka(j.transaksi)} transaksi) · ${angka(hrf.pesananAktif)} pesanan aktif${hrf.piutang ? ` · belum dibayar ${rpS(hrf.piutang)}` : ''} · gate ${angka(hrf.gateLulus)}/${angka(hrf.gateTotal)}`; }
  return '<span class="muted">Belum ada data</span>';
}

export async function businessUnits(env, user, url) {
  const d = await muat(env, url);
  const g = totalGrup(d);
  const kartu = d.units.map((u) => { const [hc, ht] = kesehatan(u.kode, d, d.data[u.kode]), k = g.per[u.kode];
    return `<div class="card"><div class="row" style="gap:12px;align-items:flex-start">${mono(u.kode, 44)}<div style="flex:1;min-width:0"><span class="eyebrow">${esc(u.jenis)}</span><h3 style="margin:4px 0 0">${esc(u.nama)}</h3></div><span class="hp2 ${hc}">${esc(ht)}</span></div>
    <p class="small muted" style="margin:12px 0 8px">${esc(u.ringkasan || '')}</p><p class="small" style="margin:0 0 12px">${metrikUnit(u.kode, d)}</p>
    ${k && k.pend !== null ? `<div class="ops" style="margin-bottom:14px"><div><b>${rpS(k.pendBulan)}</b><span>Pendapatan bulan ini</span></div><div><b>${rpS(k.piutang)}</b><span>Piutang</span></div></div>` : ''}
    <div class="row">${u.kode === 'NK' && d.nk ? `<a class="btn sm sec" href="/holding/proyek">${ikon('folder', 14)} Proyek</a>` : ''}${u.kode === 'BN' && d.bn ? `<a class="btn sm sec" href="/holding/antar-unit">${ikon('swap', 14)} Antar unit</a>` : ''}
    ${u.app_url ? `<a class="btn sm" href="/masuk/${esc(u.kode)}">Buka website ${ikon('arrow', 14)}</a>` : '<span class="small muted">Website unit belum tersedia</span>'}</div></div>`; }).join('');
  return halaman(user, 'Business Units', 'unit', `${kepala('Business Units', 'Semua unit bisnis di bawah MAW Group. Pekerjaan harian tetap dikerjakan di website masing-masing unit.')}<div class="grid">${kartu}</div>`);
}

// Proyek & pekerjaan seluruh unit — tab per unit, dibaca langsung dari website masing-masing.
const TAB_PROYEK = [['NK', 'Natara'], ['DAARP', 'Ruaka Studio'], ['TJM', 'TAJAMA'], ['ATI', 'ATI'], ['BN', 'Bangun Nusa']];
const tglPendek = (v) => (v ? new Date(String(v).slice(0, 10) + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
const hpS = (st, ok = [], er = []) => `<span class="hp2 ${ok.includes(st) ? 'ok' : er.includes(st) ? 'er' : ''}">${esc(st || '-')}</span>`;
function bilahProgres(n) { n = Math.max(0, Math.min(100, Math.round(Number(n) || 0))); return `<div style="display:flex;align-items:center;gap:8px;justify-content:flex-end"><span style="width:60px;height:6px;border-radius:9px;background:var(--line,#e3e8e4);overflow:hidden;display:inline-block"><span style="display:block;height:100%;width:${n}%;background:#2F6B5E"></span></span>${n}%</div>`; }

export async function proyekNatara(env, user, url) {
  const d = await muat(env, url);
  const nama = Object.fromEntries(d.units.map((u) => [u.kode, u.nama]));
  const pilih = TAB_PROYEK.some(([k]) => k === url.searchParams.get('unit')) ? url.searchParams.get('unit') : 'NK';
  const tabs = `<div class="row" style="gap:8px;flex-wrap:wrap;margin:0 0 16px">${TAB_PROYEK.map(([k, l]) => `<a href="/holding/proyek?unit=${k}" class="btn ${k === pilih ? '' : 'ghost'} sm" style="gap:8px">${mono(k, 20)}${esc(l)}</a>`).join('')}</div>`;
  const gagal = (k, sumber) => `<div class="alert err">Data ${esc(sumber)} belum terbaca: ${esc(d.data[k]?.pesan || 'website belum tersambung')}</div>`;
  const kartu = (judul, sub, tabel) => `<div class="card"><div class="ch"><div><h3>${judul}</h3><p>${sub}</p></div></div><div class="tablewrap">${tabel}</div></div>`;
  let isi = '';
  if (pilih === 'NK') {
    if (!d.nk) isi = `${kepala('Proyek & Pekerjaan', 'Natara — dibaca dari KENDALI.')}${tabs}${gagal('NK', 'KENDALI')}`;
    else {
      const urut = [...d.nk.projects].sort((a, b) => (a.status === 'CLOSED') - (b.status === 'CLOSED') || b.contract - a.contract);
      const t = d.nk.totals;
      isi = `${kepala('Proyek & Pekerjaan', `Natara — dibaca dari KENDALI · ${angka(t.projects)} proyek, ${angka(t.active)} aktif.`)}${tabs}
        <div class="kpi4">${kc('Nilai kontrak aktif', 'folder', rpS(t.activeContract), 'Aktif', `total semua proyek ${rpS(t.contract)}`)}${kc('Kas masuk', 'wallet', rpS(t.income), 'Kumulatif', `bulan ini ${rpS(t.incomeMonth ?? null)}`)}
        ${kc('Kas keluar', 'receipt', rpS(t.expense), 'Kumulatif', `bulan ini ${rpS(t.expenseMonth ?? null)}`)}${kc('Piutang', 'chart', rpS(t.receivable), 'Belum tertagih', `utang ${rpS(t.payable)}`)}</div>
        <div class="card"><div class="ch"><div><h3>Daftar proyek</h3><p>${t.delayed ? `<span class="bad">${t.delayed} proyek aktif terlambat</span>` : 'Tidak ada proyek aktif yang terlambat.'}</p></div></div>
        <div class="tablewrap"><table class="ut"><tr><th>Proyek</th><th>Status</th><th class="num">Progres</th><th class="num">Nilai kontrak</th><th class="num">Kas masuk</th><th class="num">Kas keluar</th><th class="num">Piutang</th><th class="num">QC / masalah</th></tr>${urut.map((p) =>
        `<tr><td><b>${esc(p.name)}</b>${p.client ? `<div class="small muted">${esc(p.client)}</div>` : ''}</td><td><span class="hp2 ${p.status === 'CLOSED' ? '' : p.scheduleStatus === 'DELAY' ? 'er' : 'ok'}">${esc(p.status === 'CLOSED' ? 'Selesai' : p.scheduleStatus === 'DELAY' ? 'Terlambat' : 'Berjalan')}</span></td>
         <td class="num">${p.progress}%</td><td class="num">${rpS(p.contract)}</td><td class="num">${rpS(p.income)}</td><td class="num">${rpS(p.expense)}</td><td class="num">${rpS(p.receivable)}</td>
         <td class="num small">${p.openQc} / ${p.openIssues}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Belum ada proyek.</td></tr>'}</table></div></div>`;

    }
  } else if (pilih === 'DAARP') {
    const x = d.daarp;
    if (!x) isi = `${kepala('Proyek & Pekerjaan', 'Ruaka Studio.')}${tabs}${gagal('DAARP', 'website Ruaka Studio')}`;
    else {
      const pr = x.daftarProyek || [], k = x.keuangan || {};
      const aktif = pr.filter((p) => p.status === 'Aktif').length;
      isi = `${kepala('Proyek & Pekerjaan', `Ruaka Studio · ${angka(pr.length)} proyek desain, ${angka(aktif)} aktif.`)}${tabs}
        <div class="kpi4">${kc('Nilai kontrak aktif', 'folder', rpS(k.nilaiKontrakAktif), 'Aktif', `total ${rpS(k.nilaiKontrak)}`)}${kc('Sudah dibayar klien', 'wallet', rpS(k.dibayar), 'Kumulatif', `bulan ini ${rpS(k.dibayarBulan)}`)}
        ${kc('Piutang', 'chart', rpS(k.piutang), 'Belum dibayar', `${angka(x.proyekTerlambat || 0)} proyek lewat target`)}${kc('Permintaan gambar unit', 'layers', angka((x.daftarPermintaan || []).length), 'Berjalan', 'dari Natara & TAJAMA')}</div>
        ${kartu('Proyek desain', 'Progres = bobot tahap selesai (tahap berjalan dihitung setengah).', `<table class="ut"><tr><th>Proyek</th><th>Status</th><th>Tahap</th><th class="num">Progres</th><th>Target</th><th class="num">Nilai kontrak</th><th class="num">Dibayar</th></tr>${pr.map((p) => `<tr><td><b>${esc(p.nama)}</b><div class="small muted">${esc(p.kode)}${p.klien ? ' · ' + esc(p.klien) : ''}${p.sumber && p.sumber !== 'INTERNAL' ? ' · ' + esc(p.sumber) : ''}</div></td><td>${hpS(p.status, ['Aktif', 'Selesai'], ['Ditunda'])}</td><td class="small">${esc(p.tahap || '-')}</td><td class="num">${bilahProgres(p.progres)}</td><td class="small">${tglPendek(p.target)}</td><td class="num">${rpS(p.nilai)}</td><td class="num">${rpS(p.dibayar)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Belum ada proyek.</td></tr>'}</table>`)}
        <div style="height:16px"></div>
        ${kartu('Permintaan gambar dari unit', 'Yang belum selesai.', `<table class="ut"><tr><th>Permintaan</th><th>Dari</th><th>Status</th><th>Dibutuhkan</th></tr>${(x.daftarPermintaan || []).map((m) => `<tr><td><b>${esc(m.judul)}</b><div class="small muted">${esc(m.nomor)}${m.proyek ? ' · ' + esc(m.proyek) : ''}</div></td><td>${esc(nama[m.unit_kode] || m.unit_kode)}</td><td>${hpS(m.status, ['Dikirim'], ['Revisi'])}</td><td class="small">${tglPendek(m.tgl_butuh)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Tidak ada permintaan berjalan.</td></tr>'}</table>`)}`;
    }
  } else if (pilih === 'TJM') {
    const x = d.tjm;
    if (!x) isi = `${kepala('Proyek & Pekerjaan', 'TAJAMA.')}${tabs}${gagal('TJM', 'website TAJAMA')}`;
    else {
      const jb = x.daftarPekerjaan || [], k = x.keuangan || {};
      const jalan = jb.filter((j) => !['Lunas', 'Batal', 'Selesai'].includes(j.status)).length;
      isi = `${kepala('Proyek & Pekerjaan', `TAJAMA · ${angka(jb.length)} pekerjaan, ${angka(jalan)} berjalan.`)}${tabs}
        <div class="kpi4">${kc('Kontrak berjalan', 'folder', rpS(k.kontrakBerjalan), 'Berjalan', `pipeline ${rpS(k.pipeline)}`)}${kc('Kas masuk', 'wallet', rpS(k.kasMasuk), 'Kumulatif', `bayar mitra ${rpS(k.bayarMitra)}`)}
        ${kc('Piutang', 'chart', rpS(k.piutang), 'Belum tertagih', `utang antar unit ${rpS(k.utangAntarUnit ?? null)}`)}${kc('Dari Natara', 'swap', angka(jb.filter((j) => j.sumber === 'Natara').length), 'Pekerjaan', 'SPK lewat KENDALI')}</div>
        ${kartu('Daftar pekerjaan', 'Termasuk SPK dari Natara.', `<table class="ut"><tr><th>Pekerjaan</th><th>Status</th><th class="num">Progres</th><th>Tenggat</th><th class="num">Nilai kontrak</th><th class="num">Diterima</th></tr>${jb.map((j) => `<tr><td><b>${esc(j.project || j.number)}</b><div class="small muted">${esc(j.number || '')}${j.klien ? ' · ' + esc(j.klien) : ''}${j.sumber ? ' · <b>' + esc(j.sumber) + '</b>' : ''}</div></td><td>${hpS(j.status, ['Lunas', 'Selesai', 'BAST'], ['Batal'])}</td><td class="num">${bilahProgres(j.progress)}</td><td class="small">${tglPendek(j.due_date)}</td><td class="num">${rpS(j.nilai)}</td><td class="num">${rpS(j.diterima)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Belum ada pekerjaan.</td></tr>'}</table>`)}`;
    }
  } else if (pilih === 'ATI') {
    const x = d.ati;
    if (!x) isi = `${kepala('Proyek & Pekerjaan', 'Akademi Tukang Indonesia.')}${tabs}${gagal('ATI', 'website ATI')}`;
    else {
      const pm = x.daftarPermintaan || [], tk = x.tukang || {};
      isi = `${kepala('Proyek & Pekerjaan', `ATI · ${angka(pm.length)} permintaan tukang berjalan.`)}${tabs}
        <div class="kpi4">${kc('Tukang aktif', 'users', angka(tk.aktif || 0), 'Terdaftar', `total ${angka(tk.total || 0)}`)}${kc('Sedang ditugaskan', 'truck', angka(tk.ditugaskan || 0), 'Di proyek', `nilai jasa ≈ ${rpS(x.nilaiTugasHarian || 0)}/hari`)}
        ${kc('Kas masuk', 'wallet', rpS(x.kas?.kasMasuk ?? null), 'Kumulatif', `bulan ini ${rpS(x.kas?.kasMasukBulan ?? null)}`)}${kc('Rata skor asesmen', 'chart', x.rataSkorAsesmen6Bulan ?? '-', '6 bulan', 'tukang dinilai')}</div>
        ${kartu('Permintaan tukang', 'Penyaluran tukang ke proyek unit.', `<table class="ut"><tr><th>Proyek / paket</th><th>Dari</th><th>Status</th><th class="num">Ditugaskan</th><th>Periode</th></tr>${pm.map((m) => `<tr><td><b>${esc(m.proyek || '-')}</b><div class="small muted">${esc(m.nomor)}${m.paket ? ' · ' + esc(m.paket) : ''}</div></td><td>${esc(nama[m.unit_kode] || m.unit_kode)}</td><td>${hpS(m.status, ['Terpenuhi'], [])}</td><td class="num">${angka(m.ditugaskan)} / ${angka(m.butuh)}</td><td class="small">${tglPendek(m.mulai)} – ${tglPendek(m.selesai)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Tidak ada permintaan berjalan.</td></tr>'}</table>`)}`;
    }
  } else {
    const x = d.bn;
    if (!x) isi = `${kepala('Proyek & Pekerjaan', 'Bangun Nusa.')}${tabs}${gagal('BN', 'website Bangun Nusa')}`;
    else {
      const b = ringkasBN(x), od = x.orderTerbaru || [];
      isi = `${kepala('Proyek & Pekerjaan', 'Bangun Nusa · order material dari unit grup.')}${tabs}
        <div class="kpi4">${kc('Order berjalan', 'truck', angka(b.orderAktif), 'Order', `${angka(b.orderMasuk)} menunggu diproses`)}${kc('Material diterima unit', 'swap', rpS(b.nilaiDiterima), 'Kumulatif', 'nilai barang sampai')}
        ${kc('Tagihan internal belum lunas', 'receipt', rpS(b.belumLunas), 'Antar unit', `total ${rpS(b.totalTagihan)}`)}${kc('Penjualan umum', 'cart', rpS(x.penjualanUmum?.total), 'Kumulatif', `bulan ini ${rpS(x.penjualanUmum?.bulanIni)}`)}</div>
        ${kartu('Order material', 'Order dari Natara, TAJAMA, dan ATI (yang berjalan di atas).', `<table class="ut"><tr><th>Order</th><th>Unit</th><th>Status</th><th>Tanggal</th><th class="num">Nilai</th></tr>${od.map((o) => `<tr><td><b>${esc(o.nomor)}</b><div class="small muted">${esc(o.proyek || '')}</div></td><td>${esc(nama[o.unit_kode] || o.unit_kode)}</td><td>${hpS(LABEL_ORDER[o.status] || o.status, ['Selesai'], ['Ditolak'])}</td><td class="small">${tglPendek(o.dibuat)}</td><td class="num">${o.nilai != null ? rpS(o.nilai) : '-'}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Belum ada order.</td></tr>'}</table>`)}`;
    }
  }
  return halaman(user, 'Proyek & Pekerjaan', 'proyek', isi);
}

function bagianBN(d, nama) {
  const bn = d.bn, b = ringkasBN(bn);
  const unitKode = [...new Set([...bn.order.map((x) => x.unit_kode), ...bn.tagihanInternal.map((x) => x.ke_unit)])];
  const baris = unitKode.map((k) => {
    const o = bn.order.filter((x) => x.unit_kode === k), v = bn.tagihanInternal.filter((x) => x.ke_unit === k);
    const n = (s) => o.filter((x) => s.includes(x.status)).reduce((a, x) => a + x.n, 0);
    return `<tr><td><div class="u">${mono(k, 30)}<b>${esc(nama[k] || k)}</b></div></td><td class="num">${n(['masuk'])}</td><td class="num">${n(['diterima', 'sebagian'])}</td><td class="num">${n(['selesai', 'ada_selisih'])}</td>
      <td class="num">${rpS((bn.nilaiDiterimaPerUnit.find((x) => x.unit_kode === k) || {}).diterima)}</td><td class="num">${rpS(v.filter((x) => x.status === 'belum').reduce((a, x) => a + x.total, 0))}</td><td class="num">${rpS(v.filter((x) => x.status === 'lunas').reduce((a, x) => a + x.total, 0))}</td></tr>`;
  }).join('');
  return `<h3 style="margin:26px 0 12px">Material Bangun Nusa</h3><p class="small muted" style="margin:-6px 0 12px">Material dari Bangun Nusa ke unit dicatat sebagai jual-beli nyata, terpisah dari penjualan umum.</p>
    <div class="kpi4">${kc('Penjualan umum (eksternal)', 'cart', rpS(bn.penjualanUmum.total), 'Kumulatif', `bulan ini ${rpS(bn.penjualanUmum.bulanIni)}`)}${kc('Material diterima unit', 'truck', rpS(b.nilaiDiterima), 'Internal', 'nilai barang sampai di unit')}
    ${kc('Tagihan internal belum lunas', 'receipt', rpS(b.belumLunas), 'Antar unit', `total tagihan ${rpS(b.totalTagihan)}`)}${kc('Order unit berjalan', 'swap', angka(b.orderAktif), 'Order', `${b.orderMasuk} menunggu diputuskan`)}</div>
    <div class="cols"><div class="card"><div class="ch"><div><h3>Per unit pemesan</h3><p>Order material dan tagihan internal.</p></div></div><div class="tablewrap"><table class="ut"><tr><th>Unit</th><th class="num">Menunggu</th><th class="num">Dilayani</th><th class="num">Selesai</th><th class="num">Nilai diterima</th><th class="num">Belum lunas</th><th class="num">Lunas</th></tr>
    ${baris || '<tr><td colspan="7" class="empty">Belum ada transaksi antar unit.</td></tr>'}</table></div></div>
    <div class="card"><div class="ch"><div><h3>Order terbaru</h3><p>10 order material terakhir.</p></div></div>${bn.orderTerbaru.slice(0, 10).map((o) =>
    `<div class="al"><span class="d" style="background:#6FA57F"></span><span><b>${esc(o.nomor)}</b> · ${esc(nama[o.unit_kode] || o.unit_kode)}<br><span class="muted">${esc(o.proyek)} · ${esc(LABEL_ORDER[o.status] || o.status)}</span></span></div>`).join('') || '<p class="empty small">Belum ada order.</p>'}</div></div>`;
}

const ST_TU = { Ditagihkan: '', 'Bukti ditolak': 'er', Dibayar: 'ok' };
export async function antarUnit(env, user, url) {
  const d = await muat(env, url);
  const nama = Object.fromEntries(d.units.map((u) => [u.kode, u.nama]));
  const ta = tagihanAntar(d), buka = ta.filter((t) => t.terbuka), telat = buka.filter((t) => t.telat);
  const bulan = hariIniWita().slice(0, 7), sum = (l, f = (t) => t.nominal) => l.reduce((a, t) => a + (Number(f(t)) || 0), 0);
  const lunasBulan = ta.filter((t) => t.status === 'Dibayar' && String(t.bayar_tanggal || '').slice(0, 7) === bulan);
  const belumCek = ta.filter((t) => t.status === 'Dibayar' && t.dicek === 0);
  const KEL = [['0–30 hari', (u) => u <= 30], ['31–60 hari', (u) => u > 30 && u <= 60], ['> 60 hari', (u) => u > 60]];
  const pembayar = [...new Set(buka.map((t) => t.unit))];
  const aging = pembayar.map((k) => { const l = buka.filter((t) => t.unit === k);
    return `<tr><td><div class="u">${mono(k, 30)}<b>${esc(nama[k] || k)}</b></div></td>${KEL.map(([, f], i) => { const v = sum(l.filter((t) => f(t.umur ?? 0))); return `<td class="num"${i === 2 && v ? ' style="color:#A4372A;font-weight:700"' : ''}>${v ? rpS(v) : '—'}</td>`; }).join('')}
      <td class="num" style="${l.some((t) => t.telat) ? 'color:#A4372A' : ''}">${l.filter((t) => t.telat).length || '—'}</td><td class="num"><b>${rpS(sum(l))}</b></td></tr>`; }).join('');
  const penagih = [...new Set(ta.map((t) => t.dari))], semuaPembayar = [...new Set(ta.map((t) => t.unit))];
  const matriks = penagih.map((a) => `<tr><td><div class="u">${mono(a, 26)}<b>${esc(nama[a] || a)}</b></div></td>${semuaPembayar.map((b) => { const l = ta.filter((t) => t.dari === a && t.unit === b), o = l.filter((t) => t.terbuka);
    return `<td class="num">${l.length ? `${rpS(sum(l))}${o.length ? `<div class="small" style="color:#C0651C">terbuka ${rpS(sum(o))}</div>` : ''}` : '—'}</td>`; }).join('')}</tr>`).join('');
  const daftar = ta.slice(0, 80).map((t) => `<tr><td><b>${esc(t.nomor)}</b><div class="small muted">${esc(t.judul || '')}${t.ref_lokal ? ' · ' + esc(t.ref_lokal) : ''}</div></td>
    <td>${esc(nama[t.dari] || t.dari)} → ${esc(nama[t.unit] || t.unit)}</td><td class="num">${rpS(t.nominal)}</td><td>${tglPendek(t.tanggal)}</td>
    <td${t.telat ? ' style="color:#A4372A;font-weight:700"' : ''}>${t.jatuh_tempo ? tglPendek(t.jatuh_tempo) + (t.telat ? ' · lewat' : '') : '-'}</td>
    <td><span class="hp2 ${ST_TU[t.status] ?? ''}">${esc(t.status)}</span>${t.status === 'Dibayar' && t.dicek === 0 ? '<div class="small" style="color:#C0651C">bukti belum dicek</div>' : ''}${t.status === 'Dibayar' ? `<div class="small muted">${tglPendek(t.bayar_tanggal)}</div>` : ''}</td>
    <td class="num">${t.terbuka ? `${t.umur ?? 0} hr` : '—'}</td></tr>`).join('');
  const isi = `${kepala('Transaksi Antar Unit', 'Seluruh tagihan antar unit MAW Group, dibaca dari website unit penagih. Pembayaran dilakukan di Keuangan unit pembayar dengan bukti transfer.')}
    <div class="kpi4">${kc('Tagihan terbuka', 'receipt', rpS(sum(buka)), `${buka.length} tagihan`, 'belum dibayar unit')}
    ${kc('Lewat jatuh tempo', 'alert', rpS(sum(telat)), `${telat.length} tagihan`, telat.length ? 'perlu ditindaklanjuti' : 'tidak ada')}
    ${kc('Dibayar bulan ini', 'wallet', rpS(sum(lunasBulan, (t) => t.bayar_nominal || t.nominal)), namaBulan(), `${lunasBulan.length} pembayaran`)}
    ${kc('Bukti belum dicek', 'shield', angka(belumCek.length), 'Unit penagih', 'pembayaran masuk menunggu dicek')}</div>
    <div class="cols half"><div class="card"><div class="ch"><div><h3>Umur tagihan terbuka</h3><p>Per unit pembayar, dihitung dari tanggal tagihan.</p></div></div>
      <div class="tablewrap"><table class="ut"><tr><th>Unit pembayar</th>${KEL.map(([l]) => `<th class="num">${l}</th>`).join('')}<th class="num">Telat</th><th class="num">Total</th></tr>${aging || '<tr><td colspan="6" class="empty">Tidak ada tagihan terbuka.</td></tr>'}</table></div></div>
    <div class="card"><div class="ch"><div><h3>Matriks penagih → pembayar</h3><p>Total tagihan (tidak termasuk yang dibatalkan).</p></div></div>
      <div class="tablewrap"><table class="ut"><tr><th>Penagih \\ Pembayar</th>${semuaPembayar.map((b) => `<th class="num">${esc(nama[b] || b)}</th>`).join('')}</tr>${matriks || '<tr><td class="empty">Belum ada tagihan antar unit.</td></tr>'}</table></div></div></div>
    <div class="card" style="margin-top:18px"><div class="ch"><div><h3>Daftar tagihan</h3><p>${ta.length > 80 ? '80 terbaru dari ' + ta.length : ta.length + ' tagihan'} · terbuka di atas.</p></div></div>
      <div class="tablewrap"><table class="ut"><tr><th>Tagihan</th><th>Dari → ke</th><th class="num">Nominal</th><th>Tanggal</th><th>Jatuh tempo</th><th>Status</th><th class="num">Umur</th></tr>${daftar || '<tr><td colspan="7" class="empty">Belum ada tagihan antar unit.</td></tr>'}</table></div></div>
    ${(() => { const lg = riwayatAntar(d); const warna = { Membayar: 'ok', 'Bukti sesuai': 'ok', 'Menolak bukti': 'er', Membatalkan: 'er' };
      return `<div class="card" style="margin-top:18px"><div class="ch"><div><h3>Riwayat aktivitas</h3><p>Siapa menagih, membayar, menyetujui, menolak, atau membatalkan — ${lg.length > 60 ? '60 terbaru' : lg.length + ' aktivitas'}. Waktu WITA.</p></div></div>
      <div class="tablewrap"><table class="ut"><tr><th>Waktu</th><th>Unit</th><th>Aktivitas</th><th>Tagihan</th><th>Ke / dari</th><th class="num">Nominal</th><th>Oleh</th><th>Keterangan</th></tr>
      ${lg.slice(0, 60).map((x) => `<tr><td class="small" style="white-space:nowrap">${esc(x.w)}</td><td>${esc(nama[x.pelaku] || x.pelaku)}</td><td><span class="hp2 ${warna[x.aksi] || ''}">${esc(x.aksi)}</span></td><td style="white-space:nowrap"><b>${esc(x.nomor)}</b></td><td>${esc(nama[x.mitra] || x.mitra || '-')}</td><td class="num">${x.nominal ? rpS(x.nominal) : '—'}</td><td>${esc(x.oleh || '-')}</td><td class="small muted">${esc(x.ket || '')}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Belum ada aktivitas tercatat. Aktivitas mulai tercatat sejak pembaruan ini.</td></tr>'}</table></div></div>`; })()}
    ${d.bn ? bagianBN(d, nama) : `<div class="alert err" style="margin-top:18px">Data Bangun Nusa belum terbaca: ${esc(d.data.BN?.pesan || 'website Bangun Nusa belum tersambung')}</div>`}`;
  return halaman(user, 'Transaksi Antar Unit', 'antar', isi);
}

// ===================== Laporan Direksi (cetak/PDF & Excel) =====================
function dataLaporan(d) {
  const nama = Object.fromEntries(d.units.map((u) => [u.kode, u.nama]));
  const g = totalGrup(d), ta = tagihanAntar(d), buka = ta.filter((t) => t.terbuka);
  const umurKel = (u) => (u <= 30 ? 0 : u <= 60 ? 1 : 2);
  const aging = [...new Set(buka.map((t) => t.unit))].map((k) => { const l = buka.filter((t) => t.unit === k); const b = [0, 0, 0]; for (const t of l) b[umurKel(t.umur ?? 0)] += t.nominal; return { unit: nama[k] || k, b, telat: l.filter((t) => t.telat).length, total: b[0] + b[1] + b[2] }; });
  const proyek = [];
  for (const p of d.nk?.projects || []) if (p.status !== 'CLOSED') proyek.push({ unit: 'Natara', nama: p.name, status: p.scheduleStatus === 'DELAY' ? 'Terlambat' : 'Sesuai jadwal', progres: p.progress, nilai: p.contract, ket: p.client || '' });
  for (const p of d.daarp?.daftarProyek || []) if (p.status === 'Aktif') proyek.push({ unit: nama.DAARP || 'Ruaka Studio', nama: `${p.kode} ${p.nama}`, status: p.tahap || p.status, progres: p.progres, nilai: p.nilai, ket: p.target ? `target ${p.target}` : '' });
  for (const j of d.tjm?.daftarPekerjaan || []) if (!['Lunas', 'Batal', 'Selesai'].includes(j.status)) proyek.push({ unit: 'TAJAMA', nama: `${j.number || ''} ${j.title || j.nama || ''}`.trim(), status: j.status, progres: j.progress ?? j.progres ?? null, nilai: j.contract_value ?? j.nilai ?? null, ket: j.sumber || '' });
  return { nama, g, ta, buka, aging, proyek, alert: alerts(d).map(([, a]) => a.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()) };
}

export async function laporan(env, user, url) {
  const d = await muat(env, url), L = dataLaporan(d), g = L.g, nama = L.nama;
  const r = (v) => (v === null || v === undefined ? '—' : rp(v));
  const tgl = witaNow().toISOString().slice(0, 10);
  const baris = d.units.map((u) => { const k = g.per[u.kode]; return k ? `<tr><td>${esc(u.nama)}</td><td class="n">${r(k.pendBulan)}</td><td class="n">${r(k.biayaBulan)}</td><td class="n">${r(k.pend)}</td><td class="n">${r(k.biaya)}</td><td class="n">${r(k.piutang)}</td><td class="n">${r(k.berjalan)}</td></tr>` : ''; }).join('');
  const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laporan Grup MAW ${tgl}</title>
<style>*{box-sizing:border-box}body{font:12.5px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1a1a1a;background:#f2f2ef;margin:0;padding:20px}
.doc{background:#fff;max-width:1000px;margin:auto;padding:36px 40px;border-radius:10px}h1{margin:0;font-size:22px;color:#17323C}h2{font-size:15px;color:#17323C;margin:26px 0 8px;border-bottom:2px solid #17323C;padding-bottom:4px}
.hd{display:flex;justify-content:space-between;align-items:center;gap:16px}.hd img{height:46px}.m{color:#666}
table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;border-bottom:1px solid #e2e2e2;text-align:left;vertical-align:top}th{background:#f4f5f3;font-size:11px;text-transform:uppercase;letter-spacing:.04em}.n{text-align:right;white-space:nowrap}
tr.tot td{font-weight:700;border-top:2px solid #17323C}tr.el td{color:#A4372A}.k4{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.k4 div{border:1px solid #e2e2e2;border-radius:8px;padding:10px}.k4 b{display:block;font-size:17px;color:#17323C}
ul{margin:6px 0;padding-left:18px}.bar{max-width:1000px;margin:0 auto 12px;display:flex;justify-content:flex-end;gap:8px}.bar a,.bar button{font:inherit;background:#17323C;color:#fff;border:0;border-radius:8px;padding:9px 14px;cursor:pointer;text-decoration:none}.bar a.s{background:#fff;color:#17323C;border:1px solid #17323C}
@media print{body{background:#fff;padding:0}.doc{padding:10px}.bar{display:none}h2{break-after:avoid}tr{break-inside:avoid}}
@media(max-width:700px){body{padding:10px}.doc{padding:18px}.k4{grid-template-columns:1fr 1fr}.wrap{overflow-x:auto}.bar{flex-wrap:wrap}}</style></head><body>
<div class="bar"><a class="s" href="/holding/keuangan">← Kembali</a><a class="s" href="/holding/laporan.xlsx">Unduh Excel</a><button onclick="window.print()">Cetak / Simpan PDF</button></div>
<div class="doc"><div class="hd"><div><h1>Laporan Grup MAW</h1><div class="m">Posisi per ${esc(tglPanjang())} · bulan berjalan ${esc(namaBulan())} · dibaca langsung dari website setiap unit</div></div><img src="/logo/maw.webp" alt="MAW Group"></div>
<h2>Ringkasan konsolidasi</h2>
<div class="k4"><div><span class="m">Pendapatan bulan ini</span><b>${r(g.pendBulan)}</b></div><div><span class="m">Biaya bulan ini</span><b>${r(g.biayaBulan)}</b></div><div><span class="m">Piutang ke pihak luar</span><b>${r(g.piutang)}</b></div><div><span class="m">Kontrak & pesanan berjalan</span><b>${r(g.berjalan)}</b></div></div>
<h2>Keuangan per unit</h2><div class="wrap"><table><tr><th>Unit</th><th class="n">Pendapatan bln ini</th><th class="n">Biaya bln ini</th><th class="n">Pendapatan kumulatif</th><th class="n">Biaya kumulatif</th><th class="n">Piutang</th><th class="n">Berjalan</th></tr>${baris}
<tr><td>Total bruto</td><td class="n">${r(g.bruto.pendBulan)}</td><td class="n">${r(g.bruto.biayaBulan)}</td><td class="n">${r(g.bruto.pend)}</td><td class="n">${r(g.bruto.biaya)}</td><td class="n">${r(g.bruto.piutang)}</td><td class="n">${r(g.berjalan)}</td></tr>
<tr class="el"><td>Eliminasi antar unit</td><td class="n">−${r(g.el.pendBulan)}</td><td class="n">−${r(g.el.biayaBulan)}</td><td class="n">−${r(g.el.pend)}</td><td class="n">−${r(g.el.biaya)}</td><td class="n">−${r(g.el.piutang)}</td><td class="n">—</td></tr>
<tr class="tot"><td>Konsolidasi grup</td><td class="n">${r(g.pendBulan)}</td><td class="n">${r(g.biayaBulan)}</td><td class="n">${r(g.pend)}</td><td class="n">${r(g.biaya)}</td><td class="n">${r(g.piutang)}</td><td class="n">${r(g.berjalan)}</td></tr></table></div>
<h2>Tagihan antar unit terbuka</h2><p class="m">${L.buka.length} tagihan · ${r(L.buka.reduce((a, t) => a + t.nominal, 0))}${L.buka.some((t) => t.telat) ? ` · <b style="color:#A4372A">${L.buka.filter((t) => t.telat).length} lewat jatuh tempo</b>` : ''}</p>
${L.aging.length ? `<div class="wrap"><table><tr><th>Unit pembayar</th><th class="n">0–30 hari</th><th class="n">31–60 hari</th><th class="n">&gt; 60 hari</th><th class="n">Telat</th><th class="n">Total</th></tr>${L.aging.map((a) => `<tr><td>${esc(a.unit)}</td><td class="n">${r(a.b[0])}</td><td class="n">${r(a.b[1])}</td><td class="n">${r(a.b[2])}</td><td class="n">${a.telat || '—'}</td><td class="n"><b>${r(a.total)}</b></td></tr>`).join('')}</table></div>` : '<p>Tidak ada tagihan antar unit yang terbuka.</p>'}
<h2>Proyek & pekerjaan berjalan</h2>${L.proyek.length ? `<div class="wrap"><table><tr><th>Unit</th><th>Proyek / pekerjaan</th><th>Status / tahap</th><th class="n">Progres</th><th class="n">Nilai</th><th>Keterangan</th></tr>${L.proyek.map((p) => `<tr><td>${esc(p.unit)}</td><td>${esc(p.nama)}</td><td${p.status === 'Terlambat' ? ' style="color:#A4372A;font-weight:700"' : ''}>${esc(p.status || '-')}</td><td class="n">${p.progres === null || p.progres === undefined ? '—' : Math.round(p.progres) + '%'}</td><td class="n">${r(p.nilai)}</td><td class="m">${esc(p.ket)}</td></tr>`).join('')}</table></div>` : '<p>Belum ada data proyek berjalan.</p>'}
<h2>Perhatian</h2>${L.alert.length ? `<ul>${L.alert.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p>Tidak ada peringatan aktif.</p>'}
<p class="m" style="margin-top:24px">Angka asli tetap di website masing-masing unit. Konsolidasi mengeluarkan transaksi antar unit agar tidak terhitung dua kali. Dicetak oleh ${esc(user.nama || user.username || '')}.</p></div></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}

export async function laporanXlsx(env, user, url) {
  const d = await muat(env, url), L = dataLaporan(d), g = L.g;
  const n = (v) => (v === null || v === undefined ? '' : Math.round(Number(v) || 0));
  const tgl = witaNow().toISOString().slice(0, 10);
  const keu = [['Laporan Grup MAW — posisi per ' + tgl], [], ['Unit', 'Pendapatan bulan ini', 'Biaya bulan ini', 'Pendapatan kumulatif', 'Biaya kumulatif', 'Piutang', 'Kontrak berjalan']];
  for (const u of d.units) { const k = g.per[u.kode]; if (k) keu.push([u.nama, n(k.pendBulan), n(k.biayaBulan), n(k.pend), n(k.biaya), n(k.piutang), n(k.berjalan)]); }
  keu.push(['Total bruto', n(g.bruto.pendBulan), n(g.bruto.biayaBulan), n(g.bruto.pend), n(g.bruto.biaya), n(g.bruto.piutang), n(g.berjalan)]);
  keu.push(['Eliminasi antar unit', -n(g.el.pendBulan), -n(g.el.biayaBulan), -n(g.el.pend), -n(g.el.biaya), -n(g.el.piutang), '']);
  keu.push(['Konsolidasi grup', n(g.pendBulan), n(g.biayaBulan), n(g.pend), n(g.biaya), n(g.piutang), n(g.berjalan)]);
  const tg = [['Nomor', 'Penagih', 'Pembayar', 'Judul', 'Nominal', 'Tanggal', 'Jatuh tempo', 'Status', 'Umur (hari)', 'Lewat jatuh tempo', 'Tanggal bayar', 'Nominal bayar']];
  for (const t of L.ta) tg.push([t.nomor, L.nama[t.dari] || t.dari, L.nama[t.unit] || t.unit, t.judul, n(t.nominal), t.tanggal || '', t.jatuh_tempo || '', t.status, t.terbuka ? (t.umur ?? 0) : '', t.telat ? 'Ya' : '', t.bayar_tanggal || '', t.status === 'Dibayar' ? n(t.bayar_nominal || t.nominal) : '']);
  const pr = [['Unit', 'Proyek / pekerjaan', 'Status / tahap', 'Progres (%)', 'Nilai', 'Keterangan']];
  for (const p of L.proyek) pr.push([p.unit, p.nama, p.status || '', p.progres === null || p.progres === undefined ? '' : Math.round(p.progres), n(p.nilai), p.ket]);
  const al = [['Perhatian'], ...L.alert.map((a) => [a])];
  const isi = buatXlsx([
    { nama: 'Keuangan', baris: keu, judul: new Set([0, 2, keu.length - 1]), lebar: [28, 20, 18, 22, 20, 18, 20] },
    { nama: 'Tagihan antar unit', baris: tg, judul: new Set([0]), lebar: [18, 24, 24, 36, 14, 12, 12, 14, 11, 10, 12, 14] },
    { nama: 'Proyek berjalan', baris: pr, judul: new Set([0]), lebar: [20, 44, 22, 11, 18, 24] },
    { nama: 'Perhatian', baris: al, judul: new Set([0]), lebar: [110] },
  ]);
  return new Response(isi, { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename="laporan-grup-maw-${tgl}.xlsx"`, 'cache-control': 'private, no-store' } });
}


// ===================== Laporan Pelatihan (dari ATI) =====================
export async function laporanPelatihan(env, user, url) {
  const d = await muat(env, url);
  const list = d.ati?.laporanPelatihan || [];
  const pesan = url.searchParams.get('ok') ? `<div class="alert ok" style="margin-bottom:14px">${esc(url.searchParams.get('ok'))}</div>` : url.searchParams.get('err') ? `<div class="alert err" style="margin-bottom:14px">${esc(url.searchParams.get('err'))}</div>` : '';
  const kartu = (L) => `<div class="card" style="margin-bottom:16px" id="lp-${L.id}"><div class="ch"><div><h3>${esc(L.nama)} <span class="hp2 ${L.status_laporan === 'DIBACA' ? 'ok' : ''}">${L.status_laporan === 'DIBACA' ? 'Sudah dibaca' : 'Baru'}</span></h3>
      <p>${esc(L.skill || 'Umum')} · ${esc(L.mulai || '-')} s.d. ${esc(L.selesai || '-')} · Instruktur ${esc(L.instruktur || '-')} · ${esc(L.lokasi || '-')} · disusun ${esc(L.penyusun || '-')}, dikirim ${esc(String(L.dikirim_pada || '').slice(0, 10))}</p></div>
      <a class="btn sm sec" href="/holding/laporan-pelatihan/${L.id}/cetak" target="_blank" rel="noopener">${ikon('receipt', 14)} Cetak / PDF</a></div>
    <div class="row" style="gap:18px;flex-wrap:wrap;margin:4px 0 10px"><span><b>${L.peserta ?? 0}</b> peserta</span><span><b>${L.lulus ?? 0}</b> lulus</span><span>rata-rata nilai <b>${L.rata ?? '—'}</b></span>${L.biaya != null ? `<span>biaya <b>${rpS(L.biaya)}</b></span>` : ''}${L.dokumentasi ? `<a href="${esc(L.dokumentasi)}" target="_blank" rel="noopener">Dokumentasi</a>` : ''}</div>
    ${galeriFoto(L.foto)}
    ${FIELD_LAP.map(([k, l]) => (L[k] ? `<h4 style="margin:12px 0 4px">${esc(l)}</h4><p class="small" style="white-space:pre-wrap;margin:0">${esc(L[k])}</p>` : '')).join('')}
    ${L.catatan_direksi || L.dibaca_oleh ? `<div class="note2" style="margin-top:12px"><b>Tanggapan Direksi${L.dibaca_oleh ? ' — ' + esc(L.dibaca_oleh) : ''}</b>${esc(L.catatan_direksi || 'Sudah dibaca.')}</div>` : ''}
    <form method="post" action="/holding/laporan-pelatihan/${L.id}" style="margin-top:12px"><label class="small">Catatan / arahan Direksi (dikirim ke ATI)</label><textarea name="catatan" rows="2" maxlength="2000" style="width:100%">${esc(L.catatan_direksi || '')}</textarea>
      <button class="btn sm" style="margin-top:6px">${L.status_laporan === 'DIBACA' ? 'Perbarui catatan' : 'Tandai sudah dibaca'}</button></form></div>`;
  const baru = list.filter((x) => x.status_laporan === 'DIKIRIM'), lama = list.filter((x) => x.status_laporan !== 'DIKIRIM');
  const isi = `${kepala('Laporan Pelatihan', 'Laporan kegiatan pelatihan dari Akademi Tukang Indonesia: kegiatan, manfaat, output, dan yang didapat.')}${pesan}
    ${!d.ati ? `<div class="alert err">Data ATI belum terbaca: ${esc(d.data.ATI?.pesan || 'website ATI belum tersambung')}</div>` : ''}
    ${baru.length ? `<h3 style="margin:6px 0 12px">Belum dibaca (${baru.length})</h3>${baru.map(kartu).join('')}` : ''}
    ${lama.length ? `<h3 style="margin:18px 0 12px">Sudah dibaca</h3>${lama.map(kartu).join('')}` : ''}
    ${d.ati && !list.length ? '<div class="card"><p class="muted">Belum ada laporan pelatihan yang dikirim. ATI mengisinya di website ATI → Pelatihan → detail pelatihan → Laporan ke Direksi.</p></div>' : ''}`;
  return halaman(user, 'Laporan Pelatihan', 'latih', isi);
}

export async function cetakLaporanPelatihan(env, user, url, id) {
  const d = await muat(env, url);
  const L = (d.ati?.laporanPelatihan || []).find((x) => x.id === id);
  if (!L) return new Response('Laporan tidak ditemukan.', { status: 404 });
  return new Response(htmlCetakLaporan(L), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}

export async function tanggapiLaporanPelatihan(env, user, url, id, request) {
  const f = await request.formData();
  const unit = await env.DB.prepare("SELECT * FROM units WHERE kode = 'ATI'").first();
  const r = await kirimKeUnit(env, unit, '/api/sipatuo/laporan-pelatihan', { id, catatan: String(f.get('catatan') || '').slice(0, 2000), oleh: user.nama || user.username || 'Direksi' });
  return redirect(`/holding/laporan-pelatihan?segarkan=1&${r.ok ? 'ok' : 'err'}=${encodeURIComponent(r.ok ? 'Laporan ditandai sudah dibaca; catatan terkirim ke ATI.' : r.message || 'Gagal mengirim ke ATI.')}#lp-${id}`);
}
