// Tema bersama MAW Group (MAW Group OS, Bangun Nusa, ATI, DAARP).
// Gaya mengikuti "Executive Command Center": Manrope + DM Sans, sidebar teal gelap, kartu putih, hero sage.
// File ini identik di setiap repo (src/lib/tema.js). Ubah di satu tempat lalu salin ke repo lain.

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const MAW_URL = 'https://maw-group.natarakonstruksi.workers.dev';

// Header keamanan; font dari Google Fonts.
export const KEAMANAN = {
  'Content-Type': 'text/html; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; form-action 'self' https:; frame-ancestors 'none'",
};

const FONT = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&family=Manrope:wght@600;700;800&display=swap">';

// Ikon garis 24px (stroke = currentColor).
const P = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  layers: '<path d="M12 3 2 8l10 5 10-5-10-5Z"/><path d="m2 13 10 5 10-5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h12v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M16 13h2"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6Z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14a6 6 0 0 1 3.5 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
  truck: '<path d="M2 6h12v10H2z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/>',
  receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2Z"/><path d="M9 8h6M9 12h6"/>',
  tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9Z"/><circle cx="8" cy="8" r="1.5"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m14 6 4 4"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M9 12h6M9 16h4"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9Z"/>',
  alert: '<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17h.01"/>',
  book: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4Z"/><path d="M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6Z"/>',
  home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/>',
  send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4Z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  back: '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  map: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6Z"/><path d="m9 12 2 2 4-4"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2"/>',
  pin: '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  hammer: '<path d="m14 6 4 4"/><path d="m3 21 9-9"/><path d="M13 4 17 8l3-3-4-4Z"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21Z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
  coffee: '<path d="M4 8h13v5a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6Z"/><path d="M17 10h1a3 3 0 0 1 0 6h-1"/><path d="M8 2v3M12 2v3"/>',
};
export const ikon = (n, s = 18) => `<svg class="ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.grid}</svg>`;

