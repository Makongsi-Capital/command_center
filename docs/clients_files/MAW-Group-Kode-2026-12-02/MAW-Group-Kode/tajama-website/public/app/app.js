/* TAJAMA Workspace — aplikasi internal */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rup = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const pct = (n) => (Number(n) || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%';
const tgl = (s) => { if (!s) return '—'; const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s.replace(' ', 'T') + (s.includes('T') || s.endsWith('Z') ? '' : 'Z')); return isNaN(d) ? s : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); };
const wkt = (s) => { if (!s) return ''; const d = new Date(s.replace(' ', 'T') + (s.includes('T') || s.endsWith('Z') ? '' : 'Z')); return isNaN(d) ? s : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' }); };
const fsize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

let ME = null, META = null, USERS = [];

// ---------- izin (cermin dari server) ----------
const PERM = {
  oppCreate: ['super_admin', 'head_bu', 'komersial'],
  oppQualify: ['super_admin', 'komersial'],
  oppDecide: ['super_admin', 'head_bu'],
  quoteEdit: ['super_admin', 'komersial'],
  quoteApprove: ['super_admin', 'head_bu'],
  partnerEdit: ['super_admin', 'head_bu', 'komersial', 'produksi'],
  partnerReady: ['super_admin', 'head_bu'],
  jobOps: ['super_admin', 'produksi'],
  jobClose: ['super_admin', 'head_bu', 'finance'],
  finance: ['super_admin', 'finance'],
  financeView: ['super_admin', 'head_bu', 'finance', 'manajemen'],
  opexEdit: ['super_admin', 'head_bu', 'finance'],
  applications: ['super_admin', 'head_bu', 'komersial', 'produksi'],
  applicationsView: ['super_admin', 'head_bu', 'komersial', 'produksi', 'manajemen'],
  inquiries: ['super_admin', 'head_bu', 'komersial'],
  inquiriesView: ['super_admin', 'head_bu', 'komersial', 'manajemen'],
  kpiView: ['super_admin', 'head_bu', 'manajemen'],
  kpiTeam: ['super_admin', 'head_bu', 'manajemen'],
  kpiEdit: ['super_admin', 'head_bu'],
  settings: ['super_admin', 'head_bu'],
  users: ['super_admin'],
  tasksAssign: ['super_admin', 'head_bu'],
  upload: ['super_admin', 'head_bu', 'komersial', 'pic_natara', 'produksi', 'finance'],
};
const can = (p) => !!ME && PERM[p].includes(ME.role);
const notPic = () => !['pic_natara', 'herfee'].includes(ME.role);

// ---------- API ----------
async function api(path, opt = {}) {
  const init = { method: opt.method || 'GET', headers: { 'x-tjm': '1' }, credentials: 'same-origin' };
  if (opt.form) init.body = opt.form;
  else if (opt.body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(opt.body); }
  const r = await fetch('/api' + path, init);
  let d = null; try { d = await r.json(); } catch { d = {}; }
  if (r.status === 401 && !opt.noAuthRedirect) { ME = null; showLogin('Sesi berakhir, silakan login kembali'); throw new Error('401'); }
  if (!r.ok) throw new Error(d.error || 'Permintaan gagal (' + r.status + ')');
  return d;
}
function toast(msg, err) {
  const el = document.createElement('div'); el.textContent = msg; if (err) el.className = 'err';
  $('#toast').appendChild(el); setTimeout(() => el.remove(), err ? 5000 : 2600);
}
async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { if (e.message !== '401') toast(e.message, true); throw e; }
}

// ---------- modal & form builder ----------
function openModal(title, html) { $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; $('#modal').showModal(); }
function closeModal() { $('#modal').close(); }
function fieldHtml(f, v) {
  const [name, label, type = 'text', opts = {}] = f;
  const val = v ?? opts.value ?? '';
  const req = opts.required ? 'required' : '';
  const cls = type === 'textarea' || opts.wide ? 'field wide' : 'field';
  let input;
  if (type === 'select') input = `<select name="${name}" ${req}>${(opts.options || []).map((o) => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}" ${String(val) === String(ov) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`;
  else if (type === 'textarea') input = `<textarea name="${name}" ${req} placeholder="${esc(opts.placeholder || '')}">${esc(val)}</textarea>`;
  else if (type === 'checkbox') return `<label class="check ${opts.wide ? 'wide' : ''}"><input type="checkbox" name="${name}" ${val ? 'checked' : ''}><span>${esc(label)}</span></label>`;
  else if (type === 'file') input = `<input type="file" name="${name}" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.xlsx,.xls,.doc,.docx,.zip">`;
  else input = `<input name="${name}" type="${type}" value="${esc(val)}" ${req} ${type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} placeholder="${esc(opts.placeholder || '')}">`;
  return `<div class="${cls}"><label>${esc(label)}${opts.required ? ' *' : ''}</label>${input}${opts.hint ? `<span class="mini muted">${esc(opts.hint)}</span>` : ''}</div>`;
}
function formModal({ title, fields, values = {}, submit = 'Simpan', note, onSubmit, danger }) {
  openModal(title, `${note ? `<div class="note ${danger ? 'red' : ''}">${note}</div>` : ''}<form id="mform"><div class="formgrid">${fields.map((f) => fieldHtml(f, values[f[0]])).join('')}</div><div class="err" id="mformErr"></div><div class="actions" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn alt" onclick="closeModal()">Batal</button><button type="submit" class="btn ${danger ? 'danger' : ''}">${esc(submit)}</button></div></form>`);
  $('#mform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target, out = {};
    for (const f of fields) {
      const el = form.elements[f[0]]; if (!el) continue;
      if (f[2] === 'checkbox') out[f[0]] = el.checked;
      else if (f[2] === 'file') out[f[0]] = el.files;
      else out[f[0]] = el.value.trim();
      if (f[3]?.required && !out[f[0]]) { $('#mformErr').textContent = `${f[1]} wajib diisi`; el.focus(); return; }
    }
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try { await onSubmit(out); closeModal(); } catch (err) { if (err.message !== '401') $('#mformErr').textContent = err.message; } finally { btn.disabled = false; }
  });
}
function confirmNote(title, label, { required = true, submit = 'Kirim', danger = false, note } = {}) {
  return new Promise((resolve) => {
    formModal({ title, note, danger, submit, fields: [['note', label, 'textarea', { required }]], onSubmit: async (v) => resolve(v.note) });
    $('#modal').addEventListener('close', () => resolve(null), { once: true });
  });
}

// ---------- status tags ----------
function tag(s) {
  const g = ['Menang/SPK', 'Siap komersial', 'Disetujui', 'Menang', 'Selesai', 'Lunas', 'Diterima', 'Lolos', 'Ditutup', 'Gambar dikirim'];
  const r = ['No-Go', 'Kalah', 'Sudah dikontrak vendor lain', 'Ditolak', 'Tidak aktif', 'Dibatalkan', 'Revisi', 'Batal', 'Ditolak Bangun Nusa', 'Terbuka', 'Ditolak DAARP'];
  const b = ['Menunggu Go/No-Go', 'Menunggu ACC', 'QC', 'Ditagih', 'Terkirim', 'Ditinjau', 'Terkirim ke Bangun Nusa', 'Diterima Bangun Nusa', 'Dalam pengiriman', 'Ditanggapi', 'Terkirim ke DAARP', 'Dikerjakan DAARP', 'Dikirim'];
  return `<span class="tag ${g.includes(s) ? 'green' : r.includes(s) ? 'red' : b.includes(s) ? 'blue' : 'orange'}">${esc(String(s ?? '').replace(/DAARP/g, 'Ruaka Studio'))}</span>`;
}
function flowBar(steps, current, offStates = []) {
  const i = steps.indexOf(current);
  if (offStates.includes(current)) return `<div class="flow">${steps.map((s) => `<span>${esc(s)}</span>`).join('')}<span class="off">${esc(current)}</span></div>`;
  return `<div class="flow">${steps.map((s, k) => `<span class="${k < i ? 'done' : k === i ? 'now' : ''}">${esc(s)}</span>`).join('')}</div>`;
}
const metric = (label, value, foot) => `<div class="card metric"><small>${label}</small><b>${value}</b><span>${foot || ''}</span></div>`;

// ---------- attachments & log blocks ----------
const canEditFile = (a, allowed = true) => allowed && ME.role !== 'manajemen' && (a.uploaded_by === ME.id || ['super_admin', 'head_bu'].includes(ME.role));
window._files = {};
function fileRow(a, editable, extra = '') {
  window._files[a.id] = a;
  return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #2c2e33"><a class="small" href="/api/files/${a.id}" target="_blank" rel="noopener" style="word-break:break-all;flex:1" title="${esc(a.by_name || 'Formulir umum')} · ${wkt(a.created_at)}">📎 ${esc(a.label ? a.label + ' — ' : '')}${esc(a.name)} <span class="muted">${fsize(a.size)}</span><span class="mini muted" style="display:block">${esc(a.by_name || 'Formulir umum')} · ${wkt(a.created_at)}</span></a>${extra}${canEditFile(a, editable) ? `<button class="btn alt sm" title="Ubah, ganti, atau hapus file" onclick="editFile(${a.id})">✎ Ubah</button>` : ''}</div>`;
}
function filesBlock(entity, id, list, { canUpload = can('upload'), canEdit = true } = {}) {
  return `<div class="card"><div class="toolbar" style="margin:0 0 8px"><h2 style="margin:0">Lampiran</h2>${canUpload ? `<button class="btn alt sm" onclick="uploadFiles('${entity}',${id})">+ Unggah</button>` : ''}</div>
  ${list.length ? list.map((a) => fileRow(a, canEdit)).join('') : '<span class="muted small">Belum ada lampiran</span>'}</div>`;
}
function editFile(id) {
  const a = window._files[id] || {};
  openModal('Ubah lampiran', `<form id="efForm"><div class="formgrid">${fieldHtml(['label', 'Keterangan', 'text', { placeholder: 'mis. Gambar kerja rev.2' }], a.label || '')}${fieldHtml(['name', 'Nama file', 'text', { required: true }], a.name)}</div>
  <div class="field wide" style="margin-top:12px"><label>Ganti dengan file baru (opsional, maks. 10 MB)</label><input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.xlsx,.xls,.doc,.docx,.zip"><span class="mini muted">File lama akan diganti; tautan & riwayat tetap.</span></div>
  <div class="err" id="efErr"></div><div class="actions" style="justify-content:space-between;margin-top:14px"><button type="button" class="btn danger" id="efDel">Hapus file</button><span class="actions"><button type="button" class="btn alt" onclick="closeModal()">Batal</button><button class="btn">Simpan</button></span></div></form>`);
  const f = $('#efForm');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = f.querySelector('button.btn:not(.alt):not(.danger)'); btn.disabled = true;
    try {
      const nf = f.elements.file.files[0];
      if (nf) { if (nf.size > 10 * 1024 * 1024) throw new Error('File melebihi 10 MB'); const fd = new FormData(); fd.append('file', nf); await api(`/attachments/${id}/replace`, { method: 'POST', form: fd }); }
      await api('/attachments/' + id, { method: 'PUT', body: { label: f.elements.label.value.trim(), name: nf ? undefined : f.elements.name.value.trim() } });
      closeModal(); toast(nf ? 'File diganti' : 'Lampiran diperbarui'); route();
    } catch (err) { $('#efErr').textContent = err.message; btn.disabled = false; }
  });
  $('#efDel').onclick = async () => {
    if (!confirm(`Hapus file "${a.name}"? File tidak dapat dikembalikan.`)) return;
    try { await api('/attachments/' + id, { method: 'DELETE' }); closeModal(); toast('File dihapus'); route(); } catch (err) { $('#efErr').textContent = err.message; }
  };
}
function uploadFiles(entity, id, label = '') {
  formModal({
    title: 'Unggah lampiran', submit: 'Unggah',
    fields: [['label', 'Keterangan', 'text', { value: label, placeholder: 'mis. Gambar kerja, Foto progres, SPK klien' }], ['files', 'File (maks. 10 MB per file)', 'file', { wide: true }]].concat(entity === 'job' && canVis() ? [['client_visible', 'Tampilkan ke klien (halaman pantau progres)', 'checkbox', { value: /foto/i.test(label), wide: true }]] : []),
    onSubmit: async (v) => {
      if (!v.files.length) throw new Error('Pilih file');
      const fd = new FormData(); fd.append('entity', entity); fd.append('entity_id', id); fd.append('label', v.label); if (v.client_visible) fd.append('client_visible', '1');
      for (const f of v.files) fd.append('files', f);
      await api('/attachments', { method: 'POST', form: fd }); toast('Lampiran terunggah'); route();
    },
  });
}
const logBlock = (log) => `<div class="card"><h2>Riwayat</h2>${log.length ? `<ul class="timeline">${log.map((l) => `<li>${esc(l.detail || l.action)}<small>${esc(l.by_name || 'Sistem / formulir umum')} · ${wkt(l.created_at)}</small></li>`).join('')}</ul>` : '<p class="muted small">Belum ada riwayat</p>'}</div>`;

// ---------- auth screens ----------
function showLogin(msg = '') {
  $('#root').innerHTML = `<div class="login"><div class="card"><div class="brand"><img src="/assets/logo.webp" alt="TAJAMA" class="tlogo"><div><strong>WORKSPACE</strong><small>SISTEM INTERNAL</small></div></div>
  <h2>Masuk</h2><form id="loginForm"><div class="field"><label>Username</label><input name="username" autocomplete="username" autocapitalize="off" required></div><div class="field"><label>Password</label><input name="password" type="password" autocomplete="current-password" required></div><div class="err" id="loginErr">${esc(msg)}</div><button class="btn" style="width:100%;padding:12px">Masuk</button></form>
  <p class="mini muted" style="margin-top:16px">Lupa password? Hubungi Super Admin. · <a href="/">Halaman umum</a></p></div></div>`;
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    try { await api('/login', { method: 'POST', body: { username: f.username.value.trim(), password: f.password.value }, noAuthRedirect: true }); boot(); }
    catch (err) { $('#loginErr').textContent = err.message; }
  });
}
function showSetup() {
  $('#root').innerHTML = `<div class="login"><div class="card"><div class="brand"><img src="/assets/logo.webp" alt="TAJAMA" class="tlogo"><div><strong>WORKSPACE</strong><small>PENYIAPAN AWAL</small></div></div>
  <h2>Buat akun Super Admin pertama</h2><p class="muted small">Masukkan kode setup yang ditetapkan saat deploy (SETUP_CODE).</p>
  <form id="setupForm"><div class="field"><label>Kode setup</label><input name="setup_code" required></div><div class="field"><label>Nama lengkap</label><input name="name" required></div><div class="field"><label>Username</label><input name="username" required autocapitalize="off"></div><div class="field"><label>Password (min. 8 karakter)</label><input name="password" type="password" required minlength="8"></div><div class="err" id="setupErr"></div><button class="btn" style="width:100%;padding:12px">Buat akun</button></form></div></div>`;
  $('#setupForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    try { await api('/setup', { method: 'POST', body: { setup_code: f.setup_code.value.trim(), name: f.name.value.trim(), username: f.username.value.trim(), password: f.password.value }, noAuthRedirect: true }); toast('Akun dibuat, silakan login'); showLogin(); }
    catch (err) { $('#setupErr').textContent = err.message; }
  });
}
async function logout() { await api('/logout', { method: 'POST' }).catch(() => {}); ME = null; showLogin(); }

