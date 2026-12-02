// Uji MAW Group OS: dashboard holding membaca data KENDALI (:8788) dan Bangun Nusa (:8790).
const B = 'http://127.0.0.1:8787';
let lulus = 0, gagal = 0;
const cek = (n, c, i = '') => { if (c) { lulus++; console.log('✔', n); } else { gagal++; console.log('✘', n, String(i).slice(0, 400)); } };
async function req(path, { method = 'GET', form, cookie } = {}) {
  const headers = {}; if (cookie) headers.Cookie = cookie;
  let body; if (form) { body = new URLSearchParams(form); headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
  const r = await fetch(B + path, { method, headers, body, redirect: 'manual' });
  const sc = r.headers.get('set-cookie');
  return { status: r.status, loc: decodeURIComponent(r.headers.get('location') || ''), text: await r.text(), cookie: sc ? sc.split(';')[0] : null };
}
let r = await req('/');
cek('Beranda publik ditutup → login', r.status === 303 && r.loc === '/login', r.loc);
cek('Halaman unit publik tidak ada', (await req('/natara')).status === 404);
cek('Holding tanpa login → login', (await req('/holding/proyek')).loc === '/login');
r = await req('/setup', { method: 'POST', form: { nama: 'Direktur Utama', username: 'admin', password: 'admin12345', kode: process.env.SETUP || '' } });
let SA = r.cookie;
if (!SA) { r = await req('/login', { method: 'POST', form: { username: 'admin', password: 'admin12345' } }); SA = r.cookie; }
cek('Super Admin masuk', !!SA, r.status + ' ' + r.loc);
r = await req('/portal', { cookie: SA });
cek('Command Center tampil untuk Super Admin', r.text.includes('Executive Command Center') && r.text.includes('MAW GROUP'), r.text.slice(0, 200));
cek('Data Bangun Nusa terbaca (penjualan & transaksi antar unit)', r.text.includes('Transaksi antar unit') && /Tersambung/.test(r.text) && !r.text.includes('Website Bangun Nusa belum tersambung'), (r.text.match(/Gagal dibaca[^<]*|title="[^"]*"/g) || []).join(' '));
cek('Data KENDALI terbaca', !r.text.includes('Data Natara belum terbaca'), (r.text.match(/title="[^"]*"/g) || []).join(' '));
cek('AZETTA & HERFEE terdaftar sebagai unit', r.text.includes('AZETTA') && r.text.includes('HERFEE'));
r = await req('/holding/antar-unit', { cookie: SA });
cek('Halaman transaksi antar unit menampilkan tagihan TAJAMA', r.text.includes('TAJAMA') && r.text.includes('Rp 7.320.000'), (r.text.match(/Rp [\d.]+/g) || []).join(' '));
r = await req('/holding/proyek', { cookie: SA });
cek('Halaman proyek Natara terbaca', r.text.includes('Dibaca dari KENDALI') && !r.text.includes('belum terbaca'), r.text.match(/alert err[^<]*<[^<]*/)?.[0]);
r = await req('/holding/unit?segarkan=1', { cookie: SA });
cek('Business Units + segarkan data', r.text.includes('Business Units') && r.text.includes('Bangun Nusa'));
console.log(`\n${lulus} lulus, ${gagal} gagal`);