// ---------- CSS dasar (komponen bersama) ----------
const CSS = `
:root{--bg:#F5F6F2;--card:#fff;--line:#E3E8E0;--line2:#EEF1EB;--ink:#21353D;--muted:#6D7D7E;--side:#17323C;--side-on:#28505C;--sage:#E6EBDF;--sage2:#D6DECB;--danger:#A23B2A;--warn:#8A5A00;--good:#2F6B4F;--r:14px}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font:14px/1.55 "DM Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--bg);-webkit-font-smoothing:antialiased}
h1,h2,h3,h4{font-family:Manrope,"DM Sans",system-ui,sans-serif;letter-spacing:-.02em;color:var(--ink);line-height:1.2}
h1{font-size:28px;font-weight:800;margin:0 0 6px}h2{font-size:21px;font-weight:800;margin:0 0 14px}h3{font-size:16px;font-weight:700;margin:0 0 8px}h4{font-size:14px;font-weight:700;margin:0 0 6px}
p{margin:0 0 10px}a{color:var(--accent);text-underline-offset:2px}
.ico{flex:none;vertical-align:-3px}
.logo{display:flex;gap:12px;align-items:center;text-decoration:none;color:#fff;padding:4px 8px 18px}
.logo b{font:800 15px/1.1 Manrope,sans-serif;letter-spacing:.05em;display:block;text-transform:uppercase}.logo small{font-size:9.5px;letter-spacing:.2em;color:#93ABAA;display:block;margin-top:3px;text-transform:uppercase}
.mark{display:grid;place-items:center;width:40px;height:40px;border-radius:11px;font:800 14px/1 Manrope,sans-serif;letter-spacing:.02em;flex:none}
.lg{display:inline-flex;align-items:center;justify-content:center;height:42px;padding:6px 10px;border-radius:11px;flex:none;box-shadow:0 0 0 1px rgba(0,0,0,.04)}.lg img{height:100%;width:auto;display:block}.lg.sm{height:30px;padding:4px 7px;border-radius:8px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;background:var(--accent);color:var(--accent-ink);border:1px solid var(--accent);border-radius:10px;padding:10px 16px;font:600 14px/1.2 "DM Sans",system-ui,sans-serif;text-decoration:none;cursor:pointer;transition:filter .15s,border-color .15s,background .15s;white-space:nowrap}
.btn:hover{filter:brightness(1.1)}.btn:disabled{opacity:.55;cursor:not-allowed}
.btn.sec{background:#fff;color:var(--ink);border-color:var(--line)}.btn.sec:hover{border-color:#B9C4BE;filter:none}
.btn.sm{padding:6px 11px;font-size:12.5px;border-radius:8px}.btn.danger{background:var(--danger);border-color:var(--danger);color:#fff}
.btn.ghost{background:transparent;border-color:transparent;color:var(--accent)}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:20px;box-shadow:0 1px 2px rgba(23,50,60,.04)}
.card>h3:first-child,.card>h2:first-child{margin-top:0}
.tag{display:inline-block;font-size:11px;font-weight:600;letter-spacing:.03em;color:var(--accent);background:var(--accent-soft);border-radius:999px;padding:3px 10px;margin-bottom:8px}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:10.5px;letter-spacing:.16em;color:var(--muted);font-weight:600;text-transform:uppercase}
.eyebrow.dot::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--accent)}
.muted{color:var(--muted)}.small{font-size:12.5px}.mini{font-size:11.5px}.right{text-align:right}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.sp{flex:1}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.three{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
section{padding:28px 0}ul.clean{padding-left:18px;margin:6px 0}ul.clean li{margin-bottom:4px}
table{width:100%;border-collapse:separate;border-spacing:0;background:var(--card);border:1px solid var(--line);border-radius:var(--r);overflow:hidden;margin-bottom:16px}
th,td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--line2);vertical-align:top;font-size:13.5px}
th{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600;background:#FAFBF8;white-space:nowrap}
tr:last-child>td{border-bottom:0}tbody tr:hover td,table tr:hover>td{background:#FBFCFA}
.card table{border:0;border-radius:0;margin:4px 0 12px;background:transparent}.card table th{background:transparent}.card table th:first-child,.card table td:first-child{padding-left:0}.card table th:last-child,.card table td:last-child{padding-right:0}.card .tablewrap{margin:0 -20px -20px}.card .tablewrap table{margin:0;width:100%}.card .tablewrap th{background:#FAFBF8}.card .tablewrap th:first-child,.card .tablewrap td:first-child{padding-left:20px}.card .tablewrap th:last-child,.card .tablewrap td:last-child{padding-right:20px}
.tablewrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
form .f{margin-bottom:14px}label{display:block;font-weight:600;font-size:12.5px;margin-bottom:5px;color:#3B4F56}
input,select,textarea{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font:inherit;font-size:14px;background:#fff;color:var(--ink);transition:border-color .15s,box-shadow .15s}
input:focus,select:focus,textarea:focus{outline:0;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
input[type=checkbox],input[type=radio]{width:auto;box-shadow:none}input[type=file]{padding:8px;background:#FAFBF8}
textarea{min-height:110px;resize:vertical}.hp{position:absolute;left:-9999px}
.alert{padding:12px 14px;border-radius:12px;margin-bottom:16px;border:1px solid transparent;font-size:13.5px}
.ok{background:#E8F1EA;color:#1F5A3E;border-color:#CFE3D4}.err{background:#F8E8E4;color:#7A2A1D;border-color:#EDCFC6}
.pill{display:inline-block;font-size:11.5px;font-weight:600;border-radius:999px;padding:3px 9px;background:#EEF0EC;color:#4A5A5E;white-space:nowrap}
.pill.baru,.pill.diajukan,.pill.masuk,.pill.disiapkan,.pill.nego,.pill.mandor{background:#FBEBD3;color:#7A4A0C}
.pill.diproses,.pill.disetujui,.pill.dikirim,.pill.aktif,.pill.lulus,.pill.terpenuhi,.pill.ditugaskan,.pill.mahir{background:#E3EFE8;color:#1F5A3E}
.pill.selesai,.pill.diterima,.pill.lunas,.pill.closed{background:#E4E9F0;color:#2C3A55}.pill.ditagih{background:#EEE4F5;color:#5A2A7A}
.pill.sebagian,.pill.ada_selisih,.pill.revisi_diminta,.pill.revisi,.pill.ditunda{background:#FFF3C9;color:#6B5300}
.pill.sampai,.pill.berjalan,.pill.review,.pill.terampil{background:#E1EBF6;color:#1F4A7A}
.pill.ditolak,.pill.dibatalkan,.pill.blacklist,.pill.open,.pill.terlambat{background:#F8E3DE;color:#7A2A1D}.pill.belum,.pill.draft,.pill.pemula{background:#EEF0EC;color:#5B6B70}
.kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px;margin-bottom:20px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:16px 18px;box-shadow:0 1px 2px rgba(23,50,60,.04)}
.kpi b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:800 22px/1.2 Manrope,sans-serif;letter-spacing:-.02em;margin-bottom:2px}.kpi span{color:var(--muted);font-size:12.5px}
.barrow{display:grid;grid-template-columns:120px 1fr 44px;gap:10px;align-items:center;margin:7px 0;font-size:13px}.barrow b{text-align:right}
.bar{height:8px;background:var(--line2);border-radius:6px;overflow:hidden}.bar i{display:block;height:100%;background:var(--accent);border-radius:6px}
.bad{color:var(--danger)}.warn{color:var(--warn)}.good{color:var(--good)}
.empty{text-align:center;color:var(--muted);padding:28px 12px}
hr{border:0;border-top:1px solid var(--line);margin:18px 0}
details>summary{cursor:pointer;font-weight:600}
@media(max-width:760px){.two,.three{grid-template-columns:1fr}h1{font-size:24px}.isi table:not(.tablewrap table){display:block;overflow-x:auto;-webkit-overflow-scrolling:touch}.isi .row{min-width:0}}
`;

