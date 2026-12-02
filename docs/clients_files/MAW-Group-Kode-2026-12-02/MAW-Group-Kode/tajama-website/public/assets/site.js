(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rup = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const t0 = Date.now();
  $('#yr').textContent = new Date().getFullYear();

  // ---------- profil, kontak & gambar dari sistem ----------
  fetch('/api/public/profile').then((r) => r.json()).then(({ profile: p, images = {} }) => {
    if (p.address) { $('#addr').textContent = p.address; $('#addrIntro').textContent = `Workshop TAJAMA berada di ${p.address}.`; }
    $('#mapsBtn').href = p.maps_url || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.address || 'Patontongan, Mandai, Maros');
    const c = [];
    if (p.whatsapp) { const wa = p.whatsapp.replace(/\D/g, '').replace(/^0/, '62'); c.push(`<a href="https://wa.me/${wa}" target="_blank" rel="noopener"><i>✆</i>WhatsApp ${esc(p.whatsapp)}</a>`); }
    if (p.phone) c.push(`<a href="tel:${esc(p.phone.replace(/[^\d+]/g, ''))}"><i>☎</i>${esc(p.phone)}</a>`);
    if (p.email) c.push(`<a href="mailto:${esc(p.email)}"><i>✉</i>${esc(p.email)}</a>`);
    if (p.hours) c.push(`<div><i>◷</i>${esc(p.hours)}</div>`);
    $('#contactList').innerHTML = c.join('');
    const put = (slot, src, alt) => { const el = $(slot); if (el && src) el.innerHTML = `<img src="${src}" alt="${esc(alt)}" loading="lazy">`; };
    put('#heroSlot', images.hero, 'Workshop, galeri, dan ruang komunal TAJAMA');
    put('#spaceSlot', images.space, 'Konsep Folded Wing TAJAMA');
    put('#herfeeSlot', images.herfee, 'HERFEE Coffee & Botanical Lab');
  }).catch(() => {});

  // ---------- kalkulator cicilan ----------
  const parse = (v) => Number(String(v).replace(/\D/g, '')) || 0;
  function calc() {
    const val = parse($('#cVal').value), dp = Math.min(90, Math.max(0, Number($('#cDp').value) || 0)), ten = Number($('#cTen').value) || 12, mg = Math.max(0, Number($('#cMg').value) || 0);
    const dpv = (val * dp) / 100, pokok = val - dpv, margin = (pokok * mg) / 100, total = pokok + margin;
    $('#cOut').textContent = rup(ten ? total / ten : 0);
    $('#cDet').textContent = `DP ${rup(dpv)} · Pokok dibiayai ${rup(pokok)} · Margin simulasi ${rup(margin)} · Total pembayaran bertahap ${rup(total)}`;
  }
  $('#cVal').addEventListener('input', (e) => { const n = parse(e.target.value); e.target.value = n ? n.toLocaleString('id-ID') : ''; calc(); });
  ['#cDp', '#cTen', '#cMg'].forEach((s) => $(s).addEventListener('input', calc));
  calc();

  // ---------- tab kolaborasi ----------
  const tabs = document.querySelectorAll('.tabs button');
  function showTab(t) {
    tabs.forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    document.querySelectorAll('.cf').forEach((f) => (f.hidden = f.dataset.type !== t));
  }
  tabs.forEach((b) => b.addEventListener('click', () => showTab(b.dataset.t)));
  document.querySelectorAll('[data-tab]').forEach((a) => a.addEventListener('click', () => showTab(a.dataset.tab)));
  if (location.hash === '#kebutuhan-proyek') { showTab('proyek'); location.hash = '#kolaborasi'; }

  const OK = {
    mitra: ['Pendaftaran mitra terkirim', 'Terima kasih. Tim TAJAMA akan menghubungi Anda untuk proses verifikasi kapasitas, mutu, dan kesepakatan kerja sama.'],
    investor: ['Minat Anda kami terima', 'Terima kasih. Tim TAJAMA akan menghubungi Anda untuk penjajakan awal.'],
    produk: ['Ide kolaborasi terkirim', 'Terima kasih. Tim kami akan meninjau ide dan aset Anda lalu menghubungi untuk diskusi.'],
    proyek: ['Kebutuhan proyek terkirim', 'Terima kasih. Tim TAJAMA akan meninjau kebutuhan Anda dan menghubungi dalam 2 × 24 jam kerja.'],
  };
  document.querySelectorAll('.cf').forEach((form) => {
    const hp = document.createElement('input'); hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.setAttribute('aria-hidden', 'true'); hp.style.cssText = 'position:absolute;left:-9999px;opacity:0;height:1px;width:1px'; form.appendChild(hp);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('.msg', form); msg.textContent = '';
      const miss = [...form.querySelectorAll('[required]')].find((i) => !i.value.trim());
      if (miss) { msg.textContent = 'Mohon lengkapi kolom bertanda *'; miss.focus(); return; }
      const ct = form.contact.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ct) && ct.replace(/\D/g, '').length < 9) { msg.textContent = 'Kontak harus nomor WhatsApp/telepon atau email yang valid'; form.contact.focus(); return; }
      const files = form.files ? form.files.files : [];
      if (files.length > 5) { msg.textContent = 'Maksimal 5 lampiran'; return; }
      for (const f of files) if (f.size > 10 * 1024 * 1024) { msg.textContent = `File "${f.name}" melebihi 10 MB`; return; }
      const fd = new FormData(form); fd.append('type', form.dataset.type); fd.append('t0', String(t0));
      const btn = form.querySelector('button[type=submit]'); const label = btn.textContent; btn.disabled = true; btn.textContent = 'Mengirim…';
      try {
        const r = await fetch('/api/public/collab', { method: 'POST', body: fd });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Gagal mengirim');
        form.reset();
        const [tt, tx] = OK[form.dataset.type];
        $('#doneTitle').textContent = tt; $('#doneText').textContent = tx; $('#doneTicket').textContent = d.ticket; $('#doneDlg').showModal();
      } catch (err) { msg.textContent = err.message || 'Koneksi bermasalah, coba lagi.'; }
      finally { btn.disabled = false; btn.textContent = label; }
    });
  });

  // ---------- cek status ----------
  $('#formStatus').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, out = $('#statusResult');
    out.innerHTML = '<div class="card">Memeriksa…</div>';
    try {
      const r = await fetch(`/api/public/status?ticket=${encodeURIComponent(f.ticket.value.trim().toUpperCase())}&contact=${encodeURIComponent(f.contact.value.trim())}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      const cls = ['Diterima', 'Ditindaklanjuti'].includes(d.status) ? 'green' : ['Ditolak', 'Ditutup'].includes(d.status) ? 'red' : '';
      const text = { Baru: 'Sudah kami terima dan menunggu peninjauan.', Ditinjau: 'Sedang ditinjau oleh tim kami.', Diterima: 'Diterima — tim kami akan/sudah menghubungi Anda.', Ditindaklanjuti: 'Sedang ditindaklanjuti — tim kami akan/sudah menghubungi Anda.', Ditolak: 'Belum dapat kami proses saat ini. Terima kasih atas minat Anda.', Ditutup: 'Penjajakan telah selesai. Terima kasih atas minat Anda.' }[d.status] || '';
      out.innerHTML = `<div class="card"><b>${esc(d.ticket)}</b> · ${esc(d.company)}<p style="margin:8px 0 4px"><span class="tag ${cls}">${esc(d.status)}</span></p><p class="muted" style="margin:0;font-size:13px">${esc(text)}</p></div>`;
    } catch (err) { out.innerHTML = `<div class="card" style="color:#ff9b91">${esc(err.message || 'Gagal memeriksa')}</div>`; }
  });
})();
