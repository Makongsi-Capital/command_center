// Uji login Sipatuo memakai password KENDALI (Sipatuo :8787, KENDALI :8788).
const S = 'http://127.0.0.1:8787', K = 'KUNCI-UJI-LOKAL-GANTI';
let lulus = 0, gagal = 0;
const cek = (n, c, i = '') => { if (c) { lulus++; console.log('✔', n); } else { gagal++; console.log('✘', n, String(i).slice(0, 300)); } };
async function req(path, { method = 'GET', form, cookie } = {}) {
  const headers = {}; if (cookie) headers.Cookie = cookie;
  let body; if (form) { body = new URLSearchParams(form); headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
  const r = await fetch(S + path, { method, headers, body, redirect: 'manual' });
  const sc = r.headers.get('set-cookie');
  return { status: r.status, loc: decodeURIComponent(r.headers.get('location') || ''), text: await r.text(), cookie: sc ? sc.split(';')[0] : null };
}
const SA = (await req('/setup', { method: 'POST', form: { nama: 'Administrator', username: 'admin', password: 'admin12345', kode: 'KUNCI-UJI-LOKAL-GANTI' } })).cookie;
cek('Super Admin login dengan password Sipatuo', !!SA);
let r = await req('/admin/users/impor', { method: 'POST', cookie: SA, form: { data: 'budi.sm\tBudi\tNK\tSite Manager\noff1\tOff\tNK', aksi: 'simpan' } });
cek('Impor tanpa link aktivasi', r.loc.includes('2 akun baru') && !r.text.includes('aktivasi'), r.loc);

r = await req('/login', { method: 'POST', form: { username: 'BUDI.SM', password: 'rahasia123' } });
const budi = r.cookie;
cek('Karyawan login pakai password KENDALI', r.loc === '/portal' && !!budi, r.loc);
r = await req('/portal', { cookie: budi });
cek('Karyawan satu unit langsung dibawa ke Natara', r.status === 303 && r.loc.endsWith('/masuk/NK'), r.status + ' ' + r.loc);
r = await req('/masuk/NK', { cookie: budi });
cek('Lalu diteruskan ke KENDALI dengan tiket SSO', r.status === 303 && r.loc.includes('/sso?t='), r.status + ' ' + r.loc.slice(0, 80));
r = await req('/portal?tetap=1', { cookie: budi });
cek('Halaman portal tetap bisa dibuka lewat Beranda', r.text.includes('Masuk ke Natara Konstruksi'));
r = await req('/login', { method: 'POST', form: { username: 'budi.sm', password: 'salah12345' } });
cek('Password KENDALI salah ditolak', r.loc.includes('err='));
r = await req('/login', { method: 'POST', form: { username: 'nonaktif1', password: 'rahasia123' } });
cek('Akun nonaktif di KENDALI ditolak', r.loc.includes('err='));

r = await req('/login', { method: 'POST', form: { username: 'sari.baru', password: 'rahasia123' } });
cek('Karyawan KENDALI yang belum diimpor: akun dibuat otomatis', r.loc === '/portal' && !!r.cookie, r.loc);
r = await req('/admin/users', { cookie: SA });
cek('Akun otomatis punya akses NK sebagai QS', /Sari[\s\S]*?QS \(NK\)/.test(r.text) && r.text.includes('login via website unit'));
r = await req('/login', { method: 'POST', form: { username: 'tidakada', password: 'rahasia123' } });
cek('Username tidak ada di KENDALI ditolak & tidak dibuat', r.loc.includes('err=') && !(await req('/admin/users', { cookie: SA })).text.includes('tidakada'));

// Endpoint KENDALI langsung: tanpa tanda tangan ditolak
let k = await fetch(K + '/api/sipatuo/verify-login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'budi.sm', password: 'rahasia123' }) });
cek('KENDALI menolak permintaan tanpa tanda tangan', k.status === 401);
k = await fetch(K + '/api/sipatuo/verify-login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sipatuo-ts': '1', 'x-sipatuo-sig': 'x' }, body: '{}' });
cek('KENDALI menolak waktu kedaluwarsa', k.status === 401);
console.log(`\n${lulus} lulus, ${gagal} gagal`);