// ---------- Kerangka aplikasi internal (sidebar) ----------
const CSS_APP = `
.app{display:grid;grid-template-columns:256px minmax(0,1fr);min-height:100vh}
.side{background:var(--side);color:#C9D6D6;padding:20px 14px 16px;position:sticky;top:0;height:100vh;overflow-y:auto;display:flex;flex-direction:column}
.side .mark{border:1px solid rgba(255,255,255,.3);color:#fff;background:rgba(255,255,255,.05)}
.ws{display:flex;gap:10px;align-items:center;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:10px 12px;margin:0 2px 6px;color:#fff;text-decoration:none}
.ws .mark{width:34px;height:34px;border-radius:9px;font-size:12px;background:var(--accent);border:0;color:var(--accent-ink)}.ws b{display:block;font-size:13px}.ws small{display:block;font-size:11px;color:#93ABAA}
.side h6{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#7F9A9B;margin:18px 12px 6px;font-weight:600}
.side nav{display:flex;flex-direction:column;gap:2px}
.side a.m{display:flex;align-items:center;gap:11px;color:#D3DEDD;text-decoration:none;padding:9px 12px;border-radius:10px;font-size:13.5px;font-weight:500}
.side a.m:hover{background:rgba(255,255,255,.06);color:#fff}.side a.m.on{background:var(--side-on);color:#fff;font-weight:600}
.side a.m.on::after{content:"";margin-left:auto;width:6px;height:6px;border-radius:50%;background:#C9DE8A}
.side .foot{margin-top:auto;padding:14px 6px 0;border-top:1px solid rgba(255,255,255,.1)}
.side .foot a,.side .foot button{display:flex;align-items:center;gap:10px;width:100%;color:#B8C8C8;text-decoration:none;font:500 12.5px "DM Sans",sans-serif;background:none;border:0;padding:7px 8px;border-radius:8px;cursor:pointer;text-align:left}
.side .foot a:hover,.side .foot button:hover{background:rgba(255,255,255,.06);color:#fff}
.main{min-width:0;display:flex;flex-direction:column}
.topbar{display:flex;align-items:center;gap:14px;padding:0 32px;height:64px;border-bottom:1px solid var(--line);background:rgba(250,251,247,.92);backdrop-filter:saturate(1.2) blur(8px);position:sticky;top:0;z-index:20}
.crumb{font-size:12.5px;color:var(--muted)}.crumb b{color:var(--ink);font-weight:600}.crumb i{font-style:normal;margin:0 8px;color:#B5C0BB}
.status{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)}.status::before{content:"";width:6px;height:6px;border-radius:50%;background:#6FA57F}
.avatar{width:34px;height:34px;border-radius:50%;background:var(--sage);display:grid;place-items:center;font:700 12px Manrope,sans-serif;color:var(--ink);text-decoration:none}
.isi{padding:28px 32px 56px;width:100%;max-width:1280px}
.isi>h2:first-child{font-size:26px;letter-spacing:-.03em;margin:0 0 18px}
.subnav{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 18px}
.foot-note{padding:20px 32px;font-size:11.5px;color:#93A09F;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
@media(max-width:980px){.app{grid-template-columns:1fr}.side{position:static;height:auto;padding:12px 12px 8px}.logo{padding:2px 6px 10px}.ws,.side h6,.side .foot small{display:none}
.side nav{flex-direction:row;overflow-x:auto;gap:4px;padding-bottom:6px;-webkit-overflow-scrolling:touch}.side nav a.m{flex:none;padding:7px 11px;font-size:12.5px}.side a.m.on::after{display:none}
.side .foot{display:flex;gap:4px;border:0;padding:6px 0 0;margin:0}.side .foot a,.side .foot button{width:auto}.topbar{padding:0 16px;height:56px}.isi{padding:20px 16px 40px}.foot-note{padding:16px}}
@media print{.side,.topbar,.foot-note{display:none}.app{display:block}.isi{padding:0}}
`;

