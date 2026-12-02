// Uji impor pengguna + link aktivasi (database lokal kosong).
const B = 'http://127.0.0.1:8787';
let lulus = 0, gagal = 0;
const cek = (n, c, i = '') => { if (c) { lulus++; console.log('✔', n); } else { gagal++; console.log('✘', n, String(i).slice(0, 300)); } };
async function req(path, { method = 'GET', form, cookie } = {}) {
  const headers = {}; if (cookie) headers.Cookie = cookie;
  let body; if (form) { body = new URLSearchParams(form); headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
  const r = await fetch(B + path, { method, headers, body, redirect: 'manual' });
  const sc = r.headers.get('set-cookie');
  return { status: r.status, loc: decodeURIComponent(r.headers.get('location') || ''), text: await r.text(), cookie: sc ? sc.split(';')[0] : null, ref: r.headers.get('referrer-policy') };
}

const SA = (await req('/setup', { method: 'POST', form: { nama: 'Administrator', username: 'admin', password: 'admin12345', kode: 'KUNCI-UJI-LOKAL-GANTI' } })).cookie;
const data = 'username\tnama\tunit\trole\nadmin\tAdministrator\tNK\t\nfita\tFitra Maharani\tNK\tFinance\nyusril\tA. yusril Mahendra\t\tDrafter\naan\tAndi Muh Rifly Fauzan\tNK\tSite Manager';
let r = await req('/admin/users/impor', { method: 'POST', cookie: SA, form: { data: data + '\nx\tSalah\tNK', aksi: 'pratinjau' } });
cek('Pratinjau menandai username tidak valid', r.text.includes('Username 3–40') && !r.text.includes('Simpan &amp; buat link'));
r = await req('/admin/users/impor', { method: 'POST', cookie: SA, form: { data, aksi: 'pratinjau' } });
cek('Pratinjau: 3 baru, 1 sudah ada', r.text.includes('3 akun baru, 1 akun sudah ada') && r.text.includes('Karyawan'));
r = await req('/admin/users/impor', { method: 'POST', cookie: SA, form: { data, aksi: 'simpan' } });
const links = [...r.text.matchAll(/value="(http:\/\/127\.0\.0\.1:8787\/aktivasi\?t=[0-9a-f]{64})"/g)].map((x) => x[1]);
cek('3 link aktivasi tampil + teks siap kirim', links.length === 3 && r.text.includes('Teks siap kirim'), links.length);
r = await req('/admin/users', { cookie: SA });
cek('Daftar pengguna menandai belum aktivasi', (r.text.match(/belum aktivasi/g) || []).length === 3);
cek('Role: Drafter tak dikenal NK → Karyawan, Finance tetap', r.text.includes('Karyawan (NK)') && r.text.includes('Finance (NK)'));

r = await req('/login', { method: 'POST', form: { username: 'fita', password: 'apapun123' } });
cek('Akun belum aktivasi tidak bisa login', r.loc.includes('err='));
const tFita = links[0].replace('http://127.0.0.1:8787', '');
r = await req(tFita);
cek('Halaman aktivasi menyapa nama & username', r.text.includes('Fitra Maharani') && r.text.includes('fita') && r.ref === 'no-referrer');
const t = tFita.split('t=')[1];
r = await req('/aktivasi', { method: 'POST', form: { t, password: 'rahasia123', ulang: 'beda12345' } });
cek('Password tidak sama ditolak', r.loc.includes('tidak sama'));
r = await req('/aktivasi', { method: 'POST', form: { t, password: 'pendek', ulang: 'pendek' } });
cek('Password pendek ditolak', r.loc.includes('minimal 8'));
r = await req('/aktivasi', { method: 'POST', form: { t, password: 'rahasia123', ulang: 'rahasia123' } });
cek('Aktivasi → langsung masuk portal', r.status === 303 && r.loc === '/portal' && !!r.cookie);
const fita = r.cookie;
cek('Portal Fita menampilkan Natara', (await req('/portal', { cookie: fita })).text.includes('Masuk ke Natara Konstruksi'));
r = await req(tFita);
cek('Link yang sudah dipakai tidak berlaku', r.text.includes('Link tidak berlaku'));
r = await req('/aktivasi', { method: 'POST', form: { t, password: 'lain12345', ulang: 'lain12345' } });
cek('Link dipakai ulang tidak bisa ganti password', r.loc.startsWith('/aktivasi?t=x'));
cek('Login Fita dengan password sendiri', (await req('/login', { method: 'POST', form: { username: 'fita', password: 'rahasia123' } })).loc === '/portal');
cek('Token asal ditolak', (await req('/aktivasi?t=' + 'a'.repeat(64))).text.includes('Link tidak berlaku'));

// Link baru untuk akun yang sudah aktif (lupa password)
r = await req('/admin/users', { cookie: SA });
const idFita = r.text.match(/href="\/admin\/users\/(\d+)"><b>Fitra/)?.[1];
r = await req(`/admin/users/${idFita}/aktivasi`, { method: 'POST', cookie: SA });
const baru = r.text.match(/aktivasi\?t=([0-9a-f]{64})/)?.[1];
cek('Admin bisa buat link baru (lupa password)', !!baru);
r = await req('/aktivasi', { method: 'POST', form: { t: baru, password: 'baru12345', ulang: 'baru12345' } });
cek('Ganti password lewat link baru, sesi lama dikeluarkan', r.loc === '/portal' && (await req('/portal', { cookie: fita })).status === 303);
cek('Non-admin tidak bisa impor', (await req('/admin/users/impor', { cookie: r.cookie })).status === 403);
console.log(`\n${lulus} lulus, ${gagal} gagal`);