// ---------- shell & router ----------
function menu() {
  const r = ME.role, all = r === 'super_admin';
  const m = [
    ['tugas', '✓ Tugas Saya', r !== 'manajemen'],
    ['ringkasan', '◫ Ringkasan', notPic()],
    ['peluang', r === 'pic_natara' ? '▤ Paket Saya' : '▤ Peluang & Penawaran', r !== 'herfee'],
    ['pekerjaan', '⚒ Pekerjaan Berjalan', notPic()],
    ['material', '▦ Request Material', ['super_admin', 'head_bu', 'produksi', 'admin_tajama', 'finance', 'manajemen', 'komersial'].includes(r)],
    ['gambar', '✎ Permintaan Gambar', ['super_admin', 'head_bu', 'produksi', 'komersial', 'admin_tajama', 'manajemen', 'finance'].includes(r)],
    ['mitra', '♧ Mitra Produksi', notPic()],
    ['keuangan', '▥ Keuangan & Forecast', can('financeView')],
    ['kpi', '◎ KPI', r !== 'herfee'],
    ['herfee', '☕ HERFEE Launch', ['super_admin', 'head_bu', 'herfee', 'manajemen'].includes(r)],
    ['sep'],
    ['permintaan', '✉ Permintaan Kerja Sama', can('inquiriesView')],
    ['pendaftaran', '✎ Pendaftaran Mitra', can('applicationsView')],
    ['kolaborasi', '✦ Investor & Kolaborasi', ['super_admin', 'head_bu', 'manajemen', 'komersial', 'produksi'].includes(r)],
    ['sep'],
    ['pengaturan', '⚙ Pengaturan', can('settings') || all],
    ['akun', '☺ Akun Saya', true],
  ];
  return m.filter((x) => x[0] === 'sep' || x[2]);
}
function renderShell() {
  $('#root').innerHTML = `<header class="top"><div class="head"><a class="brand" href="#/"><img src="/assets/logo.webp" alt="TAJAMA" class="tlogo"><div><strong>WORKSPACE</strong><small>SISTEM INTERNAL</small></div></a>
  <div class="userbox"><span><b>${esc(ME.name)}</b>${esc(ME.roleLabel)}</span><button class="btn alt sm" onclick="logout()">Keluar</button></div></div></header>
  <div class="shell"><nav class="side" id="sidenav">${menu().map((x) => (x[0] === 'sep' ? '<div class="sep"></div>' : `<a href="#/${x[0]}" data-r="${x[0]}">${x[1]}<span class="badge hide" data-badge="${x[0]}"></span></a>`)).join('')}</nav><main id="view"></main></div>`;
}
async function refreshBadges() {
  try {
    const ib = await api('/inbox');
    const n = ib.items.length + ib.tasks.length;
    const b = document.querySelector('[data-badge="tugas"]'); if (b) { b.textContent = n; b.classList.toggle('hide', !n); }
    const bk = document.querySelector('[data-badge="keuangan"]');
    if (bk && TU_VIEW.includes(ME.role)) { try { const tu = await api('/tagihan-unit'); const k = tu.perlu?.total || 0; bk.textContent = k; bk.classList.toggle('hide', !k); bk.title = 'Tagihan antar unit perlu tindakan'; } catch {} }
    return ib;
  } catch { return null; }
}
const ROUTES = {};
async function route() {
  if (!ME) return;
  const parts = (location.hash.replace(/^#\/?/, '').split('?')[0] || '').split('/');
  let page = parts[0] || (ME.role === 'manajemen' ? 'ringkasan' : 'tugas');
  if (!ROUTES[page]) page = 'tugas';
  document.querySelectorAll('#sidenav a').forEach((a) => a.classList.toggle('active', a.dataset.r === page));
  const view = $('#view');
  const allowed = menu().map((x) => x[0]).concat(notPic() ? ['cetak'] : []);
  if (!allowed.includes(page)) { view.innerHTML = '<div class="note red">Anda tidak memiliki akses ke halaman ini.</div>'; return; }
  view.innerHTML = '<div class="empty">Memuat…</div>';
  try { await ROUTES[page](view, parts.slice(1)); } catch (e) { if (e.message !== '401') view.innerHTML = `<div class="note red">${esc(e.message)}</div>`; }
  refreshBadges();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
// Klik di mana saja pada kolom tanggal → kalender langsung terbuka
document.addEventListener('click', (e) => {
  const el = e.target.closest && e.target.closest('input[type=date],input[type=month]');
  if (el && !el.disabled && typeof el.showPicker === 'function') { try { el.showPicker(); } catch {} }
});
async function boot() {
  try {
    const s = await api('/setup', { noAuthRedirect: true });
    if (s.needsSetup) return showSetup();
    ME = await api('/me', { noAuthRedirect: true });
  } catch { return showLogin(); }
  [META, USERS] = await Promise.all([api('/meta'), api('/users')]);
  renderShell(); route();
}

// ====================== TUGAS SAYA ======================
ROUTES.tugas = async (v) => {
  const [ib, tasks] = await Promise.all([api('/inbox'), api('/tasks')]);
  const groups = ib.items.reduce((a, x) => ((a[x.type] = a[x.type] || []).push(x), a), {});
  const own = tasks.filter((t) => t.assignee_id === ME.id);
  const assigned = tasks.filter((t) => t.assignee_id !== ME.id);
  v.innerHTML = `<div class="topline"><div><h1>Tugas Saya</h1><p class="sub">Hal yang menunggu tindakan Anda sebagai ${esc(ME.roleLabel)}</p></div><div class="actions">${can('oppCreate') ? `<a class="btn" href="#/peluang/baru">+ ${ME.role === 'pic_natara' ? 'Kirim paket pekerjaan' : 'Tambah peluang'}</a>` : ''}<button class="btn alt" onclick="newTask()">+ Tugas</button></div></div>
  <div class="row" style="margin-top:0"><div class="card"><h2>Menunggu tindakan (${ib.items.length})</h2>${ib.items.length ? Object.entries(groups).map(([type, list]) => `<h3 style="margin-top:12px;color:var(--muted)">${esc(type)} · ${list.length}</h3>${list.map((x) => `<a class="inbox-item" href="${x.link}"><span><small>${esc(type)}</small>${esc(x.text)}</span><span class="muted mini">${tgl(x.date)} →</span></a>`).join('')}`).join('') : '<div class="empty">Tidak ada yang menunggu. 👍</div>'}</div>
  <div class="card"><h2>Daftar tugas</h2>${own.length ? own.map(taskRow).join('') : '<p class="muted small">Belum ada tugas.</p>'}
  ${assigned.length ? `<div class="separator" style="height:1px;background:var(--line);margin:14px 0"></div><h3 class="muted">Tugas yang Anda berikan</h3>${assigned.map(taskRow).join('')}` : ''}
  ${ME.role === 'head_bu' || ME.role === 'super_admin' ? `<p class="mini muted" style="margin-top:12px">Gunakan “+ Tugas” untuk menugaskan anggota tim, mis. checklist 48 jam pertama.</p><button class="btn alt sm" onclick="seed48()">Buat checklist 48 jam</button>` : ''}</div></div>`;
};
function taskRow(t) {
  const late = !t.done && t.due_date && t.due_date < new Date().toISOString().slice(0, 10);
  return `<label class="check"><input type="checkbox" ${t.done ? 'checked' : ''} onchange="toggleTask(${t.id},this.checked)"><span style="flex:1;${t.done ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(t.title)}<br><span class="mini muted">${t.assignee && t.assignee_id !== ME.id ? 'Untuk ' + esc(t.assignee) + ' · ' : ''}${t.due_date ? `<span style="${late ? 'color:var(--red)' : ''}">Tenggat ${tgl(t.due_date)}</span>` : ''}${t.creator && t.created_by !== ME.id ? ' · dari ' + esc(t.creator) : ''}</span></span>${t.created_by === ME.id || can('tasksAssign') ? `<button class="btn alt sm" type="button" onclick="delTask(${t.id})">×</button>` : ''}</label>`;
}
async function toggleTask(id, done) { await act(() => api('/tasks/' + id, { method: 'PUT', body: { done } })); refreshBadges(); }
async function delTask(id) { if (!confirm('Hapus tugas ini?')) return; await act(() => api('/tasks/' + id, { method: 'DELETE' })); route(); }
function newTask() {
  const f = [['title', 'Judul tugas', 'text', { required: true, wide: true }], ['due_date', 'Tenggat', 'date'], ['note', 'Catatan', 'textarea']];
  if (can('tasksAssign')) f.splice(1, 0, ['assignee_id', 'Ditugaskan ke', 'select', { options: USERS.map((u) => [u.id, `${u.name} — ${META.roles[u.role]}`]), value: ME.id }]);
  formModal({ title: 'Tugas baru', fields: f, onSubmit: async (val) => { await api('/tasks', { method: 'POST', body: val }); toast('Tugas dibuat'); route(); } });
}
async function seed48() {
  const list = ['Kirim permintaan data pekerjaan spesialis ke Natara', 'Tetapkan satu PIC Natara untuk rekap data', 'Minta status vendor, BOQ/RAB, jadwal, dan nilai indikatif', 'Konfirmasi awal calon mitra: katalog, kapasitas, harga, izin konten', 'Identifikasi dua calon mitra spesialis tambahan', 'Pilih 3–5 paket pekerjaan prioritas', 'Validasi status pengadaan dan kelayakan penawaran', 'Hitung biaya mitra dan margin indikatif', 'Isi OPEX serta cicilan pada forecast', 'Tentukan PIC dan tenggat penawaran pertama'];
  if (!confirm('Buat 10 tugas checklist 48 jam untuk Anda? (bisa dialihkan per tugas nanti)')) return;
  const d1 = new Date(Date.now() + 864e5).toISOString().slice(0, 10), d2 = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
  for (let i = 0; i < list.length; i++) await api('/tasks', { method: 'POST', body: { title: list[i], due_date: i < 5 ? d1 : d2 } });
  toast('Checklist 48 jam dibuat'); route();
}

// ====================== RINGKASAN ======================
ROUTES.ringkasan = async (v) => {
  const d = await api('/dashboard');
  const f = d.finance;
  v.innerHTML = `<div class="topline"><div><h1>Ringkasan</h1><p class="sub">Kondisi peluang, pekerjaan, dan kas TAJAMA Workspace</p></div><span class="tag">${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
  <div class="grid">${metric('Peluang aktif', d.opp.active, 'Diajukan, menunggu keputusan, atau penawaran')}${metric('Nilai pipeline', rup(d.opp.pipelineValue), 'Indikatif, belum omzet')}${d.partners ? metric('Mitra siap komersial', d.partners.ready, `dari ${d.partners.total} mitra aktif`) : ''}${metric('Kontrak TAJAMA', d.opp.won, 'Menang/SPK & selesai')}</div>
  ${d.newForms && (d.newForms.partners || d.newForms.clients) ? `<div class="note">Formulir umum baru: ${d.newForms.clients ? `<a href="#/permintaan">${d.newForms.clients} permintaan kerja sama</a>` : ''}${d.newForms.clients && d.newForms.partners ? ' · ' : ''}${d.newForms.partners ? `<a href="#/pendaftaran">${d.newForms.partners} pendaftaran mitra</a>` : ''}</div>` : ''}
  <div class="row"><div class="card"><h2>Prioritas peluang</h2>${d.opp.top.length ? `<div class="tablewrap"><table style="min-width:520px"><thead><tr><th>Pekerjaan</th><th>Nilai</th><th>Tahap</th></tr></thead><tbody>${d.opp.top.map((o) => `<tr class="click" onclick="location.hash='#/peluang/${o.id}'"><td>${esc(o.project)}<div class="muted mini">${esc(o.code)} · ${esc(o.category || '')}</div></td><td>${rup(o.value)}</td><td>${tag(o.stage)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Belum ada peluang aktif.</div>'}</div>
  <div class="card"><h2>Sebaran tahap</h2>${d.opp.byStage.length ? d.opp.byStage.map(([s, n]) => `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #2c2e33">${tag(s)}<b>${n}</b></div>`).join('') : '<p class="muted">—</p>'}</div></div>
  ${f ? `<div class="row"><div class="card"><h2>Pekerjaan berjalan</h2>${d.jobs.length ? d.jobs.map((j) => `<a class="inbox-item" href="#/pekerjaan/${j.id}"><span><small>${esc(j.number)} · ${esc(j.partner || '-')}</small>${esc(j.project)}<div class="progress" style="margin-top:6px;width:200px;max-width:100%"><div style="width:${j.progress}%"></div></div></span>${tag(j.status)}</a>`).join('') : '<div class="empty">Belum ada pekerjaan berjalan.</div>'}</div>
  <div class="card"><h2>Kondisi kas (${esc(f.month)})</h2><p><span class="muted">Kebutuhan kas bulanan</span><br><b style="font-size:21px">${rup(f.monthlyNeed)}</b></p><p><span class="muted">Kas masuk bulan ini</span><br><b style="font-size:21px">${rup(f.cashInMonth)}</b></p><p><span class="muted">Cakupan kebutuhan kas</span><br><b style="font-size:21px">${f.monthlyNeed ? pct(f.coverage) : '—'}</b></p><div class="progress"><div style="width:${Math.min(100, Math.max(0, f.coverage))}%"></div></div><p class="mini muted">(Kas masuk − pembayaran mitra) ÷ kebutuhan kas bulanan.</p></div></div>` : d.jobs ? `<div class="card" style="margin-top:14px"><h2>Pekerjaan berjalan</h2>${d.jobs.length ? d.jobs.map((j) => `<a class="inbox-item" href="#/pekerjaan/${j.id}"><span><small>${esc(j.number)}</small>${esc(j.project)}</span>${tag(j.status)}</a>`).join('') : '<div class="empty">Belum ada.</div>'}</div>` : ''}`;
};

// ====================== PELUANG ======================
const OPP_STEPS = ['Diajukan', 'Menunggu Go/No-Go', 'Penawaran', 'Menang/SPK', 'Selesai'];
const OPP_OFF = ['No-Go', 'Kalah', 'Sudah dikontrak vendor lain', 'Perlu info'];
const oppFields = () => [
  ['project', 'Nama proyek / pekerjaan', 'text', { required: true }],
  ['category', 'Kategori spesialis', 'select', { options: META.categories }],
  ['scope', 'Lingkup / volume', 'textarea'],
  ['source', 'Sumber', 'select', { options: ['Natara', 'Rumsy', 'Kontraktor eksternal', 'Pelanggan langsung', 'Lainnya'], value: ME.role === 'pic_natara' ? 'Natara' : '' }],
  ['client_name', 'Pemilik pekerjaan / klien', 'text'],
  ['value', 'Nilai pekerjaan indikatif (Rp)', 'number'],
  ['margin_est', 'Margin kontribusi estimasi (%)', 'number'],
  ['start_date', 'Target mulai', 'date'],
  ['vendor_status', 'Status vendor saat ini', 'select', { options: ['Belum ada vendor', 'Sedang mencari vendor', 'Ada vendor tapi belum kontrak', 'Lainnya'] }],
  ['docs_available', 'Dokumen tersedia', 'text', { placeholder: 'Gambar kerja, RAB/BOQ, spesifikasi…' }],
  ['pic', 'PIC Natara / pelanggan', 'text', { value: ME.role === 'pic_natara' ? ME.name : '' }],
  ['notes', 'Catatan', 'textarea'],
];
ROUTES.peluang = async (v, [id]) => {
  if (id === 'baru') return oppNew(v);
  if (id) return oppDetail(v, Number(id));
  const list = await api('/opportunities');
  const stages = [...new Set(list.map((o) => o.stage))];
  v.innerHTML = `<div class="topline"><div><h1>${ME.role === 'pic_natara' ? 'Paket Pekerjaan Saya' : 'Peluang & Penawaran'}</h1><p class="sub">Satu baris = satu paket pekerjaan spesialis, bukan satu proyek.</p></div><div class="actions">${notPic() ? '<button class="btn alt" onclick="exportOppCSV()">Ekspor CSV</button>' : ''}${can('oppCreate') ? `<a class="btn" href="#/peluang/baru">+ ${ME.role === 'pic_natara' ? 'Kirim paket' : 'Tambah peluang'}</a>` : ''}</div></div>
  <div class="note">Peluang bukan omzet pasti. Paket berstatus “Sudah dikontrak vendor lain” tidak dihitung sebagai peluang aktif.</div>
  <div class="toolbar"><div class="actions"><select id="fStage" class="inp"><option value="">Semua tahap</option>${stages.map((s) => `<option>${esc(s)}</option>`).join('')}</select><input id="fQ" class="inp" placeholder="Cari proyek / kode…"></div><span class="muted small" id="fCount"></span></div>
  <div class="tablewrap"><table><thead><tr><th>Proyek / Pekerjaan</th><th>Sumber</th><th class="right">Nilai indikatif</th><th class="right">Margin est.</th><th>Target mulai</th><th>Tahap</th><th>PIC</th></tr></thead><tbody id="oppRows"></tbody></table></div>`;
  window._oppList = list;
  const draw = () => {
    const s = $('#fStage').value, q = $('#fQ').value.toLowerCase();
    const rows = list.filter((o) => (!s || o.stage === s) && (!q || (o.project + ' ' + o.code + ' ' + (o.client_name || '')).toLowerCase().includes(q)));
    $('#fCount').textContent = `${rows.length} paket`;
    $('#oppRows').innerHTML = rows.length ? rows.map((o) => `<tr class="click" onclick="location.hash='#/peluang/${o.id}'"><td><b>${esc(o.project)}</b><div class="muted mini">${esc(o.code)} · ${esc(o.category || '')}${o.client_name ? ' · ' + esc(o.client_name) : ''}</div></td><td>${esc(o.source || '')}</td><td class="right">${rup(o.value)}</td><td class="right">${pct(o.margin_est)}</td><td>${tgl(o.start_date)}</td><td>${tag(o.stage)}</td><td>${esc(o.pic || '')}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">Belum ada data.</td></tr>';
  };
  $('#fStage').onchange = draw; $('#fQ').oninput = draw; draw();
};
function exportOppCSV() {
  const cols = ['code', 'project', 'category', 'scope', 'source', 'client_name', 'value', 'margin_est', 'start_date', 'stage', 'pic'];
  const row = (a) => a.map((x) => '"' + String(x ?? '').replace(/"/g, '""') + '"').join(',');
  const csv = '﻿' + row(cols) + '\n' + (window._oppList || []).map((o) => row(cols.map((k) => o[k]))).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'Pipeline_TAJAMA.csv'; a.click();
}
function oppNew(v) {
  v.innerHTML = `<div class="topline"><div><h1>${ME.role === 'pic_natara' ? 'Kirim paket pekerjaan spesialis' : 'Tambah peluang'}</h1><p class="sub">Paket akan dikualifikasi Staf Komersial lalu diputuskan Head BU (Go/No-Go).</p></div><a class="btn alt" href="#/peluang">← Kembali</a></div>
  <div class="card"><form id="oppForm"><div class="formgrid">${oppFields().map((f) => fieldHtml(f)).join('')}${fieldHtml(['files', 'Lampiran (gambar kerja, RAB/BOQ, foto)', 'file', { wide: true }])}</div><div class="err" id="oppErr"></div><div class="actions" style="justify-content:flex-end"><button class="btn">Kirim</button></div></form></div>`;
  $('#oppForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, b = {};
    oppFields().forEach(([k]) => (b[k] = f.elements[k].value.trim()));
    if (!b.project) return ($('#oppErr').textContent = 'Nama proyek wajib diisi');
    f.querySelector('button').disabled = true;
    try {
      const r = await api('/opportunities', { method: 'POST', body: b });
      const files = f.elements.files.files;
      if (files.length) { const fd = new FormData(); fd.append('entity', 'opportunity'); fd.append('entity_id', r.id); fd.append('label', 'Dokumen paket'); for (const x of files) fd.append('files', x); await api('/attachments', { method: 'POST', form: fd }); }
      toast(`Paket ${r.code} terkirim`); location.hash = '#/peluang/' + r.id;
    } catch (err) { $('#oppErr').textContent = err.message; f.querySelector('button').disabled = false; }
  });
}
async function oppDetail(v, id) {
  const d = await api('/opportunities/' + id);
  const o = d.opp;
  const editable = (can('oppQualify') || can('oppDecide')) ? ['Diajukan', 'Perlu info', 'Menunggu Go/No-Go', 'Penawaran'].includes(o.stage) : ME.role === 'pic_natara' && ['Diajukan', 'Perlu info'].includes(o.stage);
  const btns = [];
  if (can('oppQualify') && o.stage === 'Diajukan') btns.push(`<button class="btn" onclick="oppAct(${id},'qualify')">Kualifikasi → Head BU</button>`);
  if (can('oppQualify') && ['Diajukan', 'Menunggu Go/No-Go'].includes(o.stage)) btns.push(`<button class="btn alt" onclick="oppAct(${id},'need_info')">Minta info tambahan</button>`);
  if (can('oppQualify') && ['Diajukan', 'Menunggu Go/No-Go', 'Penawaran'].includes(o.stage)) btns.push(`<button class="btn alt" onclick="oppAct(${id},'vendor_taken')">Sudah dikontrak vendor lain</button>`);
  if (can('oppDecide') && o.stage === 'Menunggu Go/No-Go') btns.push(`<button class="btn ok" onclick="oppAct(${id},'go')">GO</button><button class="btn danger" onclick="oppAct(${id},'nogo')">NO-GO</button>`);
  if (can('oppDecide') && ['No-Go', 'Kalah', 'Sudah dikontrak vendor lain'].includes(o.stage)) btns.push(`<button class="btn alt" onclick="oppAct(${id},'reopen')">Buka kembali</button>`);
  if (editable) btns.push(`<button class="btn alt" onclick='oppEdit(${id})'>Edit data</button>`);
  window._opp = o;
  const activeQuote = d.quotes.find((q) => !['Kalah', 'Dibatalkan'].includes(q.status));
  v.innerHTML = `<div class="topline"><div><p class="sub"><a href="#/peluang">← ${ME.role === 'pic_natara' ? 'Paket Saya' : 'Peluang'}</a></p><h1>${esc(o.project)}</h1><p class="sub">${esc(o.code)} · ${esc(o.category || '')} · diajukan ${esc(o.submitter || '-')} ${tgl(o.created_at)}</p></div><div class="actions">${btns.join('')}</div></div>
  ${flowBar(OPP_STEPS, o.stage, OPP_OFF)}
  ${o.stage === 'Perlu info' ? `<div class="note">Perlu info tambahan: ${esc(o.qualify_note)}${ME.role === 'pic_natara' ? ' — perbarui data lalu simpan; paket otomatis diajukan ulang.' : ''}</div>` : ''}
  ${o.stage === 'No-Go' ? `<div class="note red">NO-GO: ${esc(o.decision_note)}</div>` : ''}
  <div class="row" style="margin-top:0"><div>
    <div class="card"><h2>Data paket</h2><dl class="kv">
      <dt>Klien / pemilik</dt><dd>${esc(o.client_name || '—')}</dd><dt>Sumber</dt><dd>${esc(o.source || '—')}</dd><dt>Lingkup</dt><dd>${esc(o.scope || '—')}</dd>
      <dt>Nilai indikatif</dt><dd>${rup(o.value)}</dd><dt>Margin estimasi</dt><dd>${pct(o.margin_est)}</dd><dt>Target mulai</dt><dd>${tgl(o.start_date)}</dd>
      <dt>Status vendor</dt><dd>${esc(o.vendor_status || '—')}</dd><dt>Dokumen</dt><dd>${esc(o.docs_available || '—')}</dd><dt>PIC</dt><dd>${esc(o.pic || '—')}</dd><dt>Catatan</dt><dd>${esc(o.notes || '—')}</dd>
      ${o.qualify_note ? `<dt>Catatan kualifikasi</dt><dd>${esc(o.qualify_note)}</dd>` : ''}${o.decision_note ? `<dt>Catatan Head BU</dt><dd>${esc(o.decision_note)}</dd>` : ''}
    </dl></div>
    ${notPic() ? `<div class="card" id="quoteBox"></div>` : ''}
  </div><div>${d.job ? `<div class="card"><h2>Pekerjaan</h2><a class="inbox-item" href="#/pekerjaan/${d.job.id}"><span><small>SPK Mitra</small>${esc(d.job.number)}</span>${tag(d.job.status)}</a></div>` : ''}
    ${filesBlock('opportunity', id, d.attachments, { canUpload: can('upload') && (notPic() || ['Diajukan', 'Perlu info'].includes(o.stage)), canEdit: notPic() || ['Diajukan', 'Perlu info'].includes(o.stage) })}${logBlock(d.log)}
    ${d.quotes.filter((q) => q !== activeQuote).length ? `<div class="card"><h2>Penawaran sebelumnya</h2>${d.quotes.filter((q) => q !== activeQuote).map((q) => `<div class="small" style="padding:6px 0;border-bottom:1px solid #2c2e33">${esc(q.number || 'Draft')} · ${rup(q.price)} · ${tag(q.status)}<div class="muted mini">${esc(q.result_note || '')}</div></div>`).join('')}</div>` : ''}
  </div></div>`;
  if (notPic()) renderQuote($('#quoteBox'), o, activeQuote);
}
function oppEdit(id) {
  const o = window._opp;
  formModal({ title: 'Edit data paket', fields: oppFields(), values: o, onSubmit: async (val) => { await api('/opportunities/' + id, { method: 'PUT', body: val }); toast('Tersimpan'); route(); } });
}
async function oppAct(id, action) {
  const cfg = {
    qualify: ['Kualifikasi peluang', 'Catatan kualifikasi (status pengadaan, kelayakan, dokumen)', false, 'Teruskan ke Head BU'],
    need_info: ['Minta info tambahan', 'Info apa yang dibutuhkan dari pengaju?', true, 'Kirim ke pengaju'],
    vendor_taken: ['Tutup: sudah dikontrak vendor lain', 'Keterangan', false, 'Tutup peluang'],
    go: ['Keputusan GO', 'Catatan / arahan untuk penawaran', false, 'GO — lanjut penawaran'],
    nogo: ['Keputusan NO-GO', 'Alasan NO-GO', true, 'NO-GO'],
    reopen: ['Buka kembali peluang', 'Alasan dibuka kembali', true, 'Buka kembali'],
  }[action];
  const note = await confirmNote(cfg[0], cfg[1], { required: cfg[2], submit: cfg[3], danger: ['nogo', 'vendor_taken'].includes(action) });
  if (note === null) return;
  await act(() => api(`/opportunities/${id}/action`, { method: 'POST', body: { action, note } }), 'Tersimpan');
  route();
}

// ---------- penawaran ----------
let PARTNERS_CACHE = null;
async function partnersAll() { if (!PARTNERS_CACHE) PARTNERS_CACHE = await api('/partners'); return PARTNERS_CACHE; }
async function renderQuote(box, o, q) {
  if (!q) {
    box.innerHTML = `<h2>Penawaran</h2>${o.stage === 'Penawaran' ? (can('quoteEdit') ? `<p class="muted small">Peluang sudah GO. Susun rincian HPP, pilih mitra, dan tentukan harga.</p><button class="btn" onclick="newQuote(${o.id})">+ Susun penawaran</button>` : '<p class="muted small">Menunggu Staf Komersial menyusun penawaran.</p>') : '<p class="muted small">Penawaran disusun setelah keputusan GO dari Head BU.</p>'}`;
    return;
  }
  const partners = await partnersAll();
  const items = JSON.parse(q.items || '[]'), offers = JSON.parse(q.partner_offers || '[]');
  const editing = can('quoteEdit') && ['Draft', 'Revisi'].includes(q.status);
  const pname = (pid) => partners.find((p) => p.id === pid)?.name || '—';
  const head = `<div class="toolbar" style="margin:0 0 6px"><h2 style="margin:0">Penawaran ${esc(q.number || '')} ${q.revision ? `<span class="muted">rev.${q.revision}</span>` : ''}</h2>${tag(q.status)}</div>${flowBar(['Draft', 'Menunggu ACC', 'Disetujui', 'Terkirim', 'Menang'], q.status === 'Revisi' ? 'Draft' : q.status, ['Kalah', 'Dibatalkan'])}
  ${q.status === 'Revisi' && q.head_note ? `<div class="note red">Catatan revisi Head BU: ${esc(q.head_note)}</div>` : ''}${q.result_note && q.status === 'Revisi' ? `<div class="note">Hasil negosiasi klien: ${esc(q.result_note)}</div>` : ''}`;
  if (!editing) {
    const btn = [];
    if (can('quoteApprove') && q.status === 'Menunggu ACC') btn.push(`<button class="btn ok" onclick="quoteAct(${q.id},'approve')">ACC harga</button><button class="btn danger" onclick="quoteAct(${q.id},'revise')">Kembalikan untuk revisi</button>`);
    if (can('quoteEdit') && q.status === 'Disetujui') btn.push(`<button class="btn" onclick="quoteAct(${q.id},'send')">Tandai terkirim ke klien</button>`);
    if (can('quoteEdit') && q.status === 'Terkirim') btn.push(`<button class="btn ok" onclick="quoteWin(${q.id})">Menang / SPK diterima</button><button class="btn alt" onclick="quoteAct(${q.id},'negotiate')">Negosiasi (revisi harga)</button><button class="btn danger" onclick="quoteAct(${q.id},'lose')">Kalah</button>`);
    if (q.number) btn.push(`<a class="btn alt" href="#/cetak/${q.id}">🖨 Cetak penawaran</a>`);
    box.innerHTML = head + `<div class="sum"><div><small>HPP (biaya mitra)</small><b>${rup(q.hpp)}</b></div><div><small>Harga penawaran</small><b>${rup(q.price)}</b></div><div><small>Margin</small><b style="color:${q.margin_pct < META.marginMin ? 'var(--red)' : 'var(--green)'}">${pct(q.margin_pct)}</b></div></div>
    <dl class="kv"><dt>Mitra pelaksana</dt><dd>${esc(pname(q.partner_id))}</dd>${q.low_margin_reason ? `<dt>Alasan margin rendah</dt><dd>${esc(q.low_margin_reason)}</dd>` : ''}${q.head_note && q.status !== 'Revisi' ? `<dt>Catatan Head BU</dt><dd>${esc(q.head_note)}</dd>` : ''}</dl>
    <div class="tablewrap" style="margin-top:12px"><table class="qtable"><thead><tr><th>Uraian</th><th>Spesifikasi</th><th class="right">Vol</th><th>Sat</th><th class="right">HPP/unit</th><th class="right">Jumlah HPP</th></tr></thead><tbody>${items.map((it) => `<tr><td>${esc(it.desc)}</td><td>${esc(it.spec)}</td><td class="right">${it.vol}</td><td>${esc(it.unit)}</td><td class="right">${rup(it.hpp_unit)}</td><td class="right">${rup(it.vol * it.hpp_unit)}</td></tr>`).join('')}</tbody></table></div>
    ${offers.length ? `<h3 style="margin-top:14px">Pembanding harga mitra</h3>${offers.map((x) => `<div class="small">${esc(pname(x.partner_id))}: <b>${rup(x.price)}</b> ${esc(x.note)}</div>`).join('')}` : ''}
    <div class="actions" style="margin-top:14px">${btn.join('')}</div>`;
    return;
  }
  const ready = partners.filter((p) => p.status === 'Siap komersial');
  const pOpts = (sel, list = partners.filter((p) => p.status !== 'Tidak aktif')) => `<option value="">— pilih —</option>` + list.map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)} (${esc(p.status)})</option>`).join('');
  box.innerHTML = head + `<h3>Rincian pekerjaan & HPP</h3><div class="tablewrap"><table class="qtable"><thead><tr><th style="min-width:180px">Uraian</th><th style="min-width:150px">Spesifikasi</th><th style="width:80px">Vol</th><th style="width:70px">Sat</th><th style="width:140px">HPP/unit</th><th class="right">Jumlah</th><th></th></tr></thead><tbody id="qItems"></tbody></table></div>
  <button class="btn alt sm" style="margin-top:8px" id="qAdd">+ Baris</button>
  <h3 style="margin-top:16px">Pembanding harga mitra <span class="muted mini">(minta 1–3 mitra)</span></h3><div id="qOffers"></div><button class="btn alt sm" id="qAddOffer">+ Harga mitra</button>
  <div class="formgrid" style="margin-top:16px"><div class="field"><label>Mitra pelaksana terpilih * <span class="muted">(harus Siap komersial)</span></label><select id="qPartner">${pOpts(q.partner_id, ready)}</select>${ready.length ? '' : '<span class="mini" style="color:var(--red)">Belum ada mitra Siap komersial — verifikasi mitra dulu di menu Mitra.</span>'}</div>
  <div class="field"><label>Harga penawaran ke klien (Rp) *</label><input id="qPrice" type="number" min="0" step="any" inputmode="decimal" value="${q.price || ''}"></div></div>
  <div class="sum"><div><small>HPP</small><b id="sHpp">-</b></div><div><small>Harga</small><b id="sPrice">-</b></div><div><small>Margin (batas ${META.marginMin}%)</small><b id="sMargin">-</b></div></div>
  <div class="field" id="lowBox"><label>Alasan margin di bawah ${META.marginMin}% *</label><textarea id="qLow">${esc(q.low_margin_reason || '')}</textarea></div>
  <div class="actions" style="margin-top:14px"><button class="btn alt" id="qSave">Simpan draft</button><button class="btn" id="qSubmit">Simpan & ajukan ACC Head BU</button><button class="btn danger" id="qCancel">Batalkan draft</button></div>`;
  const st = { items: items.length ? items : [{ desc: '', spec: '', vol: 1, unit: 'ls', hpp_unit: 0 }], offers };
  const drawItems = () => {
    $('#qItems').innerHTML = st.items.map((it, i) => `<tr><td><input data-i="${i}" data-k="desc" value="${esc(it.desc)}"></td><td><input data-i="${i}" data-k="spec" value="${esc(it.spec)}"></td><td><input data-i="${i}" data-k="vol" type="number" step="any" inputmode="decimal" value="${it.vol}"></td><td><input data-i="${i}" data-k="unit" value="${esc(it.unit)}"></td><td><input data-i="${i}" data-k="hpp_unit" type="number" step="any" inputmode="decimal" value="${it.hpp_unit}"></td><td class="right" data-sub="${i}">${rup(it.vol * it.hpp_unit)}</td><td><button class="btn alt sm" data-del="${i}">×</button></td></tr>`).join('');
    calc();
  };
  const drawOffers = () => {
    $('#qOffers').innerHTML = st.offers.map((x, i) => `<div class="formgrid" style="grid-template-columns:2fr 1fr 2fr auto;gap:8px;margin-bottom:8px"><select class="inp" data-o="${i}" data-k="partner_id">${pOpts(x.partner_id)}</select><input class="inp" data-o="${i}" data-k="price" type="number" step="any" placeholder="Harga mitra" value="${x.price || ''}"><input class="inp" data-o="${i}" data-k="note" placeholder="Catatan (jadwal, termin…)" value="${esc(x.note || '')}"><button class="btn alt sm" data-odel="${i}">×</button></div>`).join('') || '<p class="muted small">Belum ada pembanding.</p>';
  };
  const calc = () => {
    const hpp = st.items.reduce((s, it) => s + (Number(it.vol) || 0) * (Number(it.hpp_unit) || 0), 0);
    const price = Number($('#qPrice').value) || 0;
    const m = price > 0 ? ((price - hpp) / price) * 100 : 0;
    $('#sHpp').textContent = rup(hpp); $('#sPrice').textContent = rup(price);
    $('#sMargin').textContent = pct(m); $('#sMargin').style.color = m < META.marginMin ? 'var(--red)' : 'var(--green)';
    $('#lowBox').classList.toggle('hide', !(price > 0 && m < META.marginMin));
  };
  box.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.i !== undefined) { const it = st.items[t.dataset.i]; it[t.dataset.k] = ['vol', 'hpp_unit'].includes(t.dataset.k) ? Number(t.value) || 0 : t.value; const s = box.querySelector(`[data-sub="${t.dataset.i}"]`); if (s) s.textContent = rup(it.vol * it.hpp_unit); calc(); }
    if (t.dataset.o !== undefined) { const x = st.offers[t.dataset.o]; x[t.dataset.k] = t.dataset.k === 'partner_id' ? Number(t.value) || null : t.dataset.k === 'price' ? Number(t.value) || 0 : t.value; }
    if (t.id === 'qPrice') calc();
  });
  box.addEventListener('change', (e) => { const t = e.target; if (t.dataset.o !== undefined && t.dataset.k === 'partner_id') st.offers[t.dataset.o].partner_id = Number(t.value) || null; });
  box.addEventListener('click', (e) => {
    const t = e.target;
    if (t.dataset.del !== undefined) { st.items.splice(Number(t.dataset.del), 1); if (!st.items.length) st.items.push({ desc: '', spec: '', vol: 1, unit: '', hpp_unit: 0 }); drawItems(); }
    if (t.dataset.odel !== undefined) { st.offers.splice(Number(t.dataset.odel), 1); drawOffers(); }
  });
  $('#qAdd').onclick = () => { st.items.push({ desc: '', spec: '', vol: 1, unit: '', hpp_unit: 0 }); drawItems(); };
  $('#qAddOffer').onclick = () => { st.offers.push({ partner_id: null, price: 0, note: '' }); drawOffers(); };
  const save = () => api('/quotes/' + q.id, { method: 'PUT', body: { items: st.items, partner_offers: st.offers, partner_id: Number($('#qPartner').value) || null, price: Number($('#qPrice').value) || 0, low_margin_reason: $('#qLow').value.trim() } });
  $('#qSave').onclick = async () => { await act(save, 'Draft tersimpan'); };
  $('#qSubmit').onclick = async () => { try { await act(save); await act(() => api(`/quotes/${q.id}/action`, { method: 'POST', body: { action: 'submit' } }), 'Diajukan ke Head BU'); route(); } catch {} };
  $('#qCancel').onclick = async () => { if (!confirm('Batalkan draft penawaran ini?')) return; await act(() => api(`/quotes/${q.id}/action`, { method: 'POST', body: { action: 'cancel' } }), 'Draft dibatalkan'); route(); };
  drawItems(); drawOffers();
}
async function newQuote(oppId) { PARTNERS_CACHE = null; await act(() => api(`/opportunities/${oppId}/quotes`, { method: 'POST', body: {} }), 'Draft penawaran dibuat'); route(); }
async function quoteAct(id, action) {
  const cfg = {
    approve: ['ACC harga penawaran', 'Catatan (opsional)', false, 'ACC'],
    revise: ['Kembalikan untuk revisi', 'Apa yang harus direvisi?', true, 'Kembalikan'],
    send: ['Tandai terkirim', 'Catatan pengiriman (opsional: via email/WA, kepada siapa)', false, 'Terkirim'],
    negotiate: ['Negosiasi klien', 'Permintaan / hasil negosiasi klien', true, 'Buka revisi harga'],
    lose: ['Penawaran kalah', 'Alasan kalah (harga, jadwal, spesifikasi…)', true, 'Catat kalah'],
  }[action];
  const note = await confirmNote(cfg[0], cfg[1], { required: cfg[2], submit: cfg[3], danger: ['revise', 'lose'].includes(action) });
  if (note === null) return;
  await act(() => api(`/quotes/${id}/action`, { method: 'POST', body: { action, note } }), 'Tersimpan');
  route();
}
function quoteWin(id) {
  formModal({
    title: 'Penawaran menang — SPK diterima', submit: 'Terbitkan SPK mitra',
    note: 'Sistem akan membuat Pekerjaan baru dan menerbitkan nomor SPK ke mitra secara otomatis. Unggah file SPK/PO klien di halaman pekerjaan.',
    fields: [['client_spk_no', 'Nomor SPK / PO dari klien', 'text', { required: true }], ['start_date', 'Rencana mulai', 'date'], ['due_date', 'Target selesai', 'date'], ['note', 'Catatan', 'textarea']],
    onSubmit: async (v) => { const r = await api(`/quotes/${id}/action`, { method: 'POST', body: { action: 'win', ...v } }); toast('Pekerjaan dibuat'); location.hash = '#/pekerjaan/' + r.job_id; },
  });
}
ROUTES.cetak = async (v, [id]) => {
  const d = await api('/quotes/' + id);
  const q = d.quote, o = d.opp, p = d.profile, items = JSON.parse(q.items || '[]');
  const factor = q.hpp > 0 ? q.price / q.hpp : 1;
  v.innerHTML = `<div class="actions noprint" style="margin-bottom:12px"><a class="btn alt" href="#/peluang/${o.id}">← Kembali</a><button class="btn" onclick="window.print()">Cetak / simpan PDF</button><span class="muted small">Harga satuan ke klien = HPP × faktor harga (HPP tidak ditampilkan).</span></div>
  <div class="doc"><div class="lh"><div style="display:flex;gap:12px;align-items:center"><div class="mark">T</div><div><b style="font-size:18px;letter-spacing:.08em">${esc(p.name)}</b><div class="muted small">${esc(p.group)}</div></div></div><div class="small right muted">${esc(p.address)}<br>${esc([p.phone, p.email].filter(Boolean).join(' · '))}</div></div>
  <table style="width:auto;border:0;margin-bottom:14px"><tbody>${[['Nomor', q.number], ['Tanggal', tgl(q.updated_at)], ['Perihal', 'Penawaran Harga — ' + o.project], ['Kepada', o.client_name || '—']].map(([a, b]) => `<tr><td style="border:0;padding:2px 12px 2px 0">${a}</td><td style="border:0;padding:2px 0">: ${esc(b)}</td></tr>`).join('')}</tbody></table>
  <p>Dengan hormat,<br>Bersama ini kami sampaikan penawaran harga untuk pekerjaan <b>${esc(o.project)}</b> dengan rincian sebagai berikut:</p>
  <table><thead><tr><th>No</th><th>Uraian</th><th>Spesifikasi</th><th class="right">Volume</th><th>Satuan</th><th class="right">Harga satuan</th><th class="right">Jumlah</th></tr></thead><tbody>
  ${items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.desc)}</td><td>${esc(it.spec)}</td><td class="right">${it.vol}</td><td>${esc(it.unit)}</td><td class="right">${rup(it.hpp_unit * factor)}</td><td class="right">${rup(it.vol * it.hpp_unit * factor)}</td></tr>`).join('')}
  <tr><td colspan="6" class="right"><b>TOTAL</b></td><td class="right"><b>${rup(q.price)}</b></td></tr></tbody></table>
  <p class="small" style="margin-top:14px">Ketentuan: harga belum termasuk PPN kecuali dinyatakan lain; masa berlaku penawaran 14 hari; jadwal pelaksanaan dan termin pembayaran disepakati dalam SPK.</p>
  <p style="margin-top:36px">Hormat kami,<br><br><br><br><b>Head Business Unit ${esc(p.name)}</b></p></div>`;
};

// ====================== PEKERJAAN ======================
const JOB_STEPS = ['Persiapan', 'Produksi', 'QC', 'Siap BAST', 'BAST', 'Ditagih', 'Lunas', 'Selesai'];
ROUTES.pekerjaan = async (v, [id]) => {
  if (id) return jobDetail(v, Number(id));
  const list = await api('/jobs');
  v.innerHTML = `<div class="topline"><div><h1>Pekerjaan Berjalan</h1><p class="sub">Dibuat otomatis saat penawaran menang, atau dari SPK Natara (KENDALI). SPK mitra → produksi (update mingguan) → QC → BAST → tagihan → kas.</p></div></div>
  <div class="tablewrap"><table><thead><tr><th>SPK Mitra</th><th>Pekerjaan</th><th>Mitra</th><th class="right">Nilai kontrak</th><th>Progres</th><th>Target</th><th>Status</th></tr></thead><tbody>${list.length ? list.map((j) => `<tr class="click" onclick="location.hash='#/pekerjaan/${j.id}'"><td><b>${esc(j.number)}</b>${j.natara_status ? ` <span class="tag ${j.natara_status === 'baru' ? 'orange' : 'blue'}">${j.natara_status === 'baru' ? 'Natara · konfirmasi' : 'Natara'}</span>` : ''}<div class="muted mini">SPK klien: ${esc(j.client_spk_no || '-')}</div></td><td>${esc(j.project)}<div class="muted mini">${esc(j.code)}</div></td><td>${esc(j.partner_name || '-')}</td><td class="right">${rup(j.contract_value)}${j.received ? `<div class="muted mini">diterima ${rup(j.received)}</div>` : ''}</td><td style="min-width:120px"><div class="progress"><div style="width:${j.progress}%"></div></div><span class="mini muted">${j.progress}%</span></td><td>${tgl(j.due_date)}</td><td>${tag(j.status)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">Belum ada pekerjaan. Pekerjaan muncul setelah penawaran dinyatakan menang.</td></tr>'}</tbody></table></div>`;
};
async function jobDetail(v, id) {
  const d = await api('/jobs/' + id);
  const j = d.job;
  const sum = (k) => d.finance.filter((f) => f.kind === k).reduce((s, f) => s + f.amount, 0);
  const received = sum('kas_masuk'), billed = sum('tagihan'), paidPartner = sum('bayar_mitra');
  const b = [];
  if (can('jobOps')) {
    if (j.status === 'Persiapan') b.push(`<button class="btn" onclick="jobAct(${id},'start')">Mulai produksi</button>`);
    if (j.status === 'Produksi') b.push(`<button class="btn alt" onclick="jobProgress(${id},${j.progress})">Update progres</button><button class="btn" onclick="jobAct(${id},'to_qc')">Selesai produksi → QC</button>`);
    if (j.status === 'QC') b.push(`<button class="btn ok" onclick="jobAct(${id},'qc_pass')">QC lolos</button><button class="btn danger" onclick="jobAct(${id},'qc_fail')">QC revisi</button>`);
    if (j.status === 'Siap BAST') b.push(`<button class="btn" onclick="jobAct(${id},'bast')">BAST dengan klien selesai</button>`);
    if (!['Selesai'].includes(j.status)) b.push(`<button class="btn alt" onclick='jobDates(${id})'>Jadwal</button>`);
  }
  if (can('finance')) {
    if (['BAST', 'Ditagih'].includes(j.status)) b.push(`<button class="btn" onclick="finEntry('tagihan',${id},${Math.max(0, j.contract_value - billed)})">Terbitkan tagihan</button>`);
    if (j.status === 'Ditagih') b.push(`<button class="btn ok" onclick="finEntry('kas_masuk',${id},${Math.max(0, j.contract_value - received)})">Catat kas masuk</button>`);
    if (['Produksi', 'QC', 'Siap BAST', 'BAST', 'Ditagih', 'Lunas'].includes(j.status) && paidPartner < j.partner_cost) b.push(`<button class="btn alt" onclick="finEntry('bayar_mitra',${id},${Math.max(0, j.partner_cost - paidPartner)})">Catat bayar mitra</button>`);
  }
  if (can('jobClose') && j.status === 'Lunas') b.push(`<button class="btn ok" onclick="jobAct(${id},'close')">Tutup pekerjaan</button>`);
  const labels = { tagihan: 'Tagihan', kas_masuk: 'Kas masuk', bayar_mitra: 'Bayar mitra' };
  v.innerHTML = `<div class="topline"><div><p class="sub"><a href="#/pekerjaan">← Pekerjaan</a> · <a href="#/peluang/${j.opp_id}">${esc(j.code)}</a></p><h1>${esc(j.project)}</h1><p class="sub">SPK mitra ${esc(j.number)} · SPK klien ${esc(j.client_spk_no || '-')} · penawaran ${esc(j.quote_number || '-')}</p></div><div class="actions">${b.join('')}</div></div>
  ${flowBar(JOB_STEPS, j.status)}
  <div class="grid">${metric('Nilai kontrak', rup(j.contract_value), esc(j.client_name || ''))}${metric('Biaya mitra (HPP)', rup(j.partner_cost), esc(j.partner_name || '-'))}${metric('Kas diterima', rup(received), `ditagih ${rup(billed)}`)}${metric('Margin realisasi', rup(received - paidPartner), `dibayar ke mitra ${rup(paidPartner)}`)}</div>
  <div class="row"><div>
    <div class="card"><h2>Produksi</h2><div class="progress" style="height:12px"><div style="width:${j.progress}%"></div></div><p class="small muted">Progres ${j.progress}% · mulai ${tgl(j.start_date)} · target ${tgl(j.due_date)}</p>
    ${d.updates.length ? `<ul class="timeline">${d.updates.map((u) => `<li><b>${esc({ mulai: 'Produksi dimulai', progres: 'Progres ' + u.progress + '%', ajukan_qc: 'Diajukan QC', qc: 'QC TAJAMA: ' + u.result, bast: 'BAST', inspeksi_natara: 'Inspeksi QC Natara: ' + u.result }[u.kind] || u.kind)}</b>${u.note ? ' — ' + esc(u.note) : ''}${u.kind === 'progres' && u.note ? ` <span class="tag ${u.client_visible ? 'green' : ''}" ${canVis() ? `style="cursor:pointer" title="Klik untuk ubah" onclick="setVis(${id},'update',${u.id},${!u.client_visible})"` : ''}>${u.client_visible ? '👁 catatan tampil ke klien' : 'catatan internal'}</span>` : ''}<small>${esc(u.by_name || '')} · ${wkt(u.created_at)}</small></li>`).join('')}</ul>` : '<p class="muted small">Belum ada catatan produksi.</p>'}</div>
    ${can('financeView') || can('finance') || ME.role === 'komersial' ? `<div class="card"><h2>Keuangan pekerjaan</h2>${d.finance.length ? `<div class="tablewrap"><table style="min-width:520px"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Nomor</th><th class="right">Nominal</th><th>Catatan</th></tr></thead><tbody>${d.finance.map((f) => `<tr><td>${tgl(f.entry_date)}</td><td>${labels[f.kind] || f.kind}</td><td>${esc(f.number || '')}</td><td class="right">${rup(f.amount)}</td><td>${esc(f.note || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Belum ada transaksi.</p>'}</div>` : ''}
  </div><div>${nataraCard(id, j, d.natara)}${d.natara ? '<div id="tuJob"></div>' : ''}${clientLinkCard(id, d.link, j)}${jobFilesBlock(id, d.attachments)}${logBlock(d.log)}</div></div>`;
  if (d.natara) tuJobFill(id, j);
}
const canLink = () => ['super_admin', 'head_bu', 'komersial', 'produksi'].includes(ME.role);
const canVis = () => ['super_admin', 'head_bu', 'produksi'].includes(ME.role);
const progressUrl = (t) => `${location.origin}/progres/?k=${t}`;
const fmtCode = (t) => t.slice(0, 5) + '-' + t.slice(5);
function clientLinkCard(id, link, j) {
  const url = progressUrl(link.token);
  const msg = `Yth. ${j.client_name || 'Bapak/Ibu'},\n\nProgres pekerjaan *${j.project}* dapat dipantau langsung di:\n${url}\n\nKode pantau: ${fmtCode(link.token)}\n\nTerima kasih.\nTAJAMA Workspace`;
  return `<div class="card"><div class="toolbar" style="margin:0 0 8px"><h2 style="margin:0">Pantau progres klien</h2>${link.active ? tag('Aktif') : tag('Tidak aktif')}</div>
  ${link.active ? `<p class="small" style="margin:0 0 4px">Kode pantau: <b style="font-size:17px;letter-spacing:.08em;color:var(--accent)">${fmtCode(link.token)}</b></p><p class="mini muted" style="word-break:break-all;margin:0 0 10px">${esc(url)}</p>
  <div class="actions"><button class="btn sm" onclick="copyText('${url}')">Salin link</button><a class="btn alt sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Kirim via WhatsApp</a><a class="btn alt sm" target="_blank" rel="noopener" href="${url}">Lihat tampilan klien ↗</a></div>
  <p class="mini muted">Klien melihat status, persentase progres, jadwal, catatan, dan foto yang ditandai 👁. Harga, mitra, dan temuan QC internal tidak ditampilkan.</p>` : '<p class="muted small">Link pantau dinonaktifkan; klien tidak dapat melihat progres.</p>'}
  ${canLink() ? `<div class="actions" style="margin-top:8px">${link.active ? `<button class="btn alt sm" onclick="jobLink(${id},'disable')">Nonaktifkan</button><button class="btn alt sm" onclick="jobLink(${id},'regenerate')">Buat kode baru</button>` : `<button class="btn sm" onclick="jobLink(${id},'enable')">Aktifkan</button>`}</div>` : ''}</div>`;
}
function jobFilesBlock(id, list) {
  return `<div class="card"><div class="toolbar" style="margin:0 0 8px"><h2 style="margin:0">Foto & lampiran</h2>${can('upload') ? `<button class="btn alt sm" onclick="uploadFiles('job',${id},'Foto progres')">+ Unggah</button>` : ''}</div>
  ${list.length ? list.map((a) => fileRow(a, true, canVis() ? `<button class="btn ${a.client_visible ? 'ok' : 'alt'} sm" style="white-space:nowrap" onclick="setVis(${id},'file',${a.id},${!a.client_visible})">${a.client_visible ? '👁 Tampil ke klien' : 'Internal'}</button>` : a.client_visible ? '<span class="tag green">👁 klien</span>' : '')).join('') : '<span class="muted small">Belum ada foto/lampiran</span>'}
  ${canVis() ? '<p class="mini muted">Klik tombol di kanan untuk menampilkan/menyembunyikan file dari klien.</p>' : ''}</div>`;
}
async function setVis(jobId, kind, refId, visible) { await act(() => api(`/jobs/${jobId}/visibility`, { method: 'POST', body: { kind, ref_id: refId, visible } }), visible ? 'Ditampilkan ke klien' : 'Disembunyikan dari klien'); route(); }
async function jobLink(id, action) {
  if (action === 'regenerate' && !confirm('Buat kode baru? Link/kode lama yang sudah dikirim ke klien tidak berlaku lagi.')) return;
  await act(() => api(`/jobs/${id}/link`, { method: 'POST', body: { action } }), 'Tersimpan'); route();
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('Link disalin'); } catch { prompt('Salin link ini:', t); } }
async function jobAct(id, action) {
  const cfg = {
    start: ['Mulai produksi', 'Catatan (opsional)', false], to_qc: ['Ajukan QC', 'Catatan (opsional)', false], qc_pass: ['QC lolos', 'Catatan QC (opsional)', false],
    qc_fail: ['QC revisi', 'Temuan yang harus diperbaiki mitra', true], bast: ['BAST selesai', 'Catatan BAST (no. BA, pihak penerima)', false], close: ['Tutup pekerjaan', 'Catatan penutupan', false],
  }[action];
  const note = await confirmNote(cfg[0], cfg[1], { required: cfg[2], submit: 'Simpan', danger: action === 'qc_fail' });
  if (note === null) return;
  await act(() => api(`/jobs/${id}/action`, { method: 'POST', body: { action, note } }), 'Tersimpan');
  route();
}
function jobProgress(id, cur) {
  formModal({ title: 'Update progres produksi', fields: [['progress', 'Progres (%)', 'number', { value: cur, required: true }], ['note', 'Catatan', 'textarea', { placeholder: 'mis. Rangka kusen lantai 2 selesai dirakit' }], ['kendala', 'Kendala (opsional)', 'textarea', { placeholder: 'mis. material kaca terlambat' }], ['client_visible', 'Tampilkan catatan ini ke klien', 'checkbox', { value: true, wide: true }], ['files', 'Foto progres (opsional)', 'file', { wide: true }], ['photo_visible', 'Tampilkan foto ke klien', 'checkbox', { value: true, wide: true }]], onSubmit: async (v) => {
    await api(`/jobs/${id}/action`, { method: 'POST', body: { action: 'progress', progress: v.progress, note: v.note, kendala: v.kendala, client_visible: v.client_visible } });
    if (v.files.length) { const fd = new FormData(); fd.append('entity', 'job'); fd.append('entity_id', id); fd.append('label', 'Foto progres ' + v.progress + '%'); if (v.photo_visible) fd.append('client_visible', '1'); for (const f of v.files) fd.append('files', f); await api('/attachments', { method: 'POST', form: fd }); }
    toast('Progres tersimpan'); route(); } });
}
function jobDates(id) {
  formModal({ title: 'Jadwal pekerjaan', fields: [['start_date', 'Mulai', 'date'], ['due_date', 'Target selesai', 'date']], onSubmit: async (v) => { await api('/jobs/' + id, { method: 'PUT', body: v }); toast('Jadwal tersimpan'); route(); } });
}
function finEntry(kind, jobId, suggest) {
  const title = { tagihan: 'Terbitkan tagihan ke klien', kas_masuk: 'Catat kas masuk dari klien', bayar_mitra: 'Catat pembayaran ke mitra', opex: 'Catat biaya rutin' }[kind];
  const f = [['amount', 'Nominal (Rp)', 'number', { required: true, value: suggest || '' }], ['entry_date', 'Tanggal', 'date', { value: new Date().toISOString().slice(0, 10) }]];
  if (kind === 'tagihan') f.push(['due_date', 'Jatuh tempo', 'date']);
  if (kind !== 'tagihan') f.push(['number', 'No. referensi / bukti', 'text']);
  if (kind === 'opex') f.unshift(['category', 'Pos biaya', 'select', { options: [...FIN_ITEMS, 'Lainnya'] }]);
  f.push(['note', 'Keterangan', 'textarea']);
  formModal({ title, note: kind === 'tagihan' ? 'Nomor tagihan diterbitkan otomatis (INV-TJM).' : kind === 'kas_masuk' ? 'Status pekerjaan menjadi Lunas otomatis bila total kas masuk ≥ nilai kontrak.' : '', fields: f, onSubmit: async (v) => { const r = await api('/finance/entries', { method: 'POST', body: { kind, job_id: jobId, ...v } }); toast(r.number ? `Tersimpan · ${r.number}` : 'Tersimpan'); route(); } });
}

// ====================== MITRA ======================
const partnerFields = () => [['name', 'Nama mitra', 'text', { required: true }], ['category', 'Spesialisasi', 'text', { required: true }], ['capacity', 'Kapasitas', 'text'], ['location', 'Lokasi', 'text'], ['contact_person', 'Kontak', 'text'], ['phone', 'Telepon / WA', 'text'], ['email', 'Email', 'email'], ['notes', 'Catatan / persyaratan', 'textarea']];
ROUTES.mitra = async (v, [id]) => {
  if (id) return partnerDetail(v, Number(id));
  const list = await api('/partners'); PARTNERS_CACHE = list;
  v.innerHTML = `<div class="topline"><div><h1>Mitra Produksi</h1><p class="sub">Prospek → Verifikasi (checklist 6 poin) → Siap komersial (ditetapkan Head BU)</p></div>${can('partnerEdit') ? '<button class="btn" onclick="newPartner()">+ Tambah mitra</button>' : ''}</div>
  <div class="note">Kesediaan lisan belum sama dengan “Siap komersial”. Verifikasi harga, kapasitas, standar mutu, pembayaran, dokumentasi produk, dan kesepakatan tertulis.</div>
  <div class="tablewrap"><table><thead><tr><th>Mitra</th><th>Spesialisasi</th><th>Kapasitas / Lokasi</th><th>Checklist</th><th>Kontak</th><th>Pekerjaan</th><th>Status</th></tr></thead><tbody>${list.length ? list.map((p) => { const c = JSON.parse(p.checklist || '{}'); const n = Object.keys(META.checklist).filter((k) => c[k]).length; return `<tr class="click" onclick="location.hash='#/mitra/${p.id}'"><td><b>${esc(p.name)}</b><div class="muted mini">${esc(p.code || '')}</div></td><td>${esc(p.category || '')}</td><td>${esc(p.capacity || '')}<div class="muted mini">${esc(p.location || '')}</div></td><td>${n}/6</td><td>${esc(p.contact_person || '')}<div class="muted mini">${esc(p.phone || '')}</div></td><td>${p.jobs}</td><td>${tag(p.status)}</td></tr>`; }).join('') : '<tr><td colspan="7" class="empty">Belum ada mitra. Tambahkan manual atau terima dari Pendaftaran Mitra.</td></tr>'}</tbody></table></div>`;
};
function newPartner() { formModal({ title: 'Tambah mitra', fields: partnerFields(), onSubmit: async (v) => { const r = await api('/partners', { method: 'POST', body: v }); PARTNERS_CACHE = null; toast('Mitra ditambahkan'); location.hash = '#/mitra/' + r.id; } }); }
async function partnerDetail(v, id) {
  const d = await api('/partners/' + id);
  const p = d.partner, cl = JSON.parse(p.checklist || '{}');
  const done = Object.keys(META.checklist).filter((k) => cl[k]).length;
  const b = [];
  if (can('partnerEdit')) {
    b.push(`<button class="btn alt" onclick="editPartner(${id})">Edit data</button>`);
    if (p.status === 'Prospek') b.push(`<button class="btn" onclick="partnerStatus(${id},'Verifikasi')">Mulai verifikasi</button>`);
    if (p.status !== 'Tidak aktif') b.push(`<button class="btn danger" onclick="partnerStatus(${id},'Tidak aktif')">Nonaktifkan</button>`);
    else b.push(`<button class="btn alt" onclick="partnerStatus(${id},'Prospek')">Aktifkan kembali</button>`);
  }
  if (can('partnerReady') && p.status === 'Verifikasi') b.push(`<button class="btn ok" ${done < 6 ? 'disabled title="Checklist belum lengkap"' : ''} onclick="partnerStatus(${id},'Siap komersial')">Tetapkan siap komersial</button>`);
  window._partner = p;
  v.innerHTML = `<div class="topline"><div><p class="sub"><a href="#/mitra">← Mitra</a></p><h1>${esc(p.name)}</h1><p class="sub">${esc(p.code || '')} · ${esc(p.category || '')}</p></div><div class="actions">${b.join('')}</div></div>
  ${flowBar(['Prospek', 'Verifikasi', 'Siap komersial'], p.status, ['Tidak aktif'])}
  <div class="row" style="margin-top:0"><div><div class="card"><h2>Data mitra</h2><dl class="kv"><dt>Kapasitas</dt><dd>${esc(p.capacity || '—')}</dd><dt>Lokasi</dt><dd>${esc(p.location || '—')}</dd><dt>Kontak</dt><dd>${esc(p.contact_person || '—')}</dd><dt>Telepon / WA</dt><dd>${esc(p.phone || '—')}</dd><dt>Email</dt><dd>${esc(p.email || '—')}</dd><dt>Catatan</dt><dd>${esc(p.notes || '—')}</dd></dl></div>
  <div class="card"><h2>Checklist verifikasi (${done}/6)</h2>${Object.entries(META.checklist).map(([k, l]) => `<label class="check"><input type="checkbox" data-cl="${k}" ${cl[k] ? 'checked' : ''} ${can('partnerEdit') ? '' : 'disabled'}><span>${esc(l)}</span></label>`).join('')}${can('partnerEdit') ? '<button class="btn alt sm" id="saveCl">Simpan checklist</button><p class="mini muted">Unggah bukti (daftar harga, foto sampel, kesepakatan bertanda tangan) di kartu Lampiran.</p>' : ''}</div>
  <div class="card"><h2>Riwayat pekerjaan</h2>${d.jobs.length ? d.jobs.map((j) => `<a class="inbox-item" href="#/pekerjaan/${j.id}"><span><small>${esc(j.number)}</small>${esc(j.project)} · ${rup(j.partner_cost)}</span>${tag(j.status)}</a>`).join('') : '<p class="muted small">Belum ada pekerjaan.</p>'}</div></div>
  <div>${filesBlock('partner', id, d.attachments)}${logBlock(d.log)}</div></div>`;
  const sc = $('#saveCl');
  if (sc) sc.onclick = async () => { const c = {}; document.querySelectorAll('[data-cl]').forEach((x) => (c[x.dataset.cl] = x.checked)); await act(() => api('/partners/' + id, { method: 'PUT', body: { ...p, checklist: c } }), 'Checklist tersimpan'); PARTNERS_CACHE = null; route(); };
}
function editPartner(id) { const p = window._partner; formModal({ title: 'Edit mitra', fields: partnerFields(), values: p, onSubmit: async (v) => { await api('/partners/' + id, { method: 'PUT', body: { ...v, checklist: JSON.parse(p.checklist || '{}') } }); PARTNERS_CACHE = null; toast('Tersimpan'); route(); } }); }
async function partnerStatus(id, status) {
  if (!confirm(`Ubah status mitra menjadi "${status}"?`)) return;
  await act(() => api(`/partners/${id}/action`, { method: 'POST', body: { status } }), 'Status diperbarui'); PARTNERS_CACHE = null; route();
}

// ====================== KEUANGAN ======================
let FIN_ITEMS = [];
ROUTES.keuangan = async (v) => {
  const [s, entries, dash] = await Promise.all([api('/finance/summary'), api('/finance/entries'), api('/dashboard')]);
  FIN_ITEMS = s.opex.map((x) => x.name);
  const labels = { tagihan: 'Tagihan', kas_masuk: 'Kas masuk', bayar_mitra: 'Bayar mitra', opex: 'Biaya rutin' };
  const edit = can('opexEdit');
  const month = s.month;
  const realByCat = entries.filter((f) => f.kind === 'opex' && (f.entry_date || '').startsWith(month)).reduce((a, f) => ((a[f.category || 'Lainnya'] = (a[f.category || 'Lainnya'] || 0) + f.amount), a), {});
  const cats = [...new Set([...s.opex.map((x) => x.name), ...Object.keys(realByCat)])];
  const net = s.cashInMonth - s.partnerPaidMonth - s.opexMonth;
  v.innerHTML = `<div class="topline"><div><h1>Keuangan & Forecast</h1><p class="sub">Kebutuhan kas bulanan, realisasi, dan ambang kemandirian · periode ${esc(month)}</p></div><div class="actions">${can('finance') ? `<button class="btn alt" onclick="finEntry('opex')">+ Catat biaya</button>` : ''}</div></div>
  <div class="grid">${metric('Kebutuhan kas / bulan', rup(s.monthlyNeed), `${s.opex.length} pos biaya rutin`)}${metric('Kas masuk bulan ini', rup(s.cashInMonth), `bayar mitra ${rup(s.partnerPaidMonth)}`)}${metric('Sisa kas bulan ini', `<span style="color:${net < 0 ? 'var(--red)' : 'var(--green)'}">${rup(net)}</span>`, 'kas masuk − bayar mitra − biaya rutin')}${metric('Piutang berjalan', rup(s.receivable), 'tagihan belum dibayar klien')}</div>
  <div class="split" style="margin-top:14px"><div class="card"><div class="toolbar" style="margin:0 0 8px"><h2 style="margin:0">Biaya rutin per bulan</h2>${edit ? '<button class="btn alt sm" id="opAdd">+ Pos biaya</button>' : ''}</div>
  <p class="mini muted" style="margin-top:0">Isi pos sesuai kebutuhan TAJAMA (gaji, sewa, cicilan, operasional, dll).</p>
  <div id="opList"></div>
  <div class="formgrid" style="margin-top:10px"><div class="field"><label>Margin kontribusi asumsi (%)</label><input type="number" id="opMargin" step="0.5" min="0" value="${s.marginAssumption}" ${edit ? '' : 'disabled'}></div><div class="field"><label>Omzet minimum / bulan</label><input disabled id="opMinRev" value="${rup(s.minRevenue)}"></div></div>
  ${edit ? '<button class="btn" style="margin-top:12px" id="opSave">Simpan</button>' : ''}</div>
  <div class="card"><h2>Ambang kemandirian</h2><p><b>Cakupan kebutuhan kas bulan ini: ${s.monthlyNeed ? pct(s.coverage) : '—'}</b></p><div class="progress" style="margin:8px 0"><div style="width:${Math.min(100, Math.max(0, s.coverage))}%"></div></div><p class="mini muted">(Kas masuk − bayar mitra) ÷ kebutuhan kas bulanan, dari transaksi nyata.</p>
  <div style="height:1px;background:var(--line);margin:14px 0"></div><h3>Forecast dari pipeline <span class="muted mini">(belum pasti)</span></h3><div class="grid g2">${metric('Nilai peluang aktif', rup(dash.opp.pipelineValue), dash.opp.active + ' paket')}${metric('Potensi margin', rup(dash.opp.potentialMargin), s.monthlyNeed ? `≈ ${(dash.opp.potentialMargin / s.monthlyNeed).toLocaleString('id-ID', { maximumFractionDigits: 1 })} bulan kebutuhan kas` : 'isi biaya rutin dulu')}</div></div></div>
  <div class="card" style="margin-top:14px"><h2>Rencana vs realisasi biaya — ${esc(month)}</h2>${cats.length ? `<div class="tablewrap"><table style="min-width:480px"><thead><tr><th>Pos biaya</th><th class="right">Rencana</th><th class="right">Realisasi</th><th class="right">Selisih</th></tr></thead><tbody>${cats.map((c) => { const plan = (s.opex.find((x) => x.name === c) || {}).amount || 0, real = realByCat[c] || 0; return `<tr><td>${esc(c)}</td><td class="right">${rup(plan)}</td><td class="right">${rup(real)}</td><td class="right" style="color:${real > plan ? 'var(--red)' : 'var(--green)'}">${rup(plan - real)}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted small">Belum ada pos biaya.</p>'}</div>
  <div class="card" style="margin-top:14px"><div class="toolbar" style="margin:0 0 10px"><h2 style="margin:0">Jurnal transaksi</h2><select id="jKind" class="inp"><option value="">Semua jenis</option>${Object.entries(labels).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div><div class="tablewrap"><table><thead><tr><th>Tanggal</th><th>Jenis</th><th>Nomor</th><th>Pekerjaan / pos</th><th class="right">Nominal</th><th>Keterangan</th><th>Oleh</th><th></th></tr></thead><tbody id="jRows"></tbody></table></div></div>`;
  const drawJ = () => { const k = $('#jKind').value; const rows = entries.filter((f) => !k || f.kind === k); $('#jRows').innerHTML = rows.length ? rows.map((f) => `<tr><td>${tgl(f.entry_date)}</td><td>${tag(labels[f.kind])}</td><td>${esc(f.number || '')}</td><td>${f.job_id ? `<a href="#/pekerjaan/${f.job_id}">${esc(f.job_number)}</a> ${esc(f.project || '')}` : esc(f.category || '')}</td><td class="right">${rup(f.amount)}</td><td>${esc(f.note || '')}</td><td class="mini">${esc(f.by_name || '')}</td><td>${can('finance') && ['opex', 'bayar_mitra'].includes(f.kind) ? `<button class="btn alt sm" onclick="delEntry(${f.id})">×</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="8" class="empty">Belum ada transaksi.</td></tr>'; };
  $('#jKind').onchange = drawJ; drawJ();
  { const tu = await tuCard(); const top = tu.includes('Perlu tindakan:') && v.querySelector('.topline');
    if (top) top.insertAdjacentHTML('afterend', tu); else v.insertAdjacentHTML('beforeend', tu); } // ada yang harus ditindak → tampil paling atas
  const items = s.opex.map((x) => ({ ...x }));
  const recalc = () => { const tot = items.reduce((a, x) => a + (Number(x.amount) || 0), 0), m = Number($('#opMargin').value) || 0; $('#opMinRev').value = m ? rup(tot / (m / 100)) : '—'; const t = $('#opTotal'); if (t) t.textContent = rup(tot); };
  const drawOp = () => {
    $('#opList').innerHTML = (items.length ? items.map((x, i) => `<div style="display:grid;grid-template-columns:1fr 160px auto;gap:8px;margin-bottom:8px"><input class="inp" data-op="${i}" data-k="name" value="${esc(x.name)}" placeholder="Nama pos, mis. Sewa workshop" ${edit ? '' : 'disabled'}><input class="inp" data-op="${i}" data-k="amount" type="number" min="0" step="any" inputmode="decimal" value="${x.amount || ''}" placeholder="Rp / bulan" ${edit ? '' : 'disabled'}>${edit ? `<button class="btn alt sm" data-opdel="${i}">×</button>` : '<span></span>'}</div>`).join('') : '<p class="muted small">Belum ada pos biaya.</p>') + `<div class="small" style="display:flex;justify-content:space-between;border-top:1px solid var(--line);padding-top:8px"><b>Total kebutuhan kas</b><b id="opTotal"></b></div>`;
    recalc();
  };
  drawOp();
  $('#opList').addEventListener('input', (e) => { const t = e.target; if (t.dataset.op === undefined) return; items[t.dataset.op][t.dataset.k] = t.dataset.k === 'amount' ? Number(t.value) || 0 : t.value; recalc(); });
  $('#opList').addEventListener('click', (e) => { const i = e.target.dataset.opdel; if (i === undefined) return; items.splice(Number(i), 1); drawOp(); });
  $('#opMargin').addEventListener('input', recalc);
  if (edit) {
    $('#opAdd').onclick = () => { items.push({ name: '', amount: 0 }); drawOp(); };
    $('#opSave').onclick = async () => { await act(() => api('/finance/opex', { method: 'PUT', body: { items: items.filter((x) => String(x.name).trim()), margin_assumption: Number($('#opMargin').value) || 0 } }), 'Tersimpan'); route(); };
  }
};

// ====================== TAGIHAN ANTAR UNIT ======================
// TAJAMA menagih Natara (dari halaman pekerjaan Natara) dan membayar tagihan Bangun Nusa / Ruaka Studio dengan bukti transfer.
const TU_VIEW = ['super_admin', 'head_bu', 'finance', 'manajemen'];
const tuTag = (s) => `<span class="tag ${s === 'Dibayar' ? 'green' : s === 'Dibatalkan' || s === 'Bukti ditolak' ? 'red' : 'blue'}">${esc(s)}</span>`;
async function tuKompres(f) { if (!f || !/^image\//.test(f.type) || f.size < 900000 || !window.createImageBitmap) return f; try { const b = await createImageBitmap(f); const s = Math.min(1, 1600 / Math.max(b.width, b.height)); const c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); const bl = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82)); return bl ? new File([bl], f.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : f; } catch { return f; } }
function tuBukti(t) { return t.bukti_id ? `<a href="/api/files/${t.bukti_id}" target="_blank" rel="noopener">Bukti</a>` : ''; }
async function tuCard() {
  if (!TU_VIEW.includes(ME.role)) return '';
  let d; try { d = await api('/tagihan-unit'); } catch { return ''; }
  TU_ROWS = d.rows;
  const masuk = d.rows.filter((t) => t.arah === 'masuk'), keluar = d.rows.filter((t) => t.arah === 'keluar');
  const belum = masuk.filter((t) => ['Ditagihkan', 'Bukti ditolak'].includes(t.status));
  const row = (t) => `<tr><td><b>${esc(t.nomor)}</b><div class="mini muted">${esc(t.judul)}${t.job_number ? ' · ' + esc(t.job_number) : ''}${t.keterangan ? ' — ' + esc(t.keterangan) : ''}</div></td><td>${esc(t.unit_nama)}</td><td class="right">${rup(t.nominal)}</td><td>${tuTag(t.status)}${t.status === 'Dibayar' && t.arah === 'keluar' && !t.dicek ? ' <span class="tag orange">Bukti belum dicek</span>' : ''}${t.status === 'Dibayar' ? `<div class="mini muted">${tgl(t.bayar_tanggal)} · ${rup(t.bayar_nominal)}</div>` : t.jatuh_tempo ? `<div class="mini" style="color:${t.jatuh_tempo < d.hari ? 'var(--red)' : 'var(--muted)'}">Jatuh tempo ${tgl(t.jatuh_tempo)}${t.jatuh_tempo < d.hari ? ' · lewat' : ''}</div>` : ''}${t.alasan_tolak ? `<div class="mini muted">${esc(t.alasan_tolak)}</div>` : ''}</td><td class="nowrap">${tuBukti(t)} ${t.status !== 'Dibatalkan' ? `<a class="mini" href="/api/tagihan-unit/${t.id}/cetak" target="_blank" rel="noopener">${t.status === 'Dibayar' ? 'Kwitansi' : 'Invoice'}</a>` : ''}${tuWa(t, d)}
    ${d.edit && t.arah === 'masuk' && ['Ditagihkan', 'Bukti ditolak'].includes(t.status) ? `<button class="btn sm" onclick="tuBayar(${t.id})">Bayar</button>` : ''}
    ${d.edit && t.arah === 'keluar' && t.status === 'Dibayar' && !t.dicek ? `<button class="btn ok sm" onclick="tuSesuai(${t.id})">Bukti sesuai</button>` : ''}
    ${d.edit && t.arah === 'keluar' && t.status === 'Dibayar' ? `<button class="btn alt sm" onclick="tuTolak(${t.id})">Tolak bukti</button>` : ''}
    ${d.edit && t.arah === 'keluar' && ['Ditagihkan', 'Bukti ditolak'].includes(t.status) ? `<button class="btn alt sm" onclick="tuBatal(${t.id})">Batalkan</button>` : ''}</td></tr>`;
  const tabel = (rows, kosong) => rows.length ? `<div class="tablewrap"><table style="min-width:620px"><thead><tr><th>Tagihan</th><th>Unit</th><th class="right">Nominal</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table></div>` : `<p class="muted small">${kosong}</p>`;
  return `<div class="card" style="margin-top:14px;border-left:4px solid var(--accent)"><h2>Tagihan antar unit</h2>
    ${(() => { const p = d.perlu || {}; const x = []; if (p.bayar) x.push(`${p.bayar} tagihan harus dibayar${p.telat ? ` (${p.telat} lewat jatuh tempo)` : ''}`); if (p.cek) x.push(`${p.cek} pembayaran masuk — cek buktinya`); if (p.piutangTelat) x.push(`${p.piutangTelat} tagihan kita ke unit lain lewat jatuh tempo`); return x.length ? `<div class="note ${p.telat || p.piutangTelat ? 'red' : ''}"><b>Perlu tindakan:</b> ${x.join(' · ')}</div>` : ''; })()}
    <p class="mini muted" style="margin-top:0">Bayar tagihan Bangun Nusa / Ruaka Studio dengan bukti transfer — langsung tercatat di jurnal TAJAMA dan unit penagih. Tagihan ke Natara dibuat dari halaman pekerjaan Natara.</p>
    <h3>Harus dibayar ${belum.length ? `<span class="tag orange">${belum.length} · ${rup(belum.reduce((a, t) => a + t.nominal, 0))}</span>` : ''}</h3>${tabel(masuk, 'Belum ada tagihan dari unit lain.')}
    <h3 style="margin-top:14px">Ditagihkan ke Natara</h3>${tabel(keluar, 'Belum ada tagihan ke Natara.')}
    ${d.edit && !d.rekening ? '<div class="note red" style="margin-top:10px">Rekening penerimaan TAJAMA belum diisi — unit yang ditagih tidak tahu harus transfer ke mana. Isi di bawah.</div>' : ''}
    ${d.edit ? `<div class="formgrid" style="margin-top:10px"><div class="field wide"><label>Rekening penerimaan TAJAMA (dicantumkan di tagihan)</label><input id="tuRek" value="${esc(d.rekening)}" placeholder="Bank – no. rekening – atas nama"></div></div><button class="btn alt sm" style="margin-top:8px" onclick="tuSimpanRek()">Simpan rekening</button>` : ''}</div>`;
}
let TU_ROWS = [], TU_REK = '';
function tuWa(t, d) {
  const link = (txt) => ` <a class="mini" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener" title="Pilih kontak WhatsApp lalu kirim">WA</a>`;
  const telat = t.jatuh_tempo && d.hari && t.jatuh_tempo < d.hari;
  if (t.arah === 'keluar' && ['Ditagihkan', 'Bukti ditolak'].includes(t.status)) return link(`Yth. Finance ${t.unit_nama},\nTAJAMA menagih *${t.nomor}* — ${t.judul}\nNominal: ${rup(t.nominal)}${t.jatuh_tempo ? `\nJatuh tempo: ${t.jatuh_tempo}${telat ? ' (sudah lewat)' : ''}` : ''}${t.rekening ? `\nTransfer ke: ${t.rekening}` : ''}\nMohon dibayar lewat menu Keuangan di website Anda dengan melampirkan bukti transfer. Terima kasih.`);
  if (t.arah === 'masuk' && t.status === 'Dibayar') return link(`Yth. ${t.unit_nama},\nTAJAMA sudah membayar *${t.nomor}* — ${t.judul}\nNominal: ${rup(t.bayar_nominal || t.nominal)} pada ${t.bayar_tanggal || '-'}.\nBukti transfer sudah terlampir; mohon dicek. Terima kasih.`);
  return '';
}
function tuBayar(id) {
  const t = TU_ROWS.find((x) => x.id === id); if (!t) return;
  formModal({ title: `Bayar ${t.nomor}`, note: `${esc(t.unit_nama)} · ${rup(t.nominal)}${t.rekening ? `<br>Transfer ke: <b>${esc(t.rekening)}</b>` : ''}`, submit: 'Bayar & catat',
    fields: [['tanggal', 'Tanggal bayar', 'date', { value: new Date().toISOString().slice(0, 10), required: true }], ['nominal', 'Nominal (Rp)', 'number', { value: t.nominal, required: true }], ['rekening_asal', 'Dari rekening', 'text', { wide: true }], ['bukti', 'Bukti transfer (foto/PDF)', 'file', { wide: true, required: true }], ['catatan', 'Catatan', 'textarea']],
    onSubmit: async (v) => { const f = v.bukti && v.bukti[0]; if (!f) throw new Error('Lampirkan bukti transfer'); const fd = new FormData(); for (const k of ['tanggal', 'nominal', 'rekening_asal', 'catatan']) fd.append(k, v[k] || ''); fd.append('bukti', await tuKompres(f)); const r = await act(() => api(`/tagihan-unit/${id}/bayar`, { method: 'POST', form: fd })); toast(r.message); route(); } });
}
async function tuTolak(id) { const a = await confirmNote('Tolak bukti pembayaran', 'Alasan (dikirim ke unit pembayar)', { submit: 'Tolak bukti', danger: true, note: 'Kas masuk dibatalkan di TAJAMA dan pengeluaran unit pembayar ikut dibatalkan.' }); if (a === null) return; await act(() => api(`/tagihan-unit/${id}/tolak`, { method: 'POST', body: { alasan: a } }), 'Bukti ditolak'); route(); }
async function tuBatal(id) { const a = await confirmNote('Batalkan tagihan', 'Alasan', { required: false, submit: 'Batalkan', danger: true }); if (a === null) return; await act(() => api(`/tagihan-unit/${id}/batal`, { method: 'POST', body: { alasan: a } }), 'Tagihan dibatalkan'); route(); }
async function tuSesuai(id) { await act(() => api(`/tagihan-unit/${id}/sesuai`, { method: 'POST', body: {} }), 'Ditandai sesuai'); route(); refreshBadges(); }
async function tuSimpanRek() { await act(() => api('/tagihan-unit/rekening', { method: 'PUT', body: { rekening: $('#tuRek').value } }), 'Rekening disimpan'); }
async function tuJobFill(id, j) {
  const el = $('#tuJob'); if (!el || !TU_VIEW.includes(ME.role)) return;
  let d; try { d = await api('/tagihan-unit'); } catch { return; }
  TU_ROWS = d.rows; TU_REK = d.rekening || '';
  const rows = d.rows.filter((t) => t.arah === 'keluar' && t.job_id === id);
  const aktif = rows.filter((t) => t.status !== 'Dibatalkan'); const total = aktif.reduce((a, t) => a + t.nominal, 0);
  el.innerHTML = `<div class="card" style="margin-top:14px"><h2>Tagihan ke Natara</h2>${rows.length ? `<table><tbody>${rows.map((t) => `<tr><td><b>${esc(t.nomor)}</b><div class="mini muted">${esc(t.judul)}</div></td><td class="right">${rup(t.nominal)}</td><td>${tuTag(t.status)}</td><td>${tuBukti(t)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Belum ditagihkan ke Natara.</p>'}
    ${d.edit ? `<button class="btn" onclick="tuTagihkan(${id}, ${Math.max(0, j.contract_value - total)}, '${esc(j.number)}')">Tagihkan ke Natara</button>` : ''}
    <p class="mini muted">Natara membayar di KENDALI dengan bukti transfer; kas masuk TAJAMA tercatat otomatis.</p></div>`;
}
function tuTagihkan(jobId, sisa, no) {
  formModal({ title: 'Tagihkan ke Natara', note: 'Tagihan langsung masuk ke Keuangan KENDALI. Bisa bertahap (termin).' + (TU_REK ? '' : '<br><b style="color:var(--red)">Rekening penerimaan TAJAMA belum diisi</b> — isi dulu di Keuangan & Forecast → Tagihan antar unit.'), submit: 'Kirim tagihan',
    fields: [['judul', 'Judul', 'text', { value: `Pekerjaan TAJAMA ${no}`, required: true, wide: true }], ['nominal', 'Nominal (Rp)', 'number', { value: sisa || '', required: true }], ['jatuh_tempo', 'Jatuh tempo', 'date'], ['keterangan', 'Keterangan (mis. termin 1 dari 2)', 'textarea']],
    onSubmit: async (v) => { const r = await act(() => api('/tagihan-unit', { method: 'POST', body: { job_id: jobId, ...v } })); toast(r.message, !r.terkirim); route(); } });
}
Object.assign(window, { tuBayar, tuTolak, tuBatal, tuSimpanRek, tuTagihkan, tuSesuai });
async function delEntry(id) { if (!confirm('Hapus transaksi ini?')) return; await act(() => api('/finance/entries/' + id, { method: 'DELETE' }), 'Dihapus'); route(); }

// ====================== KPI ======================
const thisMonth = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 7);
const monthOpts = (sel) => { const out = []; const d = new Date(Date.now() + 8 * 3600e3); for (let i = 0; i < 12; i++) { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)); const v = x.toISOString().slice(0, 7); out.push(`<option value="${v}" ${v === sel ? 'selected' : ''}>${x.toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</option>`); } return out.join(''); };
const scoreTxt = (s) => (s === null || s === undefined ? '—' : s.toFixed(1));
ROUTES.kpi = async (v, [uid]) => {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const period = q.get('p') || thisMonth();
  if (!uid && can('kpiTeam')) {
    const t = await api('/kpi/team?period=' + period);
    v.innerHTML = `<div class="topline"><div><h1>KPI Tim</h1><p class="sub">Skor per orang sesuai role. Indikator otomatis dihitung dari aktivitas di sistem.</p></div><div class="actions"><select class="inp" id="kPer">${monthOpts(period)}</select>${ME.role === 'head_bu' ? `<a class="btn alt" href="#/kpi/${ME.id}?p=${period}">KPI saya</a>` : ''}${can('kpiEdit') ? '<a class="btn alt" href="#/pengaturan/kpi">Atur target & bobot</a>' : ''}</div></div>
    <div class="tablewrap"><table><thead><tr><th>Nama</th><th>Role</th><th style="width:40%">Skor</th><th class="right">Nilai</th></tr></thead><tbody>${t.users.length ? t.users.map((u) => `<tr class="click" onclick="location.hash='#/kpi/${u.id}?p=${period}'"><td><b>${esc(u.name)}</b></td><td>${esc(u.roleLabel)}</td><td><div class="progress"><div style="width:${u.score || 0}%;background:${u.score >= 80 ? 'var(--green)' : u.score >= 60 ? 'var(--accent)' : 'var(--red)'}"></div></div></td><td class="right"><b>${scoreTxt(u.score)}</b>${u.measured < 100 && u.score !== null ? `<div class="mini muted">dari ${u.measured}% bobot terukur</div>` : ''}</td></tr>`).join('') : '<tr><td colspan="4" class="empty">Belum ada pengguna dengan KPI.</td></tr>'}</tbody></table></div>
    <p class="mini muted">Indikator tanpa data pada periode ini (mis. belum ada BAST) tidak ikut dihitung; skor dinormalkan dari bobot yang terukur.</p>`;
    $('#kPer').onchange = (e) => (location.hash = '#/kpi?p=' + e.target.value);
    return;
  }
  const id = uid ? Number(uid) : ME.id;
  const k = await api(`/kpi?user=${id}&period=${period}`);
  const back = can('kpiTeam') ? `<p class="sub"><a href="#/kpi?p=${period}">← KPI Tim</a></p>` : '';
  if (k.none) { v.innerHTML = `${back}<div class="topline"><div><h1>KPI ${esc(k.user.name)}</h1></div></div><div class="note">Role ${esc(k.user.roleLabel)} tidak memiliki KPI.</div>`; return; }
  v.innerHTML = `<div class="topline"><div>${back}<h1>KPI ${id === ME.id ? 'Saya' : esc(k.user.name)}</h1><p class="sub">${esc(k.user.roleLabel)} · bobot total 100%</p></div><select class="inp" id="kPer">${monthOpts(period)}</select></div>
  <div class="grid g3" style="margin-bottom:14px">${metric('Skor KPI', `<span style="color:${k.score >= 80 ? 'var(--green)' : k.score >= 60 ? 'var(--accent)' : k.score === null ? 'inherit' : 'var(--red)'}">${scoreTxt(k.score)}</span> <span class="muted small">/ 100</span>`, k.measured < 100 ? `dari ${k.measured}% bobot yang sudah terukur` : 'semua indikator terukur')}${metric('Indikator otomatis', k.rows.filter((r) => !r.manual).length, 'dihitung dari aktivitas di sistem')}${metric('Indikator penilaian', k.rows.filter((r) => r.manual).length, 'diisi Head BU / Super Admin')}</div>
  <div class="card">${k.rows.map((r) => `<div style="margin-bottom:18px"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:6px"><b>${esc(r.name)}</b><span class="small muted">${r.value === null ? '—' : r.value.toLocaleString('id-ID')} / ${r.target} ${esc(r.unit)} · bobot ${r.weight}%</span></div><div class="progress"><div style="width:${r.pct || 0}%"></div></div>${r.manual && k.canEditManual ? `<div class="field" style="max-width:220px;margin-top:8px"><label>Nilai penilaian (${esc(r.unit)})</label><input type="number" min="0" step="any" data-kpi="${r.key}" value="${r.value ?? ''}" placeholder="belum dinilai"></div>` : `<span class="mini muted">${r.manual ? (r.value === null ? 'Menunggu penilaian Head BU' : 'Dinilai oleh Head BU') : esc(r.auto || '')}${!r.manual && r.value === null ? ' · belum ada data periode ini' : ''}</span>`}</div>`).join('')}
  ${k.canEditManual && k.rows.some((r) => r.manual) ? '<button class="btn" id="kpiSave">Simpan penilaian</button>' : ''}<p class="mini muted">Skor tiap indikator dibatasi 100%; bukan penilaian resmi HRIS.</p></div>`;
  $('#kPer').onchange = (e) => (location.hash = `#/kpi${uid ? '/' + uid : ''}?p=${e.target.value}`);
  const sv = $('#kpiSave');
  if (sv) sv.onclick = async () => { const values = {}; document.querySelectorAll('[data-kpi]').forEach((x) => (values[x.dataset.kpi] = x.value)); await act(() => api('/kpi/manual', { method: 'PUT', body: { user_id: id, period, values } }), 'Penilaian tersimpan'); route(); };
};

// ====================== FORMULIR UMUM ======================
ROUTES.permintaan = async (v, [id]) => {
  if (id) {
    const d = await api('/inquiries/' + id), q = d.inquiry;
    const b = can('inquiries') && !['Diterima', 'Ditolak'].includes(q.status) ? `${q.status === 'Baru' ? `<button class="btn alt" onclick="pubAct('inquiries',${id},'review')">Tandai sedang ditinjau</button>` : ''}<button class="btn ok" onclick="pubAct('inquiries',${id},'accept')">Terima → jadikan peluang</button><button class="btn danger" onclick="pubAct('inquiries',${id},'reject')">Tolak</button>` : '';
    const wa = (q.phone || '').replace(/\D/g, '').replace(/^0/, '62');
    v.innerHTML = `<div class="topline"><div><p class="sub"><a href="#/permintaan">← Permintaan</a></p><h1>${esc(q.company)}</h1><p class="sub">${esc(q.ticket)} · masuk ${wkt(q.created_at)}</p></div><div class="actions">${b}${q.opp_id ? `<a class="btn" href="#/peluang/${q.opp_id}">Buka peluang →</a>` : ''}</div></div>
    ${flowBar(['Baru', 'Ditinjau', 'Diterima'], q.status, ['Ditolak'])}
    <div class="row" style="margin-top:0"><div class="card"><dl class="kv"><dt>Kontak</dt><dd>${esc(q.contact_person)}${q.position ? ' — ' + esc(q.position) : ''}</dd><dt>Telepon / WA</dt><dd>${esc(q.phone)} ${wa ? `· <a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</dd><dt>Email</dt><dd>${esc(q.email || '—')}</dd><dt>Jenis usaha</dt><dd>${esc(q.company_type || '—')}</dd>
    <dt>Proyek</dt><dd><b>${esc(q.project_name)}</b></dd><dt>Lokasi</dt><dd>${esc(q.project_location || '—')}</dd><dt>Jenis pekerjaan</dt><dd>${esc(q.categories || '—')}</dd><dt>Lingkup</dt><dd>${esc(q.scope || '—')}</dd><dt>Volume</dt><dd>${esc(q.volume || '—')}</dd><dt>Anggaran</dt><dd>${esc(q.budget || '—')}</dd><dt>Jadwal</dt><dd>${tgl(q.target_start)} – ${tgl(q.target_finish)}</dd><dt>Dokumen</dt><dd>${esc(q.docs_available || '—')}</dd><dt>Pesan</dt><dd>${esc(q.message || '—')}</dd>${q.review_note ? `<dt>Catatan tinjauan</dt><dd>${esc(q.review_note)}</dd>` : ''}</dl></div>
    <div>${filesBlock('inquiry', id, d.attachments, { canUpload: false })}${logBlock(d.log)}</div></div>`;
    return;
  }
  const list = await api('/inquiries');
  v.innerHTML = `<div class="topline"><div><h1>Permintaan Kerja Sama</h1><p class="sub">Masuk dari formulir umum. Terima untuk menjadikannya peluang (tahap Diajukan).</p></div><a class="btn alt" href="/#kerjasama" target="_blank">Lihat formulir ↗</a></div>
  <div class="tablewrap"><table><thead><tr><th>Tiket</th><th>Perusahaan</th><th>Proyek</th><th>Jenis pekerjaan</th><th>Kontak</th><th>Masuk</th><th>Status</th></tr></thead><tbody>${list.length ? list.map((q) => `<tr class="click" onclick="location.hash='#/permintaan/${q.id}'"><td><b>${esc(q.ticket)}</b></td><td>${esc(q.company)}<div class="muted mini">${esc(q.company_type || '')}</div></td><td>${esc(q.project_name)}<div class="muted mini">${esc(q.project_location || '')}</div></td><td class="small">${esc(q.categories || '')}</td><td>${esc(q.contact_person)}<div class="muted mini">${esc(q.phone)}</div></td><td>${tgl(q.created_at)}</td><td>${tag(q.status)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">Belum ada permintaan masuk.</td></tr>'}</tbody></table></div>`;
};
ROUTES.pendaftaran = async (v, [id]) => {
  if (id) {
    const d = await api('/applications/' + id), a = d.application;
    const b = can('applications') && !['Diterima', 'Ditolak'].includes(a.status) ? `${a.status === 'Baru' ? `<button class="btn alt" onclick="pubAct('applications',${id},'review')">Tandai sedang ditinjau</button>` : ''}<button class="btn ok" onclick="pubAct('applications',${id},'accept')">Terima → calon mitra (verifikasi)</button><button class="btn danger" onclick="pubAct('applications',${id},'reject')">Tolak</button>` : '';
    const wa = (a.phone || '').replace(/\D/g, '').replace(/^0/, '62');
    v.innerHTML = `<div class="topline"><div><p class="sub"><a href="#/pendaftaran">← Pendaftaran</a></p><h1>${esc(a.company)}</h1><p class="sub">${esc(a.ticket)} · masuk ${wkt(a.created_at)}</p></div><div class="actions">${b}${a.partner_id ? `<a class="btn" href="#/mitra/${a.partner_id}">Buka mitra →</a>` : ''}</div></div>
    ${flowBar(['Baru', 'Ditinjau', 'Diterima'], a.status, ['Ditolak'])}
    <div class="row" style="margin-top:0"><div class="card"><dl class="kv"><dt>Pemilik</dt><dd>${esc(a.owner_name || '—')}</dd><dt>Kontak</dt><dd>${esc(a.contact_person)}</dd><dt>Telepon / WA</dt><dd>${esc(a.phone)} ${wa ? `· <a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</dd><dt>Email</dt><dd>${esc(a.email || '—')}</dd><dt>Alamat</dt><dd>${esc([a.address, a.city].filter(Boolean).join(', ') || '—')}</dd>
    <dt>Bidang</dt><dd><b>${esc(a.categories || '—')}</b></dd><dt>Kapasitas</dt><dd>${esc(a.capacity || '—')}</dd><dt>Tenaga kerja</dt><dd>${esc(a.workforce || '—')}</dd><dt>Pengalaman</dt><dd>${esc(a.experience || '—')}</dd><dt>Peralatan</dt><dd>${esc(a.equipment || '—')}</dd><dt>Legalitas</dt><dd>${esc(a.legal_docs || '—')}</dd><dt>Portofolio</dt><dd>${a.portfolio_url ? `<a href="${esc(/^https?:\/\//.test(a.portfolio_url) ? a.portfolio_url : 'https://' + a.portfolio_url)}" target="_blank" rel="noopener noreferrer">${esc(a.portfolio_url)}</a>` : '—'}</dd><dt>Pesan</dt><dd>${esc(a.message || '—')}</dd>${a.review_note ? `<dt>Catatan tinjauan</dt><dd>${esc(a.review_note)}</dd>` : ''}</dl></div>
    <div>${filesBlock('application', id, d.attachments, { canUpload: false })}${logBlock(d.log)}</div></div>`;
    return;
  }
  const list = await api('/applications');
  v.innerHTML = `<div class="topline"><div><h1>Pendaftaran Mitra / Vendor</h1><p class="sub">Masuk dari formulir umum. Terima untuk menjadikannya calon mitra tahap Verifikasi.</p></div><a class="btn alt" href="/#mitra" target="_blank">Lihat formulir ↗</a></div>
  <div class="tablewrap"><table><thead><tr><th>Tiket</th><th>Usaha</th><th>Bidang</th><th>Kapasitas</th><th>Kontak</th><th>Masuk</th><th>Status</th></tr></thead><tbody>${list.length ? list.map((a) => `<tr class="click" onclick="location.hash='#/pendaftaran/${a.id}'"><td><b>${esc(a.ticket)}</b></td><td>${esc(a.company)}<div class="muted mini">${esc(a.city || '')}</div></td><td class="small">${esc(a.categories || '')}</td><td class="small">${esc((a.capacity || '').slice(0, 80))}</td><td>${esc(a.contact_person)}<div class="muted mini">${esc(a.phone)}</div></td><td>${tgl(a.created_at)}</td><td>${tag(a.status)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">Belum ada pendaftaran.</td></tr>'}</tbody></table></div>`;
};
async function pubAct(type, id, action) {
  const cfg = { review: ['Tandai sedang ditinjau', 'Catatan (opsional)', false], accept: ['Terima', 'Catatan (opsional)', false], reject: ['Tolak', 'Alasan penolakan (internal)', true] }[action];
  const note = await confirmNote(cfg[0], cfg[1], { required: cfg[2], submit: cfg[0], danger: action === 'reject' });
  if (note === null) return;
  const r = await act(() => api(`/${type}/${id}/action`, { method: 'POST', body: { action, note } }), 'Tersimpan');
  if (r.opp_id) location.hash = '#/peluang/' + r.opp_id; else if (r.partner_id) { PARTNERS_CACHE = null; location.hash = '#/mitra/' + r.partner_id; } else route();
}

// ====================== PENGATURAN ======================
ROUTES.pengaturan = async (v, [tab = 'umum']) => {
  const tabs = [['umum', 'Halaman umum & margin', can('settings')], ['pengguna', 'Pengguna & akses', can('users')], ['kpi', 'Target & bobot KPI', can('kpiEdit')], ['data', 'Data & cadangan', can('settings')], ['log', 'Log aktivitas', can('users')]].filter((t) => t[2]);
  if (!tabs.length) { v.innerHTML = '<div class="note red">Anda tidak memiliki akses ke halaman ini.</div>'; return; }
  if (!tabs.find((t) => t[0] === tab)) tab = tabs[0][0];
  v.innerHTML = `<div class="topline"><div><h1>Pengaturan</h1></div></div><div class="tabs">${tabs.map((t) => `<button class="${t[0] === tab ? 'active' : ''}" onclick="location.hash='#/pengaturan/${t[0]}'">${t[1]}</button>`).join('')}</div><div id="setBody"></div>`;
  const b = $('#setBody');
  if (tab === 'umum') {
    const s = await api('/settings');
    const pf = [['name', 'Nama (kop penawaran)'], ['group', 'Slogan kop surat'], ['address', 'Alamat workshop'], ['maps_url', 'Link Google Maps (opsional)'], ['phone', 'Telepon'], ['whatsapp', 'WhatsApp'], ['email', 'Email'], ['hours', 'Jam layanan']];
    b.innerHTML = `<div class="card"><h2>Gambar halaman umum</h2><p class="muted small">Unggah logo dan foto/visual. Bila kosong, halaman umum memakai tampilan bawaan. Format JPG/PNG/WebP, maks. 10 MB.</p><div class="grid">${Object.entries(s.imageSlots).map(([k, l]) => `<div class="card" style="background:var(--panel2)"><b class="small">${esc(l)}</b><div style="aspect-ratio:4/3;margin:10px 0;border-radius:8px;overflow:hidden;background:#131518;display:grid;place-items:center">${s.images[k] ? `<img src="/api/public/image/${k}?v=${s.images[k]}" style="width:100%;height:100%;object-fit:${k === 'logo' ? 'contain' : 'cover'}">` : '<span class="muted mini">Belum ada</span>'}</div><button class="btn alt sm" onclick="siteImage('${k}')">${s.images[k] ? 'Ganti' : 'Unggah'}</button></div>`).join('')}</div></div>
    <div class="card"><h2>Kontak & alamat</h2><p class="muted small">Tampil di bagian Lokasi halaman depan dan di kop cetak penawaran. Kontak yang kosong tidak ditampilkan.</p><form id="pfForm"><div class="formgrid">${pf.map(([k, l, t]) => fieldHtml([k, l, t || 'text'], s.profile[k])).join('')}</div>
    <h2 style="margin-top:18px">Aturan penawaran</h2><div class="formgrid">${fieldHtml(['marginMin', 'Batas margin minimum (%) — di bawah ini wajib alasan', 'number'], s.marginMin)}</div><button class="btn" style="margin-top:12px">Simpan</button></form></div>`;
    $('#pfForm').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target, profile = {}; pf.forEach(([k]) => (profile[k] = f.elements[k].value)); await act(() => api('/settings', { method: 'PUT', body: { profile, marginMin: Number(f.elements.marginMin.value) } }), 'Pengaturan tersimpan'); META = await api('/meta'); });
  }
  if (tab === 'pengguna') {
    const users = await api('/users');
    b.innerHTML = `<div class="toolbar"><p class="muted small" style="margin:0">Setiap orang login dengan username & password sendiri. Hak akses mengikuti role.</p><button class="btn" onclick="userForm()">+ Pengguna</button></div>
    <div class="tablewrap"><table><thead><tr><th>Nama</th><th>Username</th><th>Role</th><th>Kontak</th><th>Status</th><th></th></tr></thead><tbody>${users.map((u) => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.username)}</td><td>${esc(META.roles[u.role])}</td><td class="small">${esc(u.email || '')}<div class="muted">${esc(u.phone || '')}</div></td><td>${u.active ? tag('Aktif') : tag('Tidak aktif')}</td><td><button class="btn alt sm" onclick='userForm(${JSON.stringify(u).replace(/'/g, '&#39;')})'>Edit</button></td></tr>`).join('')}</tbody></table></div>
    <div class="card" style="margin-top:14px"><h2>Matriks hak akses</h2><div class="tablewrap"><table><thead><tr><th>Role</th><th>Peluang</th><th>Penawaran</th><th>Mitra</th><th>Pekerjaan</th><th>Keuangan</th><th>Formulir umum</th></tr></thead><tbody>
    <tr><td>Super Admin</td><td colspan="6">Semua akses + kelola pengguna, impor/ekspor, log</td></tr>
    <tr><td>Head BU TAJAMA</td><td>Go / No-Go, buka kembali</td><td>ACC / revisi harga</td><td>Tetapkan siap komersial</td><td>Tutup pekerjaan</td><td>Lihat, atur OPEX</td><td>Tinjau semua</td></tr>
    <tr><td>Staf Komersial</td><td>Kualifikasi, minta info</td><td>Susun, ajukan, kirim, catat hasil</td><td>Tambah, checklist</td><td>Lihat</td><td>—</td><td>Proses permintaan & pendaftaran</td></tr>
    <tr><td>PIC Natara</td><td>Kirim paket, lihat paket sendiri</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>
    <tr><td>Koordinator Produksi & QC</td><td>Lihat</td><td>Lihat</td><td>Tambah, verifikasi</td><td>Produksi, QC, BAST</td><td>—</td><td>Proses pendaftaran mitra</td></tr>
    <tr><td>Finance</td><td>Lihat</td><td>Lihat</td><td>Lihat</td><td>Tagihan, kas, bayar mitra, tutup</td><td>Penuh</td><td>—</td></tr>
    <tr><td>Tim HERFEE</td><td colspan="6">Hanya modul HERFEE Launch: update tugas, KPI, bukti gate & validasi (pengesahan oleh Head BU)</td></tr>
    <tr><td>Manajemen</td><td colspan="6">Lihat saja (dashboard, laporan, KPI, HERFEE)</td></tr></tbody></table></div></div>`;
  }
  if (tab === 'kpi') {
    const cfg = await api('/kpi/config');
    b.innerHTML = `<p class="muted small">Atur target dan bobot indikator KPI per role. Total bobot tiap role harus 100%. Periode penilaian per bulan.</p><form id="kcForm">${Object.entries(cfg).map(([role, rows]) => `<div class="card"><h2>${esc(META.roles[role])}</h2><div class="tablewrap"><table style="min-width:520px"><thead><tr><th>Indikator</th><th>Jenis</th><th style="width:130px">Target</th><th style="width:110px">Bobot (%)</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.name)} <span class="muted mini">(${esc(r.unit)})</span></td><td class="small">${r.manual ? 'Penilaian' : 'Otomatis'}</td><td><input class="inp" style="width:100%" type="number" min="0" step="any" name="${role}.${r.key}.target" value="${r.target}"></td><td><input class="inp" style="width:100%" type="number" min="0" step="1" data-role="${role}" name="${role}.${r.key}.weight" value="${r.weight}"></td></tr>`).join('')}</tbody></table></div><p class="small">Total bobot: <b data-tot="${role}"></b></p></div>`).join('')}<button class="btn">Simpan</button></form>`;
    const f = $('#kcForm');
    const tot = () => Object.keys(cfg).forEach((r) => { const t = [...f.querySelectorAll(`[data-role="${r}"]`)].reduce((a, x) => a + (Number(x.value) || 0), 0); const el = f.querySelector(`[data-tot="${r}"]`); el.textContent = t + '%'; el.style.color = t === 100 ? 'var(--green)' : 'var(--red)'; });
    f.addEventListener('input', tot); tot();
    f.addEventListener('submit', async (e) => { e.preventDefault(); const out = {}; for (const el of f.querySelectorAll('input')) { const [r, k, fld] = el.name.split('.'); ((out[r] = out[r] || {})[k] = out[r][k] || {})[fld] = Number(el.value); } await act(() => api('/kpi/config', { method: 'PUT', body: out }), 'Target & bobot KPI tersimpan'); });
  }
  if (tab === 'data') {
    b.innerHTML = `<div class="card"><h2>Ekspor cadangan</h2><p class="muted small">Unduh seluruh data (tanpa password) dalam format JSON.</p><a class="btn" href="/api/export">Unduh cadangan JSON</a></div>
    ${can('users') ? `<div class="card"><h2>Impor dari versi lokal lama</h2><p class="muted small">Pilih file <i>Backup_*.json</i> dari menu “Data & Cadangan” versi lama. Data ditambahkan (tidak menghapus data yang ada). Mitra berstatus “Siap komersial” di versi lama masuk sebagai “Verifikasi” agar checklist dilengkapi dulu.</p><input type="file" id="legacyFile" accept=".json,application/json" class="inp"> <button class="btn alt" id="legacyBtn">Impor</button></div>` : ''}`;
    const lb = $('#legacyBtn');
    if (lb) lb.onclick = async () => { const f = $('#legacyFile').files[0]; if (!f) return toast('Pilih file', true); let d; try { d = JSON.parse(await f.text()); } catch { return toast('File tidak valid', true); } const r = await act(() => api('/import-legacy', { method: 'POST', body: d })); toast(`Diimpor: ${r.opportunities} peluang, ${r.partners} mitra`); PARTNERS_CACHE = null; };
  }
  if (tab === 'log') {
    const log = await api('/audit');
    b.innerHTML = `<div class="tablewrap"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Objek</th><th>Detail</th></tr></thead><tbody>${log.map((l) => `<tr><td class="small">${wkt(l.created_at)}</td><td>${esc(l.by_name || 'Formulir umum')}</td><td>${esc(l.action)}</td><td class="small">${esc(l.entity)} #${l.entity_id ?? ''}</td><td class="small">${esc(l.detail || '')}</td></tr>`).join('')}</tbody></table></div>`;
  }
};
function userForm(u) {
  const edit = !!u;
  const f = [['name', 'Nama lengkap', 'text', { required: true }], ['username', 'Username', 'text', { required: !edit }], ['role', 'Role', 'select', { options: Object.entries(META.roles) }], ['email', 'Email', 'email'], ['phone', 'Telepon / WA', 'text'], ['password', edit ? 'Reset password (kosongkan bila tidak diubah)' : 'Password awal (min. 8)', 'text', { required: !edit }]];
  if (edit) { f.splice(1, 1); f.push(['active', 'Akun aktif', 'checkbox']); }
  formModal({ title: edit ? 'Edit pengguna' : 'Pengguna baru', fields: f, values: edit ? { ...u, active: !!u.active } : { role: 'komersial' }, onSubmit: async (v) => {
    if (edit) await api('/users/' + u.id, { method: 'PUT', body: v }); else await api('/users', { method: 'POST', body: v });
    USERS = await api('/users'); toast('Tersimpan'); route();
  } });
}

function siteImage(slot) {
  formModal({ title: 'Unggah gambar', submit: 'Unggah', fields: [['files', 'Pilih gambar (JPG/PNG/WebP)', 'file', { wide: true }]], onSubmit: async (v) => {
    if (!v.files.length) throw new Error('Pilih file');
    if (!/^image\/(jpeg|png|webp)$/.test(v.files[0].type)) throw new Error('Gunakan JPG, PNG, atau WebP');
    const fd = new FormData(); fd.append('entity', 'site'); fd.append('entity_id', 1); fd.append('label', slot); fd.append('files', v.files[0]);
    await api('/attachments', { method: 'POST', form: fd }); toast('Gambar diperbarui'); route();
  } });
}

// ====================== INVESTOR & KOLABORASI PRODUK ======================
ROUTES.kolaborasi = async (v, [id]) => {
  const kindL = { investor: 'Investor Interest', produk: 'Kolaborasi Produk' };
  if (id) {
    const d = await api('/leads/' + id), l = d.lead;
    const wa = /@/.test(l.contact) ? '' : (l.contact || '').replace(/\D/g, '').replace(/^0/, '62');
    const b = d.canEdit && l.status !== 'Ditutup' ? `${l.status === 'Baru' ? `<button class="btn alt" onclick="leadAct(${id},'review')">Tandai ditinjau</button>` : ''}${l.status !== 'Ditindaklanjuti' ? `<button class="btn ok" onclick="leadAct(${id},'follow')">Tindak lanjuti</button>` : ''}<button class="btn danger" onclick="leadAct(${id},'close')">Tutup</button>` : '';
    v.innerHTML = `<div class="topline"><div><p class="sub"><a href="#/kolaborasi">← Investor & Kolaborasi</a></p><h1>${esc(l.org || l.name)}</h1><p class="sub">${esc(l.ticket)} · ${kindL[l.kind]} · masuk ${wkt(l.created_at)}</p></div><div class="actions">${b}</div></div>
    ${flowBar(['Baru', 'Ditinjau', 'Ditindaklanjuti'], l.status, ['Ditutup'])}
    ${l.kind === 'investor' ? '<div class="note">Penjajakan awal — bukan penawaran efek atau janji imbal hasil. Komunikasi lanjutan sebaiknya melalui Head BU.</div>' : ''}
    <div class="row" style="margin-top:0"><div class="card"><dl class="kv"><dt>Nama</dt><dd>${esc(l.name)}</dd>${l.org ? `<dt>${l.kind === 'investor' ? 'Institusi' : 'Perusahaan'}</dt><dd>${esc(l.org)}</dd>` : ''}<dt>Kontak</dt><dd>${esc(l.contact)}${wa ? ` · <a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : /@/.test(l.contact) ? ` · <a href="mailto:${esc(l.contact)}">Email</a>` : ''}</dd>
    ${l.kind === 'investor' ? `<dt>Minat</dt><dd><b>${esc(l.interest)}</b></dd><dt>Catatan</dt><dd>${esc(l.note || '—')}</dd>` : `<dt>Bidang</dt><dd>${esc(l.field || '—')}</dd><dt>Aset / teknologi / material</dt><dd>${esc(l.assets || '—')}</dd><dt>Ide produk / kolaborasi</dt><dd>${esc(l.idea || '—')}</dd>`}
    ${l.review_note ? `<dt>Catatan tim</dt><dd>${esc(l.review_note)}</dd>` : ''}</dl></div><div>${filesBlock('lead', id, d.attachments, { canUpload: false })}${logBlock(d.log)}</div></div>`;
    return;
  }
  const list = await api('/leads');
  v.innerHTML = `<div class="topline"><div><h1>Investor & Kolaborasi Produk</h1><p class="sub">Masuk dari formulir “Open Collaboration” di halaman umum. Mitra produksi masuk ke Pendaftaran Mitra; kebutuhan proyek ke Permintaan Kerja Sama.</p></div><select class="inp" id="lk"><option value="">Semua jenis</option><option value="investor">Investor Interest</option><option value="produk">Kolaborasi Produk</option></select></div>
  <div class="tablewrap"><table><thead><tr><th>Tiket</th><th>Jenis</th><th>Nama / institusi</th><th>Minat / ide</th><th>Kontak</th><th>Masuk</th><th>Status</th></tr></thead><tbody id="lr"></tbody></table></div>`;
  const draw = () => { const k = $('#lk').value; const rows = list.filter((l) => !k || l.kind === k); $('#lr').innerHTML = rows.length ? rows.map((l) => `<tr class="click" onclick="location.hash='#/kolaborasi/${l.id}'"><td><b>${esc(l.ticket)}</b></td><td>${kindL[l.kind]}</td><td>${esc(l.name)}<div class="muted mini">${esc(l.org || '')}</div></td><td class="small">${esc(l.kind === 'investor' ? l.interest : (l.idea || '').slice(0, 90))}</td><td class="small">${esc(l.contact)}</td><td>${tgl(l.created_at)}</td><td>${tag(l.status)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">Belum ada data.</td></tr>'; };
  $('#lk').onchange = draw; draw();
};
async function leadAct(id, action) {
  const cfg = { review: ['Tandai ditinjau', false], follow: ['Tindak lanjuti', false], close: ['Tutup', true] }[action];
  const note = await confirmNote(cfg[0], action === 'close' ? 'Hasil akhir / alasan ditutup' : 'Catatan (opsional)', { required: cfg[1], submit: cfg[0], danger: action === 'close' });
  if (note === null) return;
  await act(() => api(`/leads/${id}/action`, { method: 'POST', body: { action, note } }), 'Tersimpan'); route();
}

// ====================== HERFEE LAUNCH ======================
const HF_TABS = [['ringkasan', 'Ringkasan'], ['roadmap', 'Roadmap & Gate'], ['kpi', 'KPI'], ['backlog', 'Backlog'], ['validasi', 'Validasi'], ['penjualan', 'Penjualan'], ['pesanan', 'Klien & Pesanan'], ['tim', 'Tim & RACI'], ['brand', 'Brand Kit']];
const hfTag = (s) => { const c = { Lulus: 'green', Selesai: 'green', Berjalan: 'blue', Tertahan: 'red', Kritis: 'red', Tinggi: 'orange', Sedang: '' }[s] ?? ''; return `<span class="tag ${c}">${esc(s)}</span>`; };
async function hfSave(kind, key, body, msg = 'Tersimpan') { await act(() => api(`/herfee/${kind}/${key}`, { method: 'PUT', body }), msg); route(); }
const kpiMet = (k) => k.actual === null || k.actual === undefined ? null : k.cmp === '<=' ? k.actual <= k.target : k.actual >= k.target;
ROUTES.herfee = async (v, [tab = 'ringkasan']) => {
  const d = await api('/herfee');
  if (!HF_TABS.find((t) => t[0] === tab)) tab = 'ringkasan';
  const gatesPass = d.gates.filter((g) => g.status === 'Lulus').length, done = d.tasks.filter((t) => t.status === 'Selesai').length, valPass = d.validations.filter((x) => x.passed).length, kpiMeasured = d.kpis.filter((k) => k.actual !== null && k.actual !== undefined).length;
  const critOpen = d.validations.filter((x) => x.level === 'Kritis' && !x.passed);
  const uname = (id) => (USERS.find((u) => u.id === id) || {}).name || '';
  v.innerHTML = `<div class="topline"><div><p class="sub" style="color:#c6d957;letter-spacing:.12em;font-size:11px;font-weight:700">HERFEE / LAUNCH OPERATIONS</p><h1>${esc(HF_TABS.find((t) => t[0] === tab)[1])}</h1><p class="sub">Coffee & Botanical Lab · Pre-opening · planning</p></div>${d.canEdit ? '' : '<span class="tag">Lihat saja</span>'}</div>
  <div class="tabs">${HF_TABS.map(([k, l]) => `<button class="${k === tab ? 'active' : ''}" onclick="location.hash='#/herfee/${k}'">${l}</button>`).join('')}</div><div id="hfBody"></div>`;
  const b = $('#hfBody');
  if (tab === 'ringkasan') {
    const next = d.gates.find((g) => g.status !== 'Lulus');
    const nextTasks = next ? d.tasks.filter((t) => t.gate === next.id && t.status !== 'Selesai') : [];
    b.innerHTML = `<div class="card" style="background:radial-gradient(600px 260px at 90% 0%,#2f7a4c,transparent 70%),#123d27;border-color:#24563b"><p class="mini" style="color:#c6d957;letter-spacing:.14em;font-weight:700;margin:0 0 6px">THE COMMUNITY BEVERAGE LAB</p><h2 style="font-size:24px;margin:0 0 6px">Build the space. Brew the culture.</h2><p class="small" style="color:#d6e3d0;margin:0;max-width:620px">Ruang komunal yang menghubungkan TAJAMA, kopi, botanical experiments, galeri, dan orang-orang dengan seduhan berbeda. Semua nilai menunggu bukti aktual.</p></div>
    <div class="grid" style="margin-top:14px">${metric('Gate disahkan', `${gatesPass}/6`, 'Target: 6 gate sebelum launch')}${metric('Pekerjaan selesai', pct((done / d.tasks.length) * 100), `${done} dari ${d.tasks.length} tugas`)}${metric('Validasi lolos', `${valPass}/${d.validations.length}`, 'Semua checklist wajib diberi bukti')}${metric('KPI terukur', `${kpiMeasured}/${d.kpis.length}`, 'Aktual kosong bukan berarti 0')}</div>
    <div class="row"><div class="card"><div class="toolbar" style="margin:0 0 8px"><h2 style="margin:0">Roadmap & titik keputusan</h2><span class="tag green">6 Gates</span></div>${d.gates.map((g) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #2c2e33"><div><b>${g.id} · ${esc(g.name)}</b> ${hfTag(g.status)}<div class="mini muted">${esc(g.week)} — ${esc(g.desc)}</div></div></div>`).join('')}</div>
    <div class="card"><h2>Kesiapan pembukaan</h2>${critOpen.length ? `<div class="note red">Belum memenuhi gate siap buka — ${critOpen.length} validasi kritis belum disahkan.</div>` : d.gates.slice(0, 5).every((g) => g.status === 'Lulus') ? '<div class="note green">Semua validasi kritis & gate G0–G4 lulus. Siap untuk keputusan Public Launch.</div>' : '<div class="note">Validasi kritis lulus, namun gate G0–G4 belum semuanya disahkan.</div>'}
    <h3 style="margin-top:14px">Keputusan berikutnya</h3><p class="small">${next ? `Selesaikan ${nextTasks.length} tugas tersisa di <b>${next.id} · ${esc(next.name)}</b> lalu sahkan gate dengan bukti sign-off.` : 'Semua gate telah disahkan.'} Jangan umumkan tanggal grand opening sampai keselamatan, sanitasi, izin dan training lolos.</p></div></div>
    <div class="row"><div class="card"><h2>Progres pekerjaan per gate</h2>${d.gates.map((g) => { const ts = d.tasks.filter((t) => t.gate === g.id), dn = ts.filter((t) => t.status === 'Selesai').length; return `<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between" class="small"><span>${g.id} · ${esc(g.name)}</span><span class="muted">${dn}/${ts.length} tugas</span></div><div class="progress"><div style="width:${ts.length ? (dn / ts.length) * 100 : 0}%;background:#7fb069"></div></div></div>`; }).join('')}</div>
    <div class="card"><h2>Pekerjaan kritis yang perlu diperhatikan</h2>${d.tasks.filter((t) => t.priority === 'Kritis' && t.status !== 'Selesai').slice(0, 6).map((t) => `<a class="inbox-item" href="#/herfee/backlog"><span><small>${t.gate} · ${esc(t.manager)} · ${t.week}</small>${esc(t.title)}</span>${hfTag(t.status)}</a>`).join('') || '<p class="muted small">Tidak ada pekerjaan kritis terbuka.</p>'}</div></div>`;
  }
  if (tab === 'roadmap') {
    b.innerHTML = `<div class="note">Milestone W1–W16 adalah target perencanaan; jadwalkan ulang setelah verifikasi teknis site, RAB, perizinan, dan pemasok. Gate dinyatakan <b>Lulus</b> hanya oleh Head BU / Super Admin dengan bukti sign-off.</div>
    ${flowBar(d.gates.map((g) => g.id + ' ' + g.name), (d.gates.find((g) => g.status !== 'Lulus') || {}).id ? d.gates.find((g) => g.status !== 'Lulus').id + ' ' + d.gates.find((g) => g.status !== 'Lulus').name : '')}
    <div class="grid g2">${d.gates.map((g) => `<div class="card" style="margin:0"><div class="toolbar" style="margin:0 0 6px"><h2 style="margin:0">${g.id} · ${esc(g.name)}</h2>${hfTag(g.status)}</div><p class="small muted" style="margin:0 0 10px">${esc(g.week)} — ${esc(g.desc)}</p>
      <div class="field"><label>Status</label><select id="gs_${g.id}" ${d.canEdit ? '' : 'disabled'}>${['Rencana', 'Berjalan', 'Tertahan', 'Lulus'].map((x) => `<option ${x === g.status ? 'selected' : ''} ${x === 'Lulus' && !d.canSign && g.status !== 'Lulus' ? 'disabled' : ''}>${x}</option>`).join('')}</select></div>
      <div class="field" style="margin-top:8px"><label>Bukti sign-off / catatan risiko</label><textarea id="ge_${g.id}" ${d.canEdit ? '' : 'disabled'}>${esc(g.evidence)}</textarea></div>
      ${d.canEdit ? `<button class="btn alt sm" style="margin-top:8px" onclick="hfSave('gate','${g.id}',{status:$('#gs_${g.id}').value,evidence:$('#ge_${g.id}').value})">Simpan</button>` : ''}${g.updated_by_name ? `<span class="mini muted"> · ${esc(g.updated_by_name)}, ${wkt(g.updated_at)}</span>` : ''}</div>`).join('')}</div>`;
  }
  if (tab === 'kpi') {
    b.innerHTML = `<div class="note">KPI adalah rancangan target awal, bukan realisasi atau benchmark resmi. Isi kolom aktual hanya setelah data diukur; target pilot dievaluasi ulang setelah 30 hari.</div><div class="toolbar"><select id="kph" class="inp"><option value="">Semua KPI</option><option>Pra-buka</option><option>Operasional</option></select></div><div class="grid g3" id="kpis"></div>`;
    const draw = () => { const f = $('#kph').value; $('#kpis').innerHTML = d.kpis.filter((k) => !f || k.phase === f).map((k) => { const met = kpiMet(k); return `<div class="card" style="margin:0"><span class="tag ${k.phase === 'Pra-buka' ? 'blue' : ''}">${esc(k.phase)}</span><h3 style="margin:10px 0 4px">${esc(k.name)}</h3><p class="small" style="margin:0">Target <b>${k.cmp === '<=' ? '≤' : '≥'}${k.target} ${esc(k.unit)}</b></p><p class="mini muted" style="margin:4px 0 10px">${esc(k.formula)}</p>
      <div class="field"><label>Aktual terukur (${esc(k.unit)})</label><input type="number" step="any" id="ka_${k.id}" value="${k.actual ?? ''}" placeholder="Belum diisi" ${d.canEdit ? '' : 'disabled'}></div>
      <p class="small" style="margin:8px 0">${met === null ? '<span class="muted">Belum diukur</span>' : met ? '<span class="tag green">Memenuhi target</span>' : '<span class="tag red">Di bawah target</span>'}</p><p class="mini muted" style="margin:0 0 8px">${esc(k.note)}</p>${d.canEdit ? `<button class="btn alt sm" onclick="hfSave('kpi','${k.id}',{actual:$('#ka_${k.id}').value})">Simpan</button>` : ''}</div>`; }).join(''); };
    $('#kph').onchange = draw; draw();
  }
  if (tab === 'backlog') {
    const mgrs = [...new Set(d.tasks.map((t) => t.manager))];
    const people = USERS.filter((u) => ['herfee', 'head_bu', 'super_admin'].includes(u.role));
    b.innerHTML = `<div class="note">Backlog usulan awal. Pilih PIC agar tugas muncul di <b>Tugas Saya</b> orang tersebut. Perubahan tersimpan di server dan terlihat oleh seluruh tim.</div>
    <div class="toolbar"><div class="actions"><select id="fg" class="inp"><option value="">Semua gate</option>${d.gates.map((g) => `<option>${g.id}</option>`).join('')}</select><select id="fs" class="inp"><option value="">Semua status</option><option>Belum mulai</option><option>Berjalan</option><option>Tertahan</option><option>Selesai</option></select><select id="fm" class="inp"><option value="">Semua manager</option>${mgrs.map((m) => `<option>${esc(m)}</option>`).join('')}</select></div><span class="muted small" id="fc"></span></div>
    <div class="tablewrap"><table><thead><tr><th>ID</th><th>Pekerjaan</th><th>Gate / target</th><th>Manager</th><th>Prioritas</th><th>PIC</th><th>Status</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>`;
    const draw = () => { const g = $('#fg').value, st = $('#fs').value, m = $('#fm').value; const rows = d.tasks.filter((t) => (!g || t.gate === g) && (!st || t.status === st) && (!m || t.manager === m)); $('#fc').textContent = rows.length + ' tugas ditampilkan';
      $('#tb').innerHTML = rows.map((t) => `<tr><td><b>${t.id}</b></td><td>${esc(t.title)}${t.note ? `<div class="mini muted">📝 ${esc(t.note)}</div>` : ''}</td><td>${t.gate} / ${t.week}</td><td class="small">${esc(t.manager)}</td><td>${hfTag(t.priority)}</td>
      <td>${d.canEdit ? `<select class="inp" style="max-width:150px" onchange="hfSave('task','${t.id}',{pic_id:this.value||null},'PIC diperbarui')"><option value="">—</option>${people.map((u) => `<option value="${u.id}" ${u.id === t.pic_id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : esc(uname(t.pic_id) || '—')}</td>
      <td>${d.canEdit ? `<select class="inp" onchange="hfSave('task','${t.id}',{status:this.value},'Status diperbarui')">${['Belum mulai', 'Berjalan', 'Tertahan', 'Selesai'].map((x) => `<option ${x === t.status ? 'selected' : ''}>${x}</option>`).join('')}</select>` : hfTag(t.status)}</td>
      <td>${d.canEdit ? `<button class="btn alt sm" onclick="hfNote('${t.id}')">Catatan</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Tidak ada tugas.</td></tr>'; };
    window._hfTasks = d.tasks; ['#fg', '#fs', '#fm'].forEach((x) => ($(x).onchange = draw)); draw();
  }
  if (tab === 'validasi') {
    b.innerHTML = `<div class="card"><h2>GO / NO-GO opening</h2><p class="small" style="margin:0"><b>${valPass} / ${d.validations.length}</b> checklist lulus · ${critOpen.length ? `<span style="color:var(--red)">${critOpen.length} item KRITIS belum lulus</span>` : '<span style="color:var(--green)">semua item kritis lulus</span>'}</p><p class="mini muted">Check berarti dokumen/bukti telah disahkan oleh pejabat atau ahli berwenang. Checklist internal ini tidak menggantikan izin atau sertifikasi formal. Tim HERFEE mengisi bukti; Head BU / Super Admin mengesahkan.</p></div>
    <div class="grid g2">${d.validations.map((x) => `<div class="card" style="margin:0;${x.passed ? 'border-color:#2b5a4a' : ''}"><div class="toolbar" style="margin:0 0 6px"><h2 style="margin:0">${esc(x.area)}</h2><span>${hfTag(x.level)} ${x.passed ? hfTag('Lulus') : ''}</span></div><p class="small muted" style="margin:0 0 10px">${esc(x.desc)}</p>
      <div class="field"><label>Bukti verifikasi</label><textarea id="ve_${x.id}" ${d.canEdit ? '' : 'disabled'} placeholder="No. dokumen, nama pemeriksa, tanggal, link file">${esc(x.evidence)}</textarea></div>
      ${d.canSign ? `<label class="check"><input type="checkbox" id="vp_${x.id}" ${x.passed ? 'checked' : ''}><span>Disahkan lulus</span></label>` : ''}
      ${d.canEdit ? `<button class="btn alt sm" onclick="hfSave('validation','${x.id}',{evidence:$('#ve_${x.id}').value${d.canSign ? `,passed:$('#vp_${x.id}').checked` : ''}})">Simpan</button>` : ''}${x.updated_by_name ? `<span class="mini muted"> · ${esc(x.updated_by_name)}, ${wkt(x.updated_at)}</span>` : ''}</div>`).join('')}</div>`;
  }
  if (tab === 'tim') {
    const roles = [['Sponsor / Brand Owner', 'Keputusan brand, investasi, risiko strategis, dan go/no-go.'], ['Launch Manager', 'Pemilik master plan, sinkronisasi pekerjaan, kontrol milestone dan eskalasi.'], ['Engineering & Facility', 'DED, struktur, utilitas, pembangunan dan commissioning.'], ['Beverage / Lab', 'Recipe R&D, tasting, SOP, mutu, inventory, hygiene dan barista.'], ['Media & Community', 'Konten, brand compliance, Instagram, jejaring dan program komunitas.'], ['Finance / Procurement', 'Budget, RAB, pembayaran vendor, POS, stok dan HPP.']];
    const raci = [['Brand identity', 'A', 'C', 'I', 'R', 'I'], ['DED + site & safety', 'A', 'R', 'R', 'C', 'I'], ['Beverage R&D + QC', 'I', 'A', 'C', 'R', 'I'], ['Media + community', 'A', 'C', 'I', 'C', 'R'], ['Budget + vendors', 'A', 'R', 'C', 'C', 'I']];
    const team = USERS.filter((u) => u.role === 'herfee');
    b.innerHTML = `<div class="grid g3">${roles.map(([r, x]) => { const n = d.tasks.filter((t) => t.manager === r), dn = n.filter((t) => t.status === 'Selesai').length; return `<div class="card" style="margin:0"><h3>${esc(r)}</h3><p class="small muted" style="margin:0 0 8px">${esc(x)}</p><span class="mini">${dn}/${n.length} tugas selesai</span></div>`; }).join('')}</div>
    <div class="card" style="margin-top:14px"><h2>RACI ringkas</h2><div class="tablewrap"><table style="min-width:560px"><thead><tr><th>Proses</th><th>Owner</th><th>Launch Manager</th><th>Engineering</th><th>Beverage</th><th>Media</th></tr></thead><tbody>${raci.map((r) => `<tr>${r.map((c, i) => `<td>${i ? `<b style="color:${c === 'A' ? 'var(--accent)' : c === 'R' ? '#9de8c7' : 'inherit'}">${c}</b>` : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="mini muted">R = Responsible · A = Accountable · C = Consulted · I = Informed. Ritme: site sync harian 15 menit; weekly gate review; monthly steering. Perubahan desain utama, anggaran besar, klaim kesehatan dan tanggal launch butuh approval.</p></div>
    <div class="card"><h2>Anggota Tim HERFEE di sistem</h2>${team.length ? team.map((u) => `<div class="small" style="padding:6px 0;border-bottom:1px solid #2c2e33">${esc(u.name)}</div>`).join('') : '<p class="muted small">Belum ada pengguna dengan role “Tim HERFEE”. Super Admin dapat menambahkannya di Pengaturan → Pengguna & akses.</p>'}</div>`;
  }
  if (tab === 'brand') {
    const pal = [['Botanical Green', '#1B5E3B'], ['Herbal Lime', '#C6D957'], ['Deep Charcoal', '#2B2B2B'], ['Warm Cream', '#F7F4EA']];
    b.innerHTML = `<div class="card" style="background:#F7F4EA;color:#1B5E3B;border:0"><p class="mini" style="letter-spacing:.14em;font-weight:700;margin:0 0 4px">LOCKED BRAND FOUNDATION</p><h2 style="font-size:34px;margin:0;letter-spacing:.04em">HERFEE</h2><p style="margin:0;font-weight:700">COFFEE & BOTANICAL LAB · Different Brews. Same Crew.</p><p class="small" style="color:#2B2B2B;margin:8px 0 0">Monogram H + siluet biji kopi · Botanical green × herbal lime · Urban, crafted & inclusive.</p></div>
    <div class="grid">${pal.map(([n, c]) => `<div class="card" style="margin:0;padding:0;overflow:hidden"><div style="height:80px;background:${c}"></div><div style="padding:12px"><b class="small">${n}</b><div class="mini muted">${c}</div></div></div>`).join('')}</div>
    <div class="row"><div class="card"><h2>Panduan ringkas media</h2><p class="small"><b style="color:#9de8c7">DO</b> — gunakan aset master · validasi fakta · foto bahan, tangan, alat, arsitektur · jelaskan proses brewing · ceritakan ruang komunal dengan hangat.</p><p class="small"><b style="color:#ffb5b5">DON'T</b> — jangan distorsi logo · jangan gunakan wajah manusia atau hewan · jangan tampilkan perempuan · jangan klaim dapat menyembuhkan penyakit · jangan pakai aset tanpa izin · jangan ubah nama HERFEE.</p><p class="mini muted">Kemiripan dengan logo pihak ketiga dan ketersediaan merek tetap perlu dinilai sebelum penggunaan komersial.</p></div>
    <div>${filesBlock('herfee', 1, d.attachments, { canUpload: d.canEdit })}<p class="mini muted">Unggah Brand Pack (logo SVG/PNG, avatar IG, template feed/story, brand guideline PDF) agar tim memakai aset resmi yang sama.</p></div></div>`;
  }
  if (tab === 'penjualan') await hfPenjualan(b, d);
  if (tab === 'pesanan') await hfPesanan(b, d);
};
// ---------- HERFEE: penjualan harian ----------
async function hfPenjualan(b, d, bulan) {
  const q = bulan || window._hfBulan || new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 7);
  window._hfBulan = q;
  const r = await api('/herfee/penjualan?bulan=' + encodeURIComponent(q));
  window._hfSales = r.rows;
  const t = r.total;
  b.innerHTML = `<div class="note">Catat penjualan per hari (dari rekap POS / kasir). Satu tanggal = satu baris; mengisi tanggal yang sama akan memperbarui datanya. HPP opsional — bila diisi, <b>Beverage COGS</b> dihitung otomatis.</div>
  <div class="toolbar"><div class="actions"><input type="month" class="inp" id="hfBln" value="${esc(r.bulan)}"></div>${r.canEdit ? '<button class="btn" onclick="hfJual()">+ Catat penjualan</button>' : ''}</div>
  <div class="grid">${metric('Omzet bulan ini', rup(t.omzet), `${t.hari} hari tercatat`)}${metric('Transaksi', t.transaksi.toLocaleString('id-ID'), 'Jumlah struk / order')}${metric('Rata-rata per transaksi', rup(t.rataTransaksi), 'Omzet ÷ transaksi')}${metric('Beverage COGS', t.cogs === null ? '—' : pct(t.cogs), 'Target ≤ 35% · dari hari yang ada HPP')}</div>
  <div class="tablewrap"><table><thead><tr><th>Tanggal</th><th>Transaksi</th><th>Omzet</th><th>HPP</th><th>Catatan</th><th>Dicatat</th><th></th></tr></thead><tbody>${r.rows.map((x) => `<tr><td><b>${tgl(x.tanggal)}</b></td><td>${(x.transaksi || 0).toLocaleString('id-ID')}</td><td>${rup(x.omzet)}</td><td>${x.hpp === null ? '<span class="muted">—</span>' : rup(x.hpp)}</td><td class="small">${esc(x.catatan || '')}</td><td class="mini muted">${esc(x.by_name || '')}<br>${wkt(x.updated_at)}</td>
    <td>${r.canEdit ? `<div class="actions"><button class="btn alt sm" onclick="hfJual('${x.tanggal}')">Ubah</button><button class="btn alt sm" onclick="hfJualHapus('${x.tanggal}')">Hapus</button></div>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Belum ada penjualan tercatat di bulan ini.</td></tr>'}</tbody></table></div>`;
  $('#hfBln').onchange = (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) hfPenjualan(b, d, e.target.value); };
}
function hfJual(tanggal) {
  const x = (window._hfSales || []).find((r) => r.tanggal === tanggal) || {};
  const hariIni = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  formModal({ title: tanggal ? `Penjualan ${tgl(tanggal)}` : 'Catat penjualan harian',
    fields: [['tanggal', 'Tanggal', 'date', { required: true }], ['transaksi', 'Jumlah transaksi', 'number', { required: true }], ['omzet', 'Omzet (Rp)', 'number', { required: true }], ['hpp', 'HPP (Rp, opsional)', 'number'], ['catatan', 'Catatan', 'textarea', { placeholder: 'Mis. hujan, ada event komunitas, menu baru' }]],
    values: { tanggal: tanggal || hariIni, transaksi: x.transaksi ?? '', omzet: x.omzet ?? '', hpp: x.hpp ?? '', catatan: x.catatan || '' },
    onSubmit: async (v) => {
      if (v.tanggal > hariIni) throw new Error('Tanggal tidak boleh di masa depan');
      if (tanggal && v.tanggal !== tanggal) throw new Error('Tanggal tidak bisa diubah — hapus lalu catat ulang di tanggal yang benar');
      if (!tanggal && (window._hfSales || []).some((r) => r.tanggal === v.tanggal) && !confirm(`Penjualan ${tgl(v.tanggal)} sudah ada. Timpa dengan angka baru?`)) return;
      await api('/herfee/penjualan/' + v.tanggal, { method: 'PUT', body: { transaksi: v.transaksi, omzet: v.omzet, hpp: v.hpp, catatan: v.catatan } });
      toast('Penjualan tersimpan'); window._hfBulan = v.tanggal.slice(0, 7); route();
    } });
}
async function hfJualHapus(tanggal) { if (!confirm(`Hapus catatan penjualan ${tgl(tanggal)}?`)) return; await act(() => api('/herfee/penjualan/' + tanggal, { method: 'DELETE' }), 'Penjualan dihapus'); route(); }
// ---------- HERFEE: klien & pesanan ----------
const HF_JENIS_KLIEN = ['Pelanggan', 'Komunitas', 'Korporat', 'Instansi', 'Lainnya'];
const HF_JENIS_PESANAN = ['Event / gathering', 'Catering / coffee break', 'Booking ruang', 'Pesanan besar', 'Lainnya'];
const HF_STATUS_PESANAN = ['Baru', 'Dikonfirmasi', 'Selesai', 'Batal'];
async function hfPesanan(b, d) {
  const [orders, clients] = await Promise.all([api('/herfee/pesanan'), api('/herfee/klien')]);
  window._hfOrders = orders; window._hfClients = clients;
  const aktif = orders.filter((o) => ['Baru', 'Dikonfirmasi'].includes(o.status));
  const piutang = orders.filter((o) => o.status !== 'Batal').reduce((a, o) => a + (o.nilai - o.dibayar), 0);
  const st = (s) => `<span class="tag ${{ Baru: 'orange', Dikonfirmasi: 'blue', Selesai: 'green', Batal: 'red' }[s] || ''}">${esc(s)}</span>`;
  b.innerHTML = `<div class="note">Pesanan = event/gathering, catering, booking ruang, atau pesanan besar dari klien. Penjualan harian di bar tetap dicatat di tab <b>Penjualan</b>.</div>
  <div class="grid">${metric('Pesanan aktif', aktif.length, 'Baru + Dikonfirmasi')}${metric('Nilai pesanan aktif', rup(aktif.reduce((a, o) => a + o.nilai, 0)), 'Belum termasuk yang selesai')}${metric('Belum dibayar', rup(piutang), 'Sisa tagihan semua pesanan')}${metric('Klien', clients.length, 'Pelanggan, komunitas, korporat')}</div>
  <div class="card"><div class="toolbar" style="margin:0 0 8px"><h2 style="margin:0">Pesanan</h2><div class="actions"><select id="hfOs" class="inp"><option value="">Semua status</option>${HF_STATUS_PESANAN.map((x) => `<option>${x}</option>`).join('')}</select>${d.canEdit ? '<button class="btn" onclick="hfOrder()">+ Pesanan baru</button>' : ''}</div></div>
  <div class="tablewrap"><table><thead><tr><th>No.</th><th>Pesanan</th><th>Klien</th><th>Tanggal</th><th>Nilai</th><th>Dibayar</th><th>Status</th><th></th></tr></thead><tbody id="hfOt"></tbody></table></div></div>
  <div class="card"><div class="toolbar" style="margin:0 0 8px"><h2 style="margin:0">Klien</h2>${d.canEdit ? '<button class="btn alt" onclick="hfKlien()">+ Klien baru</button>' : ''}</div>
  <div class="tablewrap"><table><thead><tr><th>Nama</th><th>Jenis</th><th>Kontak</th><th>Pesanan</th><th>Nilai</th><th>Terakhir</th><th></th></tr></thead><tbody>${clients.map((c) => `<tr><td><b>${esc(c.nama)}</b>${c.catatan ? `<div class="mini muted">${esc(c.catatan)}</div>` : ''}</td><td>${esc(c.jenis)}</td><td class="small">${esc(c.kontak || '—')}</td><td>${c.pesanan}</td><td>${rup(c.nilai)}</td><td>${tgl(c.terakhir)}</td>
    <td>${d.canEdit ? `<div class="actions"><button class="btn alt sm" onclick="hfKlien(${c.id})">Ubah</button>${c.pesanan ? '' : `<button class="btn alt sm" onclick="hfKlienHapus(${c.id})">Hapus</button>`}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Belum ada klien.</td></tr>'}</tbody></table></div></div>`;
  const draw = () => { const f = $('#hfOs').value; const rows = orders.filter((o) => !f || o.status === f);
    $('#hfOt').innerHTML = rows.map((o) => `<tr><td><b>${esc(o.number)}</b></td><td>${esc(o.judul)}<div class="mini muted">${esc(o.jenis || '')}${o.peserta ? ` · ${o.peserta} orang` : ''}</div>${o.catatan ? `<div class="mini muted">📝 ${esc(o.catatan)}</div>` : ''}</td><td>${esc(o.klien || '—')}${o.klien_kontak ? `<div class="mini muted">${esc(o.klien_kontak)}</div>` : ''}</td><td>${tgl(o.tanggal)}</td><td>${rup(o.nilai)}</td>
      <td>${rup(o.dibayar)}${o.status !== 'Batal' && o.nilai > o.dibayar ? `<div class="mini" style="color:var(--red)">sisa ${rup(o.nilai - o.dibayar)}</div>` : o.nilai && o.status !== 'Batal' ? '<div class="mini" style="color:var(--green)">lunas</div>' : ''}</td><td>${st(o.status)}</td>
      <td>${d.canEdit ? `<button class="btn alt sm" onclick="hfOrder(${o.id})">Ubah</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Belum ada pesanan.</td></tr>'; };
  $('#hfOs').onchange = draw; draw();
}
function hfKlien(id) {
  const c = (window._hfClients || []).find((x) => x.id === id) || {};
  formModal({ title: id ? 'Ubah klien' : 'Klien baru', fields: [['nama', 'Nama', 'text', { required: true }], ['jenis', 'Jenis', 'select', { options: HF_JENIS_KLIEN }], ['kontak', 'Kontak (WA / telepon / email)'], ['catatan', 'Catatan', 'textarea']],
    values: { nama: c.nama || '', jenis: c.jenis || 'Pelanggan', kontak: c.kontak || '', catatan: c.catatan || '' },
    onSubmit: async (v) => { await api('/herfee/klien' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: v }); toast('Klien tersimpan'); route(); } });
}
async function hfKlienHapus(id) { const c = (window._hfClients || []).find((x) => x.id === id) || {}; if (!confirm(`Hapus klien "${c.nama}"?`)) return; await act(() => api('/herfee/klien/' + id, { method: 'DELETE' }), 'Klien dihapus'); route(); }
function hfOrder(id) {
  const o = (window._hfOrders || []).find((x) => x.id === id) || {};
  const cl = window._hfClients || [];
  formModal({ title: id ? `Pesanan ${o.number}` : 'Pesanan baru', note: cl.length ? '' : 'Belum ada klien — tambahkan klien dulu agar riwayat pesanannya tercatat, atau simpan tanpa klien.',
    fields: [['judul', 'Judul pesanan', 'text', { required: true, placeholder: 'Mis. Coffee break rapat 40 orang' }], ['client_id', 'Klien', 'select', { options: [['', '— tanpa klien —'], ...cl.map((c) => [c.id, c.nama])] }], ['jenis', 'Jenis', 'select', { options: HF_JENIS_PESANAN }], ['tanggal', 'Tanggal acara / kirim', 'date'], ['peserta', 'Jumlah peserta / porsi', 'number'], ['nilai', 'Nilai pesanan (Rp)', 'number'], ['dibayar', 'Sudah dibayar (Rp)', 'number', { hint: 'DP atau pelunasan — total yang sudah diterima' }], ['status', 'Status', 'select', { options: HF_STATUS_PESANAN }], ['catatan', 'Catatan', 'textarea']],
    values: { judul: o.judul || '', client_id: o.client_id || '', jenis: o.jenis || HF_JENIS_PESANAN[0], tanggal: o.tanggal || '', peserta: o.peserta ?? '', nilai: o.nilai ?? '', dibayar: o.dibayar ?? '', status: o.status || 'Baru', catatan: o.catatan || '' },
    onSubmit: async (v) => {
      if (Number(v.dibayar || 0) > Number(v.nilai || 0)) throw new Error('Jumlah dibayar tidak boleh melebihi nilai pesanan');
      const r = await api('/herfee/pesanan' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: v }); toast(id ? 'Pesanan tersimpan' : `Pesanan ${r.number} dibuat`); route();
    } });
}
function hfNote(id) {
  const t = (window._hfTasks || []).find((x) => x.id === id) || {};
  formModal({ title: `Catatan ${id}`, fields: [['note', 'Catatan / bukti / follow-up', 'textarea']], values: { note: t.note || '' }, onSubmit: async (v) => { await api(`/herfee/task/${id}`, { method: 'PUT', body: { note: v.note } }); toast('Catatan tersimpan'); route(); } });
}

// ====================== AKUN ======================
ROUTES.akun = async (v) => {
  v.innerHTML = `<div class="topline"><div><h1>Akun Saya</h1><p class="sub">${esc(ME.name)} · ${esc(ME.username)} · ${esc(ME.roleLabel)}</p></div></div>
  <div class="card" style="max-width:520px"><h2>Ganti password</h2><form id="pwForm"><div class="field"><label>Password lama</label><input type="password" name="old_password" required autocomplete="current-password"></div><div class="field" style="margin-top:10px"><label>Password baru (min. 8)</label><input type="password" name="new_password" required minlength="8" autocomplete="new-password"></div><div class="err" id="pwErr"></div><button class="btn">Simpan</button></form></div>
  <div class="card" style="max-width:520px"><h2>Pasang di iPad / Mac</h2><p class="small muted">iPad: buka alamat ini di Safari → Bagikan → <b>Tambah ke Layar Utama</b>. Mac (Safari): File → <b>Add to Dock</b>; Chrome: ⋮ → Simpan dan bagikan → <b>Instal halaman sebagai aplikasi</b>. Data tersimpan di server, sama di semua perangkat.</p></div>`;
  $('#pwForm').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; try { await api('/me/password', { method: 'POST', body: { old_password: f.old_password.value, new_password: f.new_password.value } }); toast('Password diganti'); f.reset(); $('#pwErr').textContent = ''; } catch (err) { $('#pwErr').textContent = err.message; } });
};

boot();

// ====================== INTEGRASI MAW GROUP: NATARA (KENDALI) & BANGUN NUSA ======================
// Pekerjaan dari Natara masuk otomatis dari SPK KENDALI (tombol "Ke TAJAMA" di PR Natara).
function nataraCard(id, j, n) {
  if (!n) return '';
  const st = { baru: ['Menunggu konfirmasi Head BU', 'orange'], diterima: ['SPK diterima', 'green'], ditolak: ['Ditolak', 'red'], dibatalkan: ['Dibatalkan Natara', 'red'] }[n.status] || [n.status, ''];
  const ins = n.natara_result === 'lulus' ? '<span class="tag green">Inspeksi QC Natara: LULUS</span>' : n.natara_result === 'tidak_lulus' ? '<span class="tag red">Inspeksi QC Natara: TIDAK LULUS</span>' : '<span class="tag">Inspeksi QC Natara: belum</span>';
  const canDecide = ['super_admin', 'head_bu'].includes(ME.role) && n.status === 'baru';
  const canResp = ['super_admin', 'head_bu', 'produksi'].includes(ME.role);
  return `<div class="card" style="border-left:4px solid var(--accent)"><div class="toolbar" style="margin:0 0 8px"><h2 style="margin:0">Pekerjaan dari Natara (KENDALI)</h2><span class="tag ${st[1]}">${esc(st[0])}</span></div>
  <p class="small" style="margin:0 0 6px">Ref KENDALI <b>${esc(n.ref)}</b> · SPK Natara ${esc(j.client_spk_no || '-')}</p>
  <p class="small" style="margin:0 0 8px">${ins}</p>
  <p class="mini muted">Update progres otomatis terkirim ke KENDALI (wajib mingguan). Setelah QC TAJAMA lolos, QC Natara melakukan inspeksi di KENDALI; BAST hanya bisa setelah inspeksi Natara LULUS.</p>
  ${n.note ? `<p class="small">Catatan: ${esc(n.note)}</p>` : ''}
  ${canDecide ? `<div class="actions"><button class="btn ok" onclick="natAccept(${id})">Terima SPK</button><button class="btn danger" onclick="natReject(${id})">Tolak</button></div>` : ''}
  <h3 style="margin-top:14px">Komplain dari Natara (${n.complaints.length})</h3>
  ${n.complaints.length ? n.complaints.map((c) => `<div class="inbox-item" style="display:block"><div><b>${esc(c.kid)}</b> · ${tag(c.status)} <span class="muted mini">${esc(c.by_name || '')} · ${wkt(c.at || c.created_at)}</span></div><div class="small">${esc(c.text)}</div>${c.response ? `<div class="small" style="margin-top:4px">↳ Tanggapan: ${esc(c.response)} <span class="muted mini">${esc(c.responder || '')}</span></div>` : ''}${c.closed_note ? `<div class="mini muted">Ditutup Natara: ${esc(c.closed_note)}</div>` : ''}${canResp && c.status !== 'Ditutup' ? `<div class="actions" style="margin-top:6px"><button class="btn sm" onclick="natRespond(${id},${c.id})">${c.response ? 'Perbarui tanggapan' : 'Tanggapi'}</button></div>` : ''}</div>`).join('') : '<p class="muted small">Belum ada komplain.</p>'}</div>`;
}
async function natAccept(id) {
  const ps = await partnersAll().catch(() => []);
  formModal({ title: 'Terima SPK Natara', note: 'Pilih mitra pelaksana dan biaya mitra (HPP) agar margin tercatat. SPK diterima akan dikabarkan ke KENDALI.', fields: [['partner_id', 'Mitra pelaksana', 'select', { options: [['', '— dikerjakan internal / pilih nanti —'], ...ps.filter((p) => p.status !== 'Tidak aktif').map((p) => [p.id, p.name])] }], ['partner_cost', 'Biaya mitra / HPP (Rp)', 'number'], ['start_date', 'Mulai', 'date'], ['due_date', 'Target selesai', 'date'], ['note', 'Catatan untuk Natara', 'textarea']], submit: 'Terima SPK', onSubmit: async (v) => { await api(`/jobs/${id}/natara`, { method: 'POST', body: { action: 'accept', ...v } }); toast('SPK Natara diterima'); route(); } });
}
async function natReject(id) { const note = await confirmNote('Tolak SPK Natara', 'Alasan penolakan (dikirim ke KENDALI)', { danger: true, submit: 'Tolak' }); if (note === null) return; await act(() => api(`/jobs/${id}/natara`, { method: 'POST', body: { action: 'reject', note } }), 'SPK ditolak'); route(); }
async function natRespond(id, cid) { const note = await confirmNote('Tanggapi komplain Natara', 'Tanggapan / tindakan perbaikan (dikirim ke KENDALI)', { submit: 'Kirim tanggapan' }); if (note === null) return; await act(() => api(`/jobs/${id}/natara`, { method: 'POST', body: { action: 'respond', complaint_id: cid, note } }), 'Tanggapan terkirim ke Natara'); route(); }

// ---------- Request Material ke Bangun Nusa ----------
const MRP = { create: ['super_admin', 'head_bu', 'produksi'], approve: ['super_admin', 'head_bu'], forward: ['super_admin', 'admin_tajama'], receive: ['super_admin', 'head_bu', 'produksi'], view: ['super_admin', 'head_bu', 'produksi', 'admin_tajama', 'finance', 'manajemen', 'komersial'] };
const mrCan = (k) => !!ME && MRP[k].includes(ME.role);
const MR_SJ = { disiapkan: 'Disiapkan', dikirim: 'Dikirim', sampai: 'Sampai di lokasi', diterima: 'Diterima' };
const mrJ = (s, d) => { try { return JSON.parse(s || ''); } catch { return d; } };
let MR_ROWS = [], MR_KAT = null;
ROUTES.material = async (v) => {
  MR_ROWS = await api('/material');
  const c = (s) => MR_ROWS.filter((r) => r.status === s).length;
  v.innerHTML = `<div class="topline"><div><h1>Request Material</h1><p class="sub">Koordinator Produksi mengajukan → Head BU ACC → Admin TAJAMA meneruskan ke Bangun Nusa → barang dikirim → penerima menekan Diterima. Harga boleh diisi sendiri; bila beda, Bangun Nusa mengajukan penawaran (negosiasi).</p></div><div class="actions">${mrCan('create') ? '<button class="btn" onclick="mrForm()">+ Request material</button>' : ''}</div></div>
  <div class="grid">${metric('Menunggu ACC Head BU', c('Menunggu ACC'))}${metric('Menunggu Admin TAJAMA', c('Disetujui') + c('Negosiasi harga'))}${metric('Diproses / dikirim BN', c('Terkirim ke Bangun Nusa') + c('Diterima Bangun Nusa') + c('Diterima sebagian') + c('Dalam pengiriman'))}${metric('Sampai, perlu konfirmasi', c('Barang sampai'))}</div>
  <div class="tablewrap"><table><thead><tr><th>No.</th><th>Untuk</th><th>Barang</th><th class="right">Perkiraan nilai</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${MR_ROWS.length ? MR_ROWS.map((r) => { const it = mrJ(r.items, []), bn = mrJ(r.bn, {}); return `<tr><td><b>${esc(r.number)}</b>${bn.nomor ? `<div class="mini muted">BN: ${esc(bn.nomor)}</div>` : ''}<div class="mini muted">${esc(r.creator || '')} · ${tgl(r.created_at)}</div></td><td>${esc(r.project || '')}${r.job_number ? `<div class="mini muted">${esc(r.job_number)}</div>` : ''}</td><td class="small">${it.slice(0, 3).map((i) => `${esc(i.nama)} — ${i.qty} ${esc(i.satuan || '')}`).join('<br>')}${it.length > 3 ? `<br>+${it.length - 3} lainnya` : ''}</td><td class="right">${rup(bn.nilai_diterima || it.reduce((s, i) => s + i.qty * i.harga, 0))}</td><td>${tag(r.status)}${r.return_note && ['Dikembalikan', 'Ditolak'].includes(r.status) ? `<div class="mini muted">${esc(r.return_note)}</div>` : ''}${bn.keterangan && ['Diterima sebagian', 'Ditolak Bangun Nusa', 'Negosiasi harga'].includes(r.status) ? `<div class="mini muted">BN: ${esc(bn.keterangan)}</div>` : ''}</td><td><div class="actions">${mrButtons(r)}</div></td></tr>`; }).join('') : '<tr><td colspan="6" class="empty">Belum ada request material.</td></tr>'}</tbody></table></div>`;
};
function mrButtons(r) {
  const b = [`<button class="btn alt sm" onclick="mrDetail(${r.id})">Detail</button>`];
  if (mrCan('create') && ['Draft', 'Dikembalikan'].includes(r.status)) b.push(`<button class="btn alt sm" onclick="mrForm(${r.id})">Edit</button><button class="btn sm" onclick="mrAct(${r.id},'submit')">Ajukan</button>`); if (mrCan('create') || (r.forwarded_at && mrCan('forward'))) { if (!['Draft', 'Dikembalikan'].includes(r.status)) b.push(`<button class="btn alt sm" onclick="mrForm(${r.id})">Edit</button>`); b.push(`<button class="btn danger sm" onclick="mrHapus(${r.id})">Hapus</button>`) };
  if (mrCan('approve') && r.status === 'Menunggu ACC') b.push(`<button class="btn ok sm" onclick="mrAct(${r.id},'approve')">ACC</button><button class="btn alt sm" onclick="mrAct(${r.id},'return')">Kembalikan</button><button class="btn danger sm" onclick="mrAct(${r.id},'reject')">Tolak</button>`);
  if (mrCan('forward') && r.status === 'Disetujui') b.push(`<button class="btn sm" onclick="mrForward(${r.id})">Teruskan ke Bangun Nusa</button><button class="btn alt sm" onclick="mrAct(${r.id},'return')">Kembalikan</button>`);
  if (['super_admin', 'head_bu', 'admin_tajama'].includes(ME.role) && r.status === 'Negosiasi harga') b.push(`<button class="btn sm" onclick="mrNego(${r.id})">Tanggapi harga</button>`);
  if (mrCan('receive') && r.status === 'Barang sampai') b.push(`<button class="btn ok sm" onclick="mrReceive(${r.id})">Diterima</button>`);
  return b.join('');
}
async function mrForm(id) {
  const r = id ? MR_ROWS.find((x) => x.id === id) : null;
  if (!MR_KAT) { const k = await api('/material/katalog').catch(() => ({ ok: false, materials: [] })); MR_KAT = k; }
  const jobs = await api('/jobs').catch(() => []);
  let items = r ? mrJ(r.items, []) : [{ nama: '', qty: 1, satuan: '', harga: '', spesifikasi: '' }];
  const kat = MR_KAT.materials || [];
  openModal(r ? 'Edit request material' : 'Request material ke Bangun Nusa', `<form id="mrf"><div class="formgrid">
  <div class="field"><label>Untuk pekerjaan</label><select name="job_id"><option value="">— Workshop / stok TAJAMA —</option>${jobs.filter((j) => !['Selesai', 'Batal'].includes(j.status)).map((j) => `<option value="${j.id}" ${r && r.job_id === j.id ? 'selected' : ''}>${esc(j.number)} · ${esc(j.project)}</option>`).join('')}</select></div>
  <div class="field"><label>Nama proyek / keperluan</label><input name="project" value="${esc(r?.project || '')}" placeholder="mis. Workshop Maros"></div>
  <div class="field wide"><label>Alamat kirim</label><input name="address" value="${esc(r?.address || '')}"></div>
  <div class="field"><label>Dibutuhkan tanggal</label><input type="date" name="needed_date" value="${esc(r?.needed_date || '')}"></div>
  <div class="field"><label>Kontak penerima</label><input name="contact" value="${esc(r?.contact || '')}"></div></div>
  ${MR_KAT.ok ? `<datalist id="mrKat">${kat.map((m) => `<option value="${esc(m.nama)}">${esc(m.kode)} · ${esc(m.satuan)} · ${rup(m.harga_jual)}</option>`).join('')}</datalist>` : `<div class="note">Katalog Bangun Nusa belum terbuka (${esc(MR_KAT.message || 'belum tersambung')}). Barang tetap bisa ditulis manual.</div>`}
  <div class="tablewrap" style="margin-top:10px"><table style="min-width:640px"><thead><tr><th>Barang</th><th>Spesifikasi</th><th>Jumlah</th><th>Satuan</th><th>Harga satuan</th><th></th></tr></thead><tbody id="mrItems"></tbody></table></div>
  <button type="button" class="btn alt sm" id="mrAdd">+ Barang</button> <span class="small">Perkiraan total: <b id="mrTot">Rp0</b></span>
  <div class="field wide" style="margin-top:10px"><label>Catatan</label><textarea name="notes">${esc(r?.notes || '')}</textarea></div>
  <label class="check wide"><input type="checkbox" name="submit" checked><span>Langsung ajukan ke Head BU</span></label>
  <div class="err" id="mrErr"></div><div class="actions" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn alt" onclick="closeModal()">Batal</button><button type="submit" class="btn">Simpan</button></div></form>`);
  const byName = (n) => kat.find((m) => String(m.nama).toLowerCase() === String(n || '').trim().toLowerCase());
  const read = (all) => [...document.querySelectorAll('#mrItems tr')].map((tr) => { const g = (c) => tr.querySelector(c).value.trim(); const m = byName(g('.n')); return { kode: m ? m.kode : '', nama: g('.n'), spesifikasi: g('.s'), qty: Number(g('.q')) || 0, satuan: g('.u') || (m ? m.satuan : ''), harga: Number(g('.h')) || 0 }; }).filter((x) => all || (x.nama && x.qty > 0));
  const tot = () => { let t = 0; document.querySelectorAll('#mrItems tr').forEach((tr) => { const m = byName(tr.querySelector('.n').value); if (m && !tr.querySelector('.u').value) tr.querySelector('.u').value = m.satuan; if (m && !tr.querySelector('.h').value) tr.querySelector('.h').value = Math.round(m.harga_jual); t += (Number(tr.querySelector('.q').value) || 0) * (Number(tr.querySelector('.h').value) || 0); }); $('#mrTot').textContent = rup(t); };
  const draw = () => { $('#mrItems').innerHTML = items.map((x, i) => `<tr><td><input class="n" list="mrKat" value="${esc(x.nama || '')}" placeholder="Ketik / pilih katalog"></td><td><input class="s" value="${esc(x.spesifikasi || '')}" placeholder="merek, ukuran"></td><td><input class="q" type="number" step="any" min="0" value="${esc(x.qty ?? '')}" style="width:80px"></td><td><input class="u" value="${esc(x.satuan || '')}" style="width:70px"></td><td><input class="h" type="number" step="any" min="0" value="${esc(x.harga || '')}" style="width:120px"></td><td><button type="button" class="btn danger sm" data-del="${i}">×</button></td></tr>`).join(''); document.querySelectorAll('#mrItems [data-del]').forEach((b) => (b.onclick = () => { items = read(true); items.splice(Number(b.dataset.del), 1); if (!items.length) items.push({ qty: 1 }); draw(); })); document.querySelectorAll('#mrItems input').forEach((x) => (x.oninput = tot)); tot(); };
  $('#mrAdd').onclick = () => { items = read(true); items.push({ qty: 1 }); draw(); }; draw();
  $('#mrf').onsubmit = async (e) => { e.preventDefault(); const f = e.target; const body = { job_id: f.job_id.value || null, project: f.project.value, address: f.address.value, needed_date: f.needed_date.value, contact: f.contact.value, notes: f.notes.value, items: read(false), submit: f.submit.checked };
    try { await api(r ? '/material/' + r.id : '/material', { method: r ? 'PUT' : 'POST', body }); closeModal(); toast(body.submit ? 'Diajukan ke Head BU' : 'Tersimpan'); route(); } catch (err) { if (err.message !== '401') $('#mrErr').textContent = err.message; } };
}
function mrDetailHtml(r) {
  const it = mrJ(r.items, []), bn = mrJ(r.bn, {}), h = mrJ(r.history, []);
  const rows = bn.items && bn.items.length ? bn.items.map((i) => `<tr><td>${esc(i.nama)}${i.spesifikasi ? `<div class="mini muted">${esc(i.spesifikasi)}</div>` : ''}${i.keterangan ? `<div class="mini muted">${esc(i.keterangan)}</div>` : ''}</td><td class="right">${i.qty_diminta} ${esc(i.satuan || '')}</td><td class="right">${i.qty_disanggupi ?? '-'}</td><td class="right">${i.qty_dikirim ?? '-'}</td><td class="right">${i.qty_diterima ?? '-'}</td><td class="right">${i.harga_diminta ? rup(i.harga_diminta) : '-'}</td><td class="right">${rup(r.status === 'Negosiasi harga' ? i.harga_tawar || i.harga_satuan : i.harga_satuan)}</td></tr>`).join('') : it.map((i) => `<tr><td>${esc(i.nama)}${i.spesifikasi ? `<div class="mini muted">${esc(i.spesifikasi)}</div>` : ''}</td><td class="right">${i.qty} ${esc(i.satuan || '')}</td><td>-</td><td>-</td><td>-</td><td class="right">${i.harga ? rup(i.harga) : '-'}</td><td>-</td></tr>`).join('');
  return `<div class="note">${esc(r.number)} · ${tag(r.status)}${bn.nomor ? ` · Order BN <b>${esc(bn.nomor)}</b>` : ''}${r.payment_mode ? ` · ${r.payment_mode === 'rekap_bulanan' ? 'Rekap bulanan' : 'Bayar per order'}` : ''}</div>
  <div class="tablewrap"><table style="min-width:640px"><thead><tr><th>Barang</th><th class="right">Diminta</th><th class="right">Disanggupi</th><th class="right">Dikirim</th><th class="right">Diterima</th><th class="right">Harga diminta</th><th class="right">Harga BN</th></tr></thead><tbody>${rows}</tbody></table></div>
  ${bn.keterangan ? `<p class="small"><b>Keterangan Bangun Nusa:</b> ${esc(bn.keterangan)}</p>` : ''}
  ${(bn.pengiriman || []).length ? `<h3>Pengiriman</h3>${bn.pengiriman.map((k) => `<div class="small">${esc(k.surat_jalan)} — ${esc(MR_SJ[k.status] || k.status)} ${k.pengantar ? '· ' + esc(k.pengantar) : ''} ${k.perkiraan_tiba ? '· tiba ' + tgl(k.perkiraan_tiba) : ''}</div>`).join('')}` : ''}
  <h3>Riwayat</h3><ul class="timeline">${h.slice().reverse().map((x) => `<li>${esc(x.action)}${x.note ? ' — ' + esc(x.note) : ''}<small>${esc(x.by || '')} · ${wkt(x.at)}</small></li>`).join('')}</ul>`;
}
async function mrDetail(id) {
  const r = MR_ROWS.find((x) => x.id === id); if (!r) return;
  openModal('Request material ' + r.number, mrDetailHtml(r) + (r.forwarded_at ? `<div class="actions" style="justify-content:flex-end"><button class="btn alt" onclick="mrAct(${id},'refresh',true)">Perbarui dari Bangun Nusa</button></div>` : ''));
}
async function mrAct(id, action, silent) {
  let note = '';
  if (!silent) { const need = ['return', 'reject'].includes(action); note = await confirmNote({ submit: 'Ajukan ke Head BU', approve: 'ACC request material', return: 'Kembalikan untuk diperbaiki', reject: 'Tolak request' }[action], need ? 'Alasan' : 'Catatan (opsional)', { required: need, danger: action === 'reject', submit: 'Simpan' }); if (note === null) return; }
  await act(() => api(`/material/${id}/action`, { method: 'POST', body: { action, note } }), 'Tersimpan'); if (silent) closeModal(); route();
}
function mrForward(id) {
  formModal({ title: 'Teruskan ke Bangun Nusa', note: 'Order dikirim langsung ke website Bangun Nusa. Bangun Nusa menerima, menerima sebagian, menolak, atau mengajukan penawaran harga bila harga berbeda.', fields: [['payment_mode', 'Cara bayar', 'select', { options: [['per_order', 'Bayar per order'], ['rekap_bulanan', 'Rekap bulanan']] }], ['note', 'Catatan untuk Bangun Nusa', 'textarea']], submit: 'Kirim ke Bangun Nusa', onSubmit: async (v) => { await api(`/material/${id}/action`, { method: 'POST', body: { action: 'forward', ...v } }); toast('Terkirim ke Bangun Nusa'); route(); } });
}
function mrNego(id) {
  const r = MR_ROWS.find((x) => x.id === id); const bn = mrJ(r.bn, {}); const its = (bn.items || []).filter((i) => Number(i.qty_disanggupi) > 0);
  openModal('Tanggapi penawaran harga Bangun Nusa', `${bn.keterangan ? `<div class="note">${esc(bn.keterangan)}</div>` : ''}<form id="ngf"><div class="tablewrap"><table style="min-width:560px"><thead><tr><th>Barang</th><th class="right">Disanggupi</th><th class="right">Harga diminta</th><th class="right">Harga BN</th><th>Tawaran balik</th></tr></thead><tbody>${its.map((i) => `<tr><td>${esc(i.nama)}</td><td class="right">${i.qty_disanggupi} ${esc(i.satuan || '')}</td><td class="right">${i.harga_diminta ? rup(i.harga_diminta) : '-'}</td><td class="right">${rup(i.harga_tawar || i.harga_satuan)}</td><td><input class="ng" data-item="${i.item_id}" type="number" step="any" min="0" value="${Math.round(i.harga_tawar || i.harga_satuan)}" style="width:120px"></td></tr>`).join('')}</tbody></table></div>
  <div class="formgrid"><div class="field wide"><label>Keputusan</label><select name="jawab"><option value="setuju">Setujui harga Bangun Nusa</option><option value="tawar">Tawar balik (pakai kolom Tawaran balik)</option><option value="batal">Batalkan order (harga tidak sepakat)</option></select></div><div class="field wide"><label>Catatan untuk Bangun Nusa</label><textarea name="note" placeholder="Wajib untuk tawar balik / batal"></textarea></div></div>
  <div class="err" id="ngErr"></div><div class="actions" style="justify-content:flex-end"><button type="button" class="btn alt" onclick="closeModal()">Batal</button><button class="btn" type="submit">Kirim jawaban</button></div></form>`);
  $('#ngf').onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await api(`/material/${id}/action`, { method: 'POST', body: { action: 'nego', jawab: f.jawab.value, note: f.note.value, items: [...document.querySelectorAll('.ng')].map((x) => ({ item_id: Number(x.dataset.item), harga: Number(x.value) })) } }); closeModal(); toast('Jawaban terkirim ke Bangun Nusa'); route(); } catch (err) { $('#ngErr').textContent = err.message; } };
}
function mrReceive(id) {
  const r = MR_ROWS.find((x) => x.id === id); const bn = mrJ(r.bn, {}); const sjs = (bn.pengiriman || []).filter((k) => ['sampai', 'dikirim'].includes(k.status));
  if (!sjs.length) return toast('Tidak ada surat jalan yang menunggu konfirmasi', true);
  const nm = new Map((bn.items || []).map((i) => [Number(i.item_id), i]));
  const rows = (k) => (k.items || []).map((i) => { const it = nm.get(Number(i.item_id)) || {}; return `<tr><td>${esc(it.nama || '')}</td><td class="right">${i.qty} ${esc(it.satuan || '')}</td><td><input class="rq" type="number" step="any" min="0" max="${i.qty}" data-item="${i.item_id}" value="${i.qty}" style="width:100px"></td></tr>`; }).join('');
  openModal('Konfirmasi material diterima', `<form id="rcf"><div class="formgrid"><div class="field wide"><label>Surat jalan</label><select name="sj">${sjs.map((k) => `<option value="${esc(k.surat_jalan)}">${esc(k.surat_jalan)} — ${esc(MR_SJ[k.status] || k.status)}</option>`).join('')}</select></div></div>
  <div class="tablewrap"><table style="min-width:420px"><thead><tr><th>Barang</th><th class="right">Dikirim</th><th>Diterima baik</th></tr></thead><tbody id="rcRows"></tbody></table></div>
  <div class="formgrid"><div class="field wide"><label>Foto barang diterima *</label><input type="file" name="files" accept="image/*" capture="environment" multiple required></div><div class="field wide"><label>Catatan (kurang/rusak)</label><textarea name="note"></textarea></div></div>
  <div class="err" id="rcErr"></div><div class="actions" style="justify-content:flex-end"><button type="button" class="btn alt" onclick="closeModal()">Batal</button><button class="btn ok" type="submit">Diterima</button></div></form>`);
  const f = $('#rcf'); const draw = () => { $('#rcRows').innerHTML = rows(sjs.find((k) => k.surat_jalan === f.sj.value) || sjs[0]); }; f.sj.onchange = draw; draw();
  f.onsubmit = async (e) => { e.preventDefault(); if (!f.files.files.length) { $('#rcErr').textContent = 'Foto wajib diunggah'; return; } const fd = new FormData(); fd.append('surat_jalan', f.sj.value); fd.append('note', f.note.value); fd.append('items', JSON.stringify([...document.querySelectorAll('.rq')].map((x) => ({ item_id: Number(x.dataset.item), qty_diterima: Number(x.value) })))); for (const x of f.files.files) fd.append('files', x);
    try { await api(`/material/${id}/receive`, { method: 'POST', form: fd }); closeModal(); toast('Penerimaan tercatat dan dikirim ke Bangun Nusa'); route(); } catch (err) { $('#rcErr').textContent = err.message; } };
}

// ---------- Permintaan Gambar ke Ruaka Studio ----------
const GBP = { create: ['super_admin', 'head_bu', 'produksi', 'komersial'], review: ['super_admin', 'head_bu', 'produksi'] };
const gbCan = (k) => !!ME && GBP[k].includes(ME.role);
const GB_JENIS = ['Gambar kerja / DED', 'Gambar konsep', 'Gambar perizinan (PBG)', 'Gambar detail tambahan', 'Revisi gambar', 'As-built', 'Lainnya'];
let GB_ROWS = [];
const gbJ = (s, d) => { try { return JSON.parse(s || ''); } catch { return d; } };
async function mrHapus(id) { const r = MR_ROWS.find((x) => x.id === id); if (!r) return; if (!confirm(`Hapus request ${r.number}?${r.forwarded_at ? ' Order yang sama di Bangun Nusa juga ikut dihapus.' : ''}`)) return; await act(() => api('/material/' + id, { method: 'DELETE' }), 'Request dihapus').catch(() => {}); route(); }
async function gbHapus(id) { const r = GB_ROWS.find((x) => x.id === id); if (!r) return; if (!confirm(`Hapus permintaan ${r.number}?${r.sent_at ? ' Permintaan yang sama di Ruaka Studio juga ikut dihapus.' : ''}`)) return; await act(() => api('/gambar/' + id, { method: 'DELETE' }), 'Permintaan dihapus').catch(() => {}); route(); }
window.mrHapus = mrHapus; window.gbHapus = gbHapus;
ROUTES.gambar = async (v) => {
  GB_ROWS = await api('/gambar');
  const c = (s) => GB_ROWS.filter((r) => r.status === s).length;
  v.innerHTML = `<div class="topline"><div><h1>Permintaan Gambar</h1><p class="sub">Minta gambar kerja / detail ke Ruaka Studio → Ruaka Studio mengerjakan (progres desain terlihat di sini) → Ruaka Studio mengirim paket gambar → periksa lalu tekan Diterima atau Minta revisi.</p></div><div class="actions">${gbCan('create') ? '<button class="btn" onclick="gbForm()">+ Permintaan gambar</button>' : ''}</div></div>
  <div class="grid">${metric('Dikerjakan Ruaka Studio', c('Terkirim ke DAARP') + c('Dikerjakan DAARP') + c('Revisi diminta'))}${metric('Gambar perlu diperiksa', c('Gambar dikirim'))}${metric('Selesai', c('Selesai'))}</div>
  <div class="tablewrap"><table><thead><tr><th>Permintaan</th><th>Untuk</th><th>Dibutuhkan</th><th>Progres desain</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${GB_ROWS.length ? GB_ROWS.map((r) => { const d = gbJ(r.daarp, {}), pr = d.proyek; const b = [`<button class="btn alt sm" onclick="gbDetail(${r.id})">Detail</button>`];
    if (gbCan('create') && r.status === 'Draft') b.push(`<button class="btn alt sm" onclick="gbForm(${r.id})">Edit</button><button class="btn sm" onclick="gbAct(${r.id},'submit')">Kirim ke Ruaka Studio</button>`);
    if (gbCan('create')) { if (r.status !== 'Draft') b.push(`<button class="btn alt sm" onclick="gbForm(${r.id})">Edit</button>`); b.push(`<button class="btn danger sm" onclick="gbHapus(${r.id})">Hapus</button>`); }
    if (gbCan('review') && r.status === 'Gambar dikirim') b.push(`<button class="btn ok sm" onclick="gbDetail(${r.id})">Periksa gambar</button>`);
    return `<tr><td><b>${esc(r.title)}</b><div class="mini muted">${esc(r.number)}${d.nomor ? ' · Ruaka Studio ' + esc(d.nomor) : ''} · ${esc(r.jenis || '')}</div></td><td class="small">${r.job_number ? esc(r.job_number) + ' · ' + esc(r.job_project || '') : 'TAJAMA'}</td><td>${tgl(r.needed_date)}</td>
      <td class="small">${pr ? `${Math.round(pr.progres || 0)}% · ${esc(pr.tahap || '')}${pr.target ? `<div class="mini muted">target ${tgl(pr.target)}</div>` : ''}` : '—'}</td><td>${tag(r.status)}</td><td><div class="actions">${b.join('')}</div></td></tr>`; }).join('') : '<tr><td colspan="6" class="empty">Belum ada permintaan gambar.</td></tr>'}</tbody></table></div>`;
};
async function gbForm(id) {
  const r = id ? GB_ROWS.find((x) => x.id === id) : null;
  const jobs = await api('/jobs').catch(() => []);
  formModal({ title: r ? 'Edit permintaan gambar' : 'Permintaan gambar ke Ruaka Studio', note: 'Permintaan terkirim langsung ke website Ruaka Studio bila dicentang.', values: r ? { ...r, submit: true } : { submit: true, jenis: GB_JENIS[0] },
    fields: [['job_id', 'Untuk pekerjaan', 'select', { options: [['', '— Umum / workshop TAJAMA —'], ...jobs.filter((j) => !['Selesai', 'Batal'].includes(j.status)).map((j) => [j.id, `${j.number} · ${j.project || ''}`])] }], ['title', 'Judul', 'text', { required: true }], ['jenis', 'Jenis gambar', 'select', { options: GB_JENIS.map((j) => [j, j]) }], ['needed_date', 'Dibutuhkan tanggal', 'date'], ['uraian', 'Uraian kebutuhan', 'textarea'], ['ref_link', 'Tautan referensi (opsional)', 'text'], ['submit', 'Langsung kirim ke Ruaka Studio', 'checkbox']],
    onSubmit: async (v) => { const res = await api(r ? '/gambar/' + r.id : '/gambar', { method: r ? 'PUT' : 'POST', body: { ...v, job_id: v.job_id || null } }); toast(res?.warning || (v.submit ? 'Permintaan terkirim ke Ruaka Studio' : 'Draft tersimpan')); route(); } });
}
function gbDetail(id) {
  const r = GB_ROWS.find((x) => x.id === id); if (!r) return; const d = gbJ(r.daarp, {}), pr = d.proyek, h = gbJ(r.history, []);
  const sts = (d.serahTerima || []).slice().reverse();
  openModal('Permintaan gambar ' + r.number, `<div class="note">${esc(r.title)} · ${tag(r.status)}${d.nomor ? ` · Ruaka Studio <b>${esc(d.nomor)}</b>` : ''}<br>${esc(r.jenis || '')} · dibutuhkan ${tgl(r.needed_date)}</div>
  ${r.uraian ? `<p class="small">${esc(r.uraian).replace(/\n/g, '<br>')}</p>` : ''}${r.ref_link ? `<p class="small"><a href="${esc(r.ref_link)}" target="_blank" rel="noopener">Referensi ↗</a></p>` : ''}
  ${pr ? `<p class="small"><b>Proyek desain Ruaka Studio:</b> ${esc(pr.kode || '')} — ${esc(pr.nama || '')} · progres <b>${Math.round(pr.progres || 0)}%</b> (${esc(pr.tahap || '')})${pr.target ? ' · target ' + tgl(pr.target) : ''}</p>` : ''}
  ${d.keterangan ? `<p class="small"><b>Keterangan Ruaka Studio:</b> ${esc(d.keterangan)}</p>` : ''}
  ${sts.map((s) => `<div class="card" style="margin:10px 0"><b>${esc(s.nomor)}</b> · ${tag(s.status)} <span class="mini muted">dikirim ${wkt(s.dikirim)}</span>${s.catatan ? `<div class="small">${esc(s.catatan)}</div>` : ''}
    <div class="tablewrap"><table><thead><tr><th>No.</th><th>Judul</th><th>Disiplin</th><th>Rev.</th><th></th></tr></thead><tbody>${(s.gambar || []).map((g) => `<tr><td>${esc(g.nomor)}</td><td>${esc(g.judul)}</td><td>${esc(g.disiplin)}</td><td>${esc(g.revisi)}</td><td>${g.url ? `<a class="btn alt sm" href="${esc(g.url)}" target="_blank" rel="noopener">Unduh</a>` : ''}</td></tr>`).join('')}</tbody></table></div>
    ${s.status === 'Dikirim' && gbCan('review') ? `<div class="actions"><button class="btn ok sm" onclick="gbRespond(${id},'accept','${esc(s.nomor)}')">Diterima</button><button class="btn alt sm" onclick="gbRespond(${id},'revise','${esc(s.nomor)}')">Minta revisi</button></div>` : ''}
    ${s.tanggapan || s.ditanggapiOleh ? `<div class="mini muted">Tanggapan ${esc(s.ditanggapiOleh || '')}: ${esc(s.tanggapan || '-')}</div>` : ''}</div>`).join('')}
  <h3>Riwayat</h3><ul class="timeline">${h.slice().reverse().map((x) => `<li>${esc(x.action)}${x.note ? ' — ' + esc(x.note) : ''}<small>${esc(x.by || '')} · ${wkt(x.at)}</small></li>`).join('')}</ul>
  <div class="actions" style="justify-content:flex-end">${r.sent_at ? `<button class="btn alt" onclick="gbAct(${id},'refresh',true)">Perbarui dari Ruaka Studio</button>` : ''}${gbCan('create') && !['Selesai', 'Ditolak DAARP', 'Dibatalkan'].includes(r.status) ? `<button class="btn danger" onclick="gbAct(${id},'cancel')">Batalkan</button>` : ''}</div>`);
}
async function gbRespond(id, action, nomor) {
  let note = '';
  if (action === 'revise') { note = await confirmNote('Minta revisi gambar', 'Bagian yang perlu direvisi', { submit: 'Kirim ke Ruaka Studio' }); if (note === null) return; }
  await act(() => api(`/gambar/${id}/action`, { method: 'POST', body: { action, serah_terima: nomor, note } }), action === 'accept' ? 'Gambar diterima' : 'Permintaan revisi terkirim ke Ruaka Studio'); closeModal(); route();
}
async function gbAct(id, action, silent) {
  let note = '';
  const r = GB_ROWS.find((x) => x.id === id);
  if (action === 'cancel') { note = await confirmNote('Batalkan permintaan gambar', 'Alasan', { required: !!r?.sent_at, danger: true, submit: 'Batalkan' }); if (note === null) return; }
  await act(() => api(`/gambar/${id}/action`, { method: 'POST', body: { action, note } }), { submit: 'Terkirim ke Ruaka Studio', refresh: 'Status diperbarui', cancel: 'Dibatalkan' }[action] || 'Tersimpan'); if (silent) closeModal(); route();
}