// ---------- Halaman publik ----------
const CSS_PUB = `
.pub{background:#FBFBF8}.wrap{max-width:1180px;margin:0 auto;padding:0 24px}
.pnav{position:sticky;top:0;z-index:30;background:rgba(251,251,248,.86);backdrop-filter:saturate(1.2) blur(10px);border-bottom:1px solid rgba(227,232,224,.7)}
.pnav .wrap{display:flex;align-items:center;gap:22px;height:70px}
.pnav .brand{display:flex;align-items:center;gap:11px;text-decoration:none;color:var(--ink)}
.pnav .brand .mark{background:var(--side);color:#fff;width:38px;height:38px;border-radius:10px}
.pnav .brand b{font:800 15px/1.1 Manrope,sans-serif;letter-spacing:.04em;text-transform:uppercase;display:block}.pnav .brand small{display:block;font-size:9.5px;letter-spacing:.2em;color:var(--muted);text-transform:uppercase;margin-top:2px}
.pnav nav{display:flex;gap:22px;margin-left:12px}.pnav nav a{color:#4A5E64;text-decoration:none;font-size:14px;font-weight:500}.pnav nav a:hover{color:var(--ink)}
.hero2{padding:28px 0 8px}
.hero2 .panel{position:relative;overflow:hidden;background:linear-gradient(135deg,var(--sage) 0%,#EEF1E8 60%,#F3F5EF 100%);border:1px solid var(--sage2);border-radius:28px;padding:64px 56px;display:grid;grid-template-columns:1.15fr .85fr;gap:40px;align-items:center}
.hero2 h1{font-size:54px;line-height:1.04;letter-spacing:-.045em;margin:16px 0 18px;font-weight:800}.hero2 h1 span{color:#6E8378}
.hero2 .lead{font-size:17px;color:#4E6268;max-width:560px;margin:0 0 26px}
.hero2 .cta{display:flex;gap:10px;flex-wrap:wrap}.hero2 .btn{padding:13px 20px;font-size:14.5px;border-radius:12px}
.hero2 .stats{display:flex;gap:28px;margin-top:34px;flex-wrap:wrap}.hero2 .stats div{border-left:2px solid var(--sage2);padding-left:14px}
.hero2 .stats b{display:block;font:800 24px/1.1 Manrope,sans-serif;letter-spacing:-.02em}.hero2 .stats span{font-size:12px;color:var(--muted)}
.visual{position:relative;min-height:320px;display:grid;place-items:center}
.sec2{padding:84px 0}.sec2.alt{background:#fff;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.sec-head{max-width:680px;margin-bottom:36px}.sec-head h2{font-size:38px;letter-spacing:-.04em;line-height:1.1;margin:12px 0 12px}.sec-head p{font-size:16px;color:#55696E}
.feat{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:18px}
.feat .card{padding:24px;border-radius:18px;transition:transform .2s,box-shadow .2s}.feat a.card{text-decoration:none;color:inherit;display:block}
.feat a.card:hover{transform:translateY(-3px);box-shadow:0 14px 30px -18px rgba(23,50,60,.35)}
.fi{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:var(--accent-soft);color:var(--accent);margin-bottom:16px}
.feat h3{font-size:17px;margin:0 0 6px}.feat p{font-size:14px;color:#5B6E73;margin:0}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:18px;counter-reset:s}
.steps>div{position:relative;padding:22px;border-radius:18px;background:#fff;border:1px solid var(--line)}
.steps>div::before{counter-increment:s;content:"0" counter(s);font:800 13px Manrope,sans-serif;color:var(--accent);display:block;margin-bottom:12px;letter-spacing:.05em}
.steps h4{font-size:15.5px;margin:0 0 6px}.steps p{font-size:13.5px;color:#5B6E73;margin:0}
.band{background:var(--side);color:#D6E2E1;border-radius:24px;padding:46px 48px;display:grid;grid-template-columns:1.3fr 1fr;gap:28px;align-items:center}
.band h2{color:#fff;font-size:32px;letter-spacing:-.035em;margin:10px 0 10px}.band p{color:#B4C6C5}.band .eyebrow{color:#93ABAA}.band .eyebrow.dot::before{background:#C9DE8A}
.band .btn.sec{background:transparent;color:#fff;border-color:rgba(255,255,255,.35)}
.contact{display:grid;grid-template-columns:.9fr 1.1fr;gap:24px;align-items:start}
.cinfo{display:grid;gap:12px}.cinfo div{display:flex;gap:12px;align-items:flex-start;font-size:14px}.cinfo .fi{width:38px;height:38px;margin:0;border-radius:10px}
.pfoot{background:var(--side);color:#9DB2B2;padding:52px 0 30px;margin-top:0}.pfoot .wrap{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:28px}
.pfoot b{color:#fff;font-family:Manrope,sans-serif}.pfoot a{color:#C9D6D6;text-decoration:none;display:block;margin:6px 0;font-size:13.5px}.pfoot a:hover{color:#fff}
.pfoot .bottom{grid-column:1/-1;border-top:1px solid rgba(255,255,255,.1);padding-top:18px;margin-top:10px;font-size:12px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px}
.pfoot h6{font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:#7F9A9B;margin:0 0 10px}
.chip{text-decoration:none;display:inline-flex;align-items:center;gap:6px;background:#fff;border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:12.5px;color:#4A5E64;margin:0 6px 6px 0}
@media(max-width:600px){.pnav .wrap{gap:10px;padding:0 16px}.pnav .btn:not(.sec){display:none}.pnav .brand small{display:none}.wrap{padding:0 16px}.hero2 .panel{padding:32px 20px!important}.hero2 h1{font-size:32px!important}.hero2 .stats{gap:16px}.chip{white-space:normal}}
@media(max-width:900px){.hero2 .panel{grid-template-columns:1fr;padding:40px 24px;border-radius:22px}.hero2 h1{font-size:38px}.visual{min-height:220px}
.pnav nav{display:none}.sec2{padding:56px 0}.sec-head h2{font-size:28px}.band{grid-template-columns:1fr;padding:32px 24px}.contact{grid-template-columns:1fr}.pfoot .wrap{grid-template-columns:1fr}}
`;

