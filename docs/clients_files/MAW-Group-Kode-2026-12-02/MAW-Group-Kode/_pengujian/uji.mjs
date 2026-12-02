// Uji alur Fase 1 portal Sipatuo terhadap wrangler dev lokal.
const B = 'http://127.0.0.1:8787';
let lulus = 0, gagal = 0;
const cek = (nama, kondisi, info = '') => { if (kondisi) { lulus++; console.log('✔', nama); } else { gagal++; console.log('✘', nama, info); } };

async function req(path, { method = 'GET', form, cookie, origin } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;
  let body;
  if (form) { body = new URLSearchParams(form); headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
  const r = await fetch(B + path, { method, headers, body, redirect: 'manual' });
  const text = await r.text();
  const sc = r.headers.get('set-cookie');
  return { status: r.status, loc: r.headers.get('location') || '', text, cookie: sc ? sc.split(';')[0] : null };
}

// Publik
let r = await req('/');
cek('Beranda tampil', r.status === 200 && r.text.includes('Bangun Nusa') && r.text.includes('Akademi Tukang Indonesia'));
r = await req('/bangun-nusa');
cek('Halaman unit Bangun Nusa', r.status === 200 && r.text.includes('Permintaan penawaran / pemesanan material'));
r = await req('/grup');
cek('Unit GRUP tidak tampil publik', r.status === 404);
r = await req('/tidak-ada');
cek('404 untuk slug tak dikenal', r.status === 404);

// Formulir
r = await req('/kontak', { method: 'POST', form: { unit: 'BN', jenis: 'Permintaan penawaran / pemesanan material', nama: 'Budi <script>', no_hp: '0811', isi: 'Butuh semen 50 sak' } });
cek('Kirim formulir Bangun Nusa', r.status === 303 && r.loc.startsWith('/bangun-nusa?ok='));
r = await req('/kontak', { method: 'POST', form: { unit: 'NK', nama: 'Spam', no_hp: '1', isi: 'x', website: 'http://spam' } });
cek('Honeypot tidak disimpan (dicek nanti)', r.status === 303);
r = await req('/kontak', { method: 'POST', form: { unit: 'NK', nama: '', no_hp: '', isi: '' } });
cek('Validasi formulir kosong', r.loc.includes('err='));
r = await req('/kontak', { method: 'POST', origin: 'https://evil.example', form: { unit: 'NK', nama: 'a', no_hp: '1', isi: 'x' } });
cek('POST lintas origin ditolak', r.status === 403);

// Setup
r = await req('/login');
cek('Login mengarah ke setup saat belum ada user', r.status === 303 && r.loc === '/setup');
r = await req('/setup', { method: 'POST', form: { nama: 'Admin', username: 'admin', password: 'rahasia123', kode: 'salah' } });
cek('Setup dengan kode salah ditolak', r.loc.includes('err='));
r = await req('/setup', { method: 'POST', form: { nama: 'Kanda', username: 'kanda', password: 'rahasia123', kode: 'KUNCI-UJI-LOKAL-GANTI' } });
const admin = r.cookie;
cek('Setup Super Admin', r.status === 303 && r.loc === '/portal' && !!admin);
r = await req('/setup');
cek('Setup tertutup setelah ada user', r.status === 404);

// Portal admin
r = await req('/portal', { cookie: admin });
cek('Portal admin melihat semua unit', r.status === 200 && ['Natara Konstruksi', 'TAJAMA', 'Bangun Nusa', 'DAARP Architect', 'Akademi Tukang'].every((s) => r.text.includes(s)));
cek('Tombol Masuk ke Natara muncul', r.text.includes('/masuk/NK'));
r = await req('/portal/pesan', { cookie: admin });
cek('Pesan masuk tampil & ter-escape', r.text.includes('Butuh semen 50 sak') && r.text.includes('Budi &lt;script&gt;') && !r.text.includes('Budi <script>'));
cek('Honeypot tidak tersimpan', !r.text.includes('Spam'));

// Buat user Bangun Nusa
r = await req('/admin/users/baru', { method: 'POST', cookie: admin, form: { nama: 'Sari Kasir', username: 'sari', password: 'kasir1234', unit_role: 'BN|Kasir' } });
cek('Buat user Kasir BN', r.status === 303 && /\/admin\/users\/\d+\?ok=/.test(r.loc), r.loc);
const sariId = r.loc.match(/users\/(\d+)/)?.[1];
r = await req('/admin/users/baru', { method: 'POST', cookie: admin, form: { nama: 'X', username: 'sari', password: 'kasir1234', unit_role: 'BN|Kasir' } });
cek('Username ganda ditolak', r.loc.includes('err='));
r = await req('/admin/users/baru', { method: 'POST', cookie: admin, form: { nama: 'X', username: 'xx1', password: 'kasir1234', unit_role: 'BN|Raja' } });
cek('Role tak dikenal ditolak', r.loc.includes('err='));
r = await req('/admin/users/baru', { method: 'POST', cookie: admin, form: { nama: 'Andi', username: 'andi', password: 'pendek', unit_role: 'NK|Site Manager' } });
cek('Password pendek ditolak', r.loc.includes('err='));

// Login sebagai Sari
r = await req('/login', { method: 'POST', form: { username: 'sari', password: 'salah' } });
cek('Password salah ditolak', r.loc.includes('err='));
r = await req('/login', { method: 'POST', form: { username: 'SARI', password: 'kasir1234' } });
const sari = r.cookie;
cek('Login (username tidak peka huruf besar)', r.loc === '/portal' && !!sari);
r = await req('/portal', { cookie: sari });
cek('Kasir BN hanya melihat Bangun Nusa', r.text.includes('Bangun Nusa') && !r.text.includes('Natara Konstruksi'));
cek('Kasir BN tidak bisa masuk ke Natara', (await req('/masuk/NK', { cookie: sari })).status === 403);
r = await req('/portal/pesan', { cookie: sari });
cek('Kasir BN melihat pesan BN', r.text.includes('Butuh semen'));
r = await req('/admin/users', { cookie: sari });
cek('Non-admin tidak bisa buka admin', r.status === 403);

// Pesan NK tidak terlihat oleh BN
await req('/kontak', { method: 'POST', form: { unit: 'NK', jenis: 'Permintaan penawaran / kerja sama', nama: 'PT Contoh', no_hp: '0822', isi: 'Bangun ruko 3 lantai' } });
r = await req('/portal/pesan', { cookie: sari });
cek('Pesan Natara tidak terlihat oleh kasir BN', !r.text.includes('ruko 3 lantai'));
const nkId = (await req('/portal/pesan?unit=NK', { cookie: admin })).text.match(/action="\/portal\/pesan\/(\d+)"/)?.[1];
r = await req(`/portal/pesan/${nkId}`, { method: 'POST', cookie: sari, form: { status: 'selesai', catatan: 'x' } });
cek('BN tidak bisa mengubah pesan Natara', r.status === 403);
const bnId = (await req('/portal/pesan?unit=BN', { cookie: sari })).text.match(/action="\/portal\/pesan\/(\d+)"/)?.[1];
r = await req(`/portal/pesan/${bnId}`, { method: 'POST', cookie: sari, form: { status: 'diproses', catatan: 'Sudah ditelepon' } });
cek('BN mengubah status pesannya', r.status === 303);
r = await req('/portal/pesan?unit=BN', { cookie: sari });
cek('Status & catatan tersimpan', r.text.includes('Sudah ditelepon') && r.text.includes('pill diproses'));

// Ganti password & sesi
r = await req('/portal/akun', { method: 'POST', cookie: sari, form: { lama: 'kasir1234', baru: 'kasirbaru99' } });
cek('Ganti password', r.loc.includes('ok='));
r = await req('/login', { method: 'POST', form: { username: 'sari', password: 'kasirbaru99' } });
cek('Login dengan password baru', r.loc === '/portal');

// Nonaktifkan user -> sesi mati
r = await req(`/admin/users/${sariId}`, { method: 'POST', cookie: admin, form: { nama: 'Sari Kasir', status: 'nonaktif' } });
r = await req('/portal', { cookie: sari });
cek('User nonaktif tersingkir dari portal', r.status === 303 && r.loc === '/login');

// Lindungi Super Admin terakhir
const adminId = 1;
const roleId = (await req(`/admin/users/${adminId}`, { cookie: admin })).text.match(/name="role_id" value="(\d+)"/)?.[1];
r = await req(`/admin/users/${adminId}/role-hapus`, { method: 'POST', cookie: admin, form: { role_id: roleId } });
cek('Super Admin terakhir tidak bisa dihapus', r.loc.includes('err='));

// Edit unit & konten
r = await req('/admin/unit/BN', { method: 'POST', cookie: admin, form: { nama: 'Bangun Nusa', jenis: 'Toko material', ringkasan: 'Material lengkap untuk proyek dan umum.', deskripsi: 'D', layanan: 'A\nB', kontak: 'WA 08xx', app_url: 'javascript:alert(1)', tampil_publik: '1' } });
cek('URL sistem non-https ditolak', r.loc.includes('err='));
r = await req('/admin/unit/BN', { method: 'POST', cookie: admin, form: { nama: 'Bangun Nusa', jenis: 'Toko material', ringkasan: 'Material lengkap untuk proyek dan umum.', deskripsi: 'D', layanan: 'A\nB', kontak: 'WA 08xx', app_url: '', tampil_publik: '1' } });
r = await req('/bangun-nusa');
cek('Edit unit tampil di publik', r.text.includes('Material lengkap untuk proyek dan umum.'));
r = await req('/admin/konten', { method: 'POST', cookie: admin, form: { beranda_judul: 'Judul Baru Sipatuo' } });
r = await req('/');
cek('Edit konten beranda', r.text.includes('Judul Baru Sipatuo'));

// SSO ke website unit
{
  const { verifikasiTiketSipatuo } = await import('/home/claude/sipatuo/docs/sso-verify.js');
  const KUNCI = 'KUNCI-UJI-LOKAL-GANTI';
  let x = await req('/masuk/NK', { cookie: admin });
  cek('Masuk ke NK → redirect ke KENDALI /sso', x.status === 303 && x.loc.startsWith('https://kendali-natara-v2.natarakonstruksi.workers.dev/sso?t='), x.loc);
  const t = decodeURIComponent(x.loc.split('t=')[1] || '');
  let v = await verifikasiTiketSipatuo(t, KUNCI, 'NK');
  cek('Tiket valid & berisi username kanda', v.ok && v.username === 'kanda' && v.nama === 'Kanda', JSON.stringify(v));
  cek('Tiket ditolak untuk unit lain', !(await verifikasiTiketSipatuo(t, KUNCI, 'BN')).ok);
  cek('Tiket ditolak dengan kunci salah', !(await verifikasiTiketSipatuo(t, 'kunci-lain', 'NK')).ok);
  const [pl, sg] = t.split('.');
  const palsu = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(pl, 'base64url').toString()), sub: 'direktur' })).toString('base64url') + '.' + sg;
  cek('Tiket yang diubah ditolak', !(await verifikasiTiketSipatuo(palsu, KUNCI, 'NK')).ok);
  const lama = JSON.parse(Buffer.from(pl, 'base64url').toString());
  cek('Masa berlaku 60 detik', lama.exp - lama.iat === 60);
  x = await req('/masuk/TJM', { cookie: admin });
  cek('Unit tanpa website → pesan belum tersambung', x.status === 200 && x.text.includes('belum tersambung'));
  x = await req('/masuk/NK');
  cek('Masuk tanpa login → ke halaman login', x.status === 303 && x.loc === '/login');
}

// Rate limit login
for (let i = 0; i < 5; i++) await req('/login', { method: 'POST', form: { username: 'kanda', password: 'salah' } });
r = await req('/login', { method: 'POST', form: { username: 'kanda', password: 'rahasia123' } });
cek('Login dikunci setelah 5 gagal', r.loc.includes('Terlalu'));

// Logout
r = await req('/logout', { method: 'POST', cookie: admin });
r = await req('/portal', { cookie: admin });
cek('Logout mematikan sesi', r.status === 303);

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