// ---------- Halaman masuk / setup ----------
const CSS_AUTH = `
.auth{display:grid;grid-template-columns:1.05fr .95fr;min-height:100vh}
.auth .art{background:var(--side);color:#C9D6D6;padding:48px;display:flex;flex-direction:column;justify-content:space-between;position:relative;overflow:hidden}
.auth .art h2{color:#fff;font-size:40px;letter-spacing:-.045em;line-height:1.08;margin:18px 0 14px;max-width:460px}.auth .art h2 span{color:#8FA9A3}
.auth .art p{color:#A9BDBC;max-width:440px;font-size:15px}.auth .art .eyebrow{color:#93ABAA}.auth .art .eyebrow.dot::before{background:#C9DE8A}
.auth .art .ring{position:absolute;right:-120px;bottom:-120px;width:420px;height:420px;border-radius:50%;border:1px solid rgba(255,255,255,.08);box-shadow:0 0 0 60px rgba(255,255,255,.02),0 0 0 120px rgba(255,255,255,.015)}
.auth .form{display:grid;place-items:center;padding:40px 24px;background:var(--bg)}
.auth .box{width:min(400px,100%)}.auth .box h1{font-size:26px;letter-spacing:-.03em;margin:10px 0 6px}.auth .box>p{color:var(--muted);margin:0 0 22px}
.auth label{margin-top:14px}.auth button,.auth .btn{width:100%;margin-top:20px;padding:12px;border-radius:12px;font-size:14.5px}
.auth .err,.auth .ok{padding:11px 13px;border-radius:10px;margin:0 0 12px;font-size:13px}.auth .note{font-size:12.5px;color:var(--muted);margin-top:18px}
.auth .logo{color:#fff;padding:0}
@media(max-width:860px){.auth{grid-template-columns:1fr}.auth .art{display:none}}
`;

const kepalaHtml = (cfg, judul, robots, css) => `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(judul)}</title>${robots ? '<meta name="robots" content="noindex">' : ''}<meta name="theme-color" content="#17323C">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='#17323C'/><text x='32' y='41' font-family='Arial' font-weight='800' font-size='${cfg.singkat.length > 2 ? 20 : 26}' fill='#fff' text-anchor='middle'>${esc(cfg.singkat)}</text></svg>`)}">
${FONT}<style>:root{--accent:${cfg.accent};--accent-ink:${cfg.accentInk || '#fff'};--accent-soft:${cfg.accentSoft}}${CSS}${css}</style>`;

const inisial = (nama) => String(nama || '?').trim().split(/\s+/).slice(0, 2).map((s) => s[0]).join('').toUpperCase();

// cfg: { nama, singkat, sub, accent, accentSoft, accentInk?, beranda }
// menu: [[judulBagian, [[href, label, ikon, kunciAktif?], ...]], ...]
// cfg.logo: { k: 'daarp', latar: '#fff', kata: true } — logo dilayani di /logo/<k>.webp; kata = logo sudah memuat nama unit.
function merek(cfg, kecil = false) {
  const L = cfg.logo;
  if (!L) return '';
  return `<span class="lg${kecil ? ' sm' : ''}" style="background:${L.latar || '#fff'}"><img src="/logo/${L.k}.webp" alt="${esc(cfg.nama)}"></span>`;
}
const teksMerek = (cfg) => cfg.logo?.kata ? `<span><small style="margin-top:0">${esc(cfg.sub)}</small></span>` : `<span><b>${esc(cfg.nama)}</b><small>${esc(cfg.sub)}</small></span>`;

export function halamanApp({ cfg, judul, crumb, isi, user, aktif, menu, peran, akun = '', keluar = '/logout', kembaliMaw = true, statusTeks = '' }) {
  const nav = menu.filter(([, item]) => item.length).map(([bag, item]) => `${bag ? `<h6>${esc(bag)}</h6>` : ''}<nav>${item.map(([h, l, ik, key]) =>
    `<a class="m${(key || h) === aktif ? ' on' : ''}" href="${h}">${ikon(ik)}<span>${l}</span></a>`).join('')}</nav>`).join('');
  return `${kepalaHtml(cfg, `${judul} · ${cfg.nama}`, true, CSS_APP)}</head><body>
<div class="app"><aside class="side">
<a class="logo" href="${cfg.beranda}">${merek(cfg) || `<span class="mark">${esc(cfg.singkat)}</span>`}${teksMerek(cfg)}</a>
${nav}
<div class="foot">${akun ? `<a href="${akun}">${ikon('user', 16)}<span>${esc(user?.nama || 'Akun saya')}<small style="display:block;color:#7F9A9B;font-size:11px">${esc(peran || '')}</small></span></a>` : ''}
${kembaliMaw ? `<a href="${MAW_URL}/portal">${ikon('back', 16)}<span>MAW Group OS</span></a>` : ''}
<form method="post" action="${keluar}" style="margin:0"><button>${ikon('logout', 16)}<span>Keluar</span></button></form></div>
</aside><div class="main">
<header class="topbar"><div class="crumb">${esc(crumb || cfg.nama)}<i>/</i><b>${esc(judul)}</b></div><span class="sp"></span>
${statusTeks ? `<span class="status">${esc(statusTeks)}</span>` : ''}${akun ? `<a class="avatar" href="${akun}" title="${esc(user?.nama || '')}">${esc(inisial(user?.nama))}</a>` : ''}</header>
<main class="isi">${isi}</main>
<div class="foot-note"><span>${esc(cfg.nama)}${cfg.grup ? ' · Holding & Governance' : ' · bagian dari MAW Group'}</span><span>MAW GROUP OS · Built for a connected ecosystem.</span></div>
</div></div></body></html>`;
}

// nav: [[href, label]], cta: [href, label]
export function halamanPublik({ cfg, judul, deskripsi = '', isi, nav = [], cta, footer = {} }) {
  const tautan = footer.tautan || nav;
  return `${kepalaHtml(cfg, judul, false, CSS_PUB)}<meta name="description" content="${esc(deskripsi)}"><meta property="og:title" content="${esc(judul)}"><meta property="og:description" content="${esc(deskripsi)}"></head><body class="pub">
<header class="pnav"><div class="wrap"><a class="brand" href="/">${merek(cfg) || `<span class="mark">${esc(cfg.singkat)}</span>`}${cfg.logo?.kata ? '' : `<span><b>${esc(cfg.nama)}</b><small>${esc(cfg.sub)}</small></span>`}</a>
<nav>${nav.map(([h, l]) => `<a href="${h}">${esc(l)}</a>`).join('')}</nav><span class="sp"></span>
<a class="btn sec sm" href="/login">Masuk</a>${cta ? `<a class="btn sm" href="${cta[0]}">${esc(cta[1])}</a>` : ''}</div></header>
${isi}
<footer class="pfoot"><div class="wrap">
<div><div class="row" style="gap:11px;margin-bottom:12px">${merek(cfg) || `<span class="mark" style="background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);color:#fff">${esc(cfg.singkat)}</span>`}${cfg.logo?.kata ? '' : `<b style="font-size:16px">${esc(cfg.nama)}</b>`}</div>
<p style="max-width:380px;font-size:13.5px">${esc(footer.tentang || cfg.sub)}</p></div>
<div><h6>Jelajahi</h6>${tautan.map(([h, l]) => `<a href="${h}">${esc(l)}</a>`).join('')}<a href="/login">Masuk staf</a></div>
<div><h6>Kontak</h6>${(footer.kontak || []).filter(Boolean).map((k) => `<div style="font-size:13.5px;margin:6px 0;color:#C9D6D6">${k}</div>`).join('') || '<div style="font-size:13.5px">—</div>'}</div>
<div class="bottom"><span style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">© ${new Date().getFullYear()} ${esc(cfg.nama)}${cfg.grup ? '' : ` · bagian dari <a href="${MAW_URL}" style="display:inline-flex"><span class="lg sm"><img src="/logo/maw.webp" alt="MAW Group"></span></a>`}</span><span>Bergerak bersama. Bertumbuh dalam satu arah.</span></div>
</div></footer></body></html>`;
}

// Halaman masuk / setup / pesan singkat (layout terbelah).
export function halamanMasuk({ cfg, judul, isi, kiri }) {
  const k = kiri || {};
  return `${kepalaHtml(cfg, `${judul} · ${cfg.nama}`, true, CSS_AUTH)}</head><body>
<div class="auth"><div class="art"><a class="logo" href="/">${merek(cfg) || `<span class="mark" style="border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.05);color:#fff">${esc(cfg.singkat)}</span>`}${teksMerek(cfg)}</a>
<div><span class="eyebrow dot">${esc(k.eyebrow || 'MAW Group · Operating System')}</span><h2>${k.judul || 'Bergerak bersama.<br><span>Bertumbuh dalam satu arah.</span>'}</h2><p>${esc(k.teks || 'Satu akun untuk seluruh unit bisnis MAW Group.')}</p></div>
<div class="small" style="color:#7F9A9B">© ${new Date().getFullYear()} MAW Group</div><span class="ring"></span></div>
<div class="form"><div class="box">${isi}</div></div></div></body></html>`;
}
