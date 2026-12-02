// Uji lintas unit: KENDALI (:8788) ↔ TAJAMA (:8797) ↔ Bangun Nusa (:8790)
import fs from 'node:fs';
import { buatTiket } from '/home/claude/sipatuo/src/lib/sso.js';
const K='KUNCI-UJI-LOKAL-GANTI', T='KUNCI-UJI-LOKAL-GANTI', B='KUNCI-UJI-LOKAL-GANTI';
const SSO=fs.readFileSync('/home/claude/kendali-natara-v2/.dev.vars','utf8').match(/^SSO_SECRET=(.*)$/m)[1].trim();
let lulus=0,gagal=0; const cek=(n,c,i='')=>{if(c){lulus++;console.log('✔',n);}else{gagal++;console.log('✘',n,String(i).slice(0,500));}};
const tunggu=ms=>new Promise(r=>setTimeout(r,ms));
// KENDALI
async function km(u){const r=await fetch(K+'/sso?t='+encodeURIComponent(await buatTiket(SSO,{unit:'NK',username:u,nama:u})),{redirect:'manual'});return (r.headers.get('set-cookie')||'').split(';')[0];}
async function k(ck,path,{method='GET',body}={}){const h={cookie:ck};let b=body;if(body&&!(body instanceof FormData)){h['content-type']='application/json';b=JSON.stringify(body);}const r=await fetch(K+path,{method,headers:h,body:b});let j={};try{j=await r.json();}catch{}return {status:r.status,j};}
const kform=(payload,files=[])=>{const fd=new FormData();fd.append('payload',JSON.stringify(payload));for(const f of files)fd.append('files',f);return fd;};
const foto=()=>new File([new Uint8Array([137,80,78,71,9,9,9])],'f.png',{type:'image/png'});
async function krec(ck,id){const r=await k(ck,'/api/records/tajama_jobs');return (r.j.rows||[]).find(x=>x.id===id);}
// TAJAMA
const ts={};
async function t(who,method,path,body){const h={'x-tjm':'1'};if(ts[who])h.cookie=ts[who];let b;if(body instanceof FormData)b=body;else if(body!==undefined){h['content-type']='application/json';b=JSON.stringify(body);}const r=await fetch(T+'/api'+path,{method,headers:h,body:b});const sc=r.headers.get('set-cookie');if(sc&&sc.startsWith('tjm_session='))ts[who]=sc.split(';')[0];let d={};try{d=await r.json();}catch{}return {s:r.status,d};}
// BN
async function breq(path,{method='GET',form,cookie}={}){const headers={};if(cookie)headers.Cookie=cookie;let body;if(form){body=form instanceof URLSearchParams?form:new URLSearchParams(form);headers['Content-Type']='application/x-www-form-urlencoded';}const r=await fetch(B+path,{method,headers,body,redirect:'manual'});const sc=r.headers.get('set-cookie');return {status:r.status,loc:decodeURIComponent(r.headers.get('location')||''),text:await r.text(),cookie:sc?sc.split(';')[0]:null};}

// ---- siapkan TAJAMA ----
await t('admin','POST','/setup',{setup_code:'KUNCI-UJI-LOKAL-GANTI',name:'Admin',username:'admin',password:'rahasia123'});
await t('admin','POST','/login',{username:'admin',password:'rahasia123'});
for(const role of ['head_bu','produksi','admin_tajama']){await t('admin','POST','/users',{name:'U '+role,username:role,role,password:'password123'});await t(role,'POST','/login',{username:role,password:'password123'});}
let r=await t('admin','POST','/users',{name:'P',username:'pic1',role:'pic_natara',password:'password123'}); cek('TAJAMA: role PIC Natara tidak bisa dibuat',r.s===400);

// ---- KENDALI: PR → Ke TAJAMA → ACC → SPK ----
const SM=await km('budi.sm'), AD=await km('admin');
let x=await k(SM,'/api/records/procurement',{method:'POST',body:{data:{projectId:'NK-IMP-001',prNumber:'PR/TIGA/1',date:'2026-11-23',deliveryLocation:'Lt. 2 kantor',items:[{description:'Kitchen set HPL',qty:6,unit:'m1',hppUnit:2500000}],notes:'Area pantry'}}});
const prId=x.j.row?.id||x.j.id;
x=await k(SM,`/api/procurement/${prId}/to-tajama`,{method:'POST',body:{submit:true}}); const jid=x.j.row?.id, ref=x.j.row?.data?.number;
cek('KENDALI: PR → Ke TAJAMA (langsung ajukan)', x.j.row?.data?.status==='WAIT_OPS', JSON.stringify(x.j).slice(0,300));
await k(AD,`/api/tajama-jobs/${jid}/action`,{method:'POST',body:{action:'ops-approve'}});
x=await k(AD,`/api/tajama-jobs/${jid}/spk`,{method:'POST',body:kform({number:'SPK/NK/TJM/007',value:15000000,start:'2026-11-25',end:'2026-12-15'})});
cek('KENDALI: SPK dibuat & terkirim ke TAJAMA', x.j.row?.data?.status==='SENT_TAJAMA'&&!x.j.warning, JSON.stringify(x.j).slice(0,400));
r=await t('head_bu','GET','/jobs'); const tj=r.d.find(j=>j.client_spk_no==='SPK/NK/TJM/007');
cek('TAJAMA: pekerjaan Natara masuk (menunggu konfirmasi)', tj&&tj.natara_status==='baru'&&tj.contract_value===15000000, JSON.stringify(r.d).slice(0,300));
r=await t('head_bu','GET','/inbox'); cek('TAJAMA: inbox Head BU "SPK baru dari Natara"', r.d.items.some(i=>i.type.startsWith('SPK baru dari Natara')));
r=await t('produksi','POST',`/jobs/${tj.id}/action`,{action:'start'}); cek('TAJAMA: belum dikonfirmasi → tidak bisa mulai', r.s===400);
// ulangi kiriman (idempoten)
x=await k(AD,`/api/tajama-jobs/${jid}/action`,{method:'POST',body:{action:'resend'}}).catch(()=>({})); r=await t('head_bu','GET','/jobs'); cek('TAJAMA: kirim ulang tidak menggandakan pekerjaan', r.d.filter(j=>j.client_spk_no==='SPK/NK/TJM/007').length===1);
r=await t('head_bu','POST',`/jobs/${tj.id}/natara`,{action:'accept',partner_cost:9000000,note:'Siap kerjakan'}); cek('TAJAMA: Head BU terima SPK', r.s===200, JSON.stringify(r.d));
await tunggu(800); let kr=await krec(AD,jid); cek('KENDALI: status Dikerjakan TAJAMA', kr?.data?.status==='IN_PROGRESS', kr?.data?.status);
await t('produksi','POST',`/jobs/${tj.id}/action`,{action:'start'});
r=await t('produksi','POST',`/jobs/${tj.id}/action`,{action:'progress',progress:40,note:'Rangka terpasang',kendala:'HPL motif terlambat'});
await tunggu(800); kr=await krec(AD,jid); cek('KENDALI: update mingguan + kendala diterima', kr.data.updates?.length===1&&kr.data.updates[0].progres===40&&kr.data.updates[0].kendala==='HPL motif terlambat', JSON.stringify(kr.data.updates));
// komplain
x=await k(SM,`/api/tajama-jobs/${jid}/complaint`,{method:'POST',body:kform({text:'Sambungan HPL terkelupas'},[foto()])}); const kid=x.j.row?.data?.complaints?.[0]?.id;
r=await t('produksi','GET',`/jobs/${tj.id}`); const cmp=r.d.natara?.complaints?.[0];
cek('TAJAMA: komplain Natara masuk', cmp&&cmp.kid===kid&&cmp.status==='Terbuka', JSON.stringify(r.d.natara));
r=await t('produksi','POST',`/jobs/${tj.id}/natara`,{action:'respond',complaint_id:cmp.id,note:'Sudah dilem ulang 24 Nov'});
await tunggu(800); kr=await krec(AD,jid); cek('KENDALI: tanggapan komplain masuk', kr.data.complaints[0].status==='RESPONDED'&&kr.data.complaints[0].response.includes('dilem'), JSON.stringify(kr.data.complaints));
await k(SM,`/api/tajama-jobs/${jid}/action`,{method:'POST',body:{action:'close-complaint',complaintId:kid,note:'OK'}});
r=await t('produksi','GET',`/jobs/${tj.id}`); cek('TAJAMA: komplain ditutup Natara', r.d.natara.complaints[0].status==='Ditutup');
// QC TAJAMA → inspeksi Natara
await t('produksi','POST',`/jobs/${tj.id}/action`,{action:'to_qc'});
await t('produksi','POST',`/jobs/${tj.id}/action`,{action:'qc_pass',note:'Semua titik OK'});
await tunggu(800); kr=await krec(AD,jid); cek('KENDALI: siap inspeksi + catatan QC TAJAMA', kr.data.status==='READY_INSPECTION'&&kr.data.qcTajama?.catatan==='Semua titik OK', kr.data.status);
r=await t('produksi','POST',`/jobs/${tj.id}/action`,{action:'bast'}); cek('TAJAMA: BAST ditahan sebelum inspeksi Natara lulus', r.s===400&&/inspeksi QC Natara/.test(r.d.error||''), JSON.stringify(r.d));
x=await k(SM,`/api/tajama-jobs/${jid}/inspect`,{method:'POST',body:kform({result:'fail',note:'Pintu laci tidak rata'},[foto()])});
r=await t('produksi','GET',`/jobs/${tj.id}`); cek('TAJAMA: inspeksi tidak lulus → kembali Produksi + komplain', r.d.job.status==='Produksi'&&r.d.natara.natara_result==='tidak_lulus'&&r.d.natara.complaints.length===2, JSON.stringify({s:r.d.job.status,n:r.d.natara}).slice(0,300));
r=await t('produksi','GET','/inbox'); cek('TAJAMA: inbox produksi "Inspeksi QC Natara tidak lulus"', r.d.items.some(i=>i.type.startsWith('Inspeksi QC Natara tidak lulus')));
await t('produksi','POST',`/jobs/${tj.id}/action`,{action:'to_qc'}); await t('produksi','POST',`/jobs/${tj.id}/action`,{action:'qc_pass'});
await tunggu(800);
x=await k(SM,`/api/tajama-jobs/${jid}/inspect`,{method:'POST',body:kform({result:'pass',note:'OK'},[foto()])}); cek('KENDALI: inspeksi lulus → Selesai', x.j.row?.data?.status==='DONE', JSON.stringify(x.j).slice(0,300));
r=await t('produksi','POST',`/jobs/${tj.id}/action`,{action:'bast'}); cek('TAJAMA: BAST setelah inspeksi Natara lulus', r.s===200, JSON.stringify(r.d));

// ---- TAJAMA → Bangun Nusa: request material ----
const KT=(await breq('/setup',{method:'POST',form:{nama:'Kepala Toko',username:'kepala',password:'kepala12345',kode:'KUNCI-UJI-LOKAL-GANTI'}})).cookie;
r=await t('produksi','POST','/material',{project:'Workshop Maros',address:'Patontongan, Maros',items:[{nama:'Plywood 18 mm',spesifikasi:'Meranti',qty:10,satuan:'lembar',harga:250000}],submit:true});
const mid=r.d.id; cek('TAJAMA: produksi ajukan request material', r.s===200, JSON.stringify(r.d));
r=await t('admin_tajama','POST',`/material/${mid}/action`,{action:'forward'}); cek('TAJAMA: Admin tidak bisa teruskan sebelum ACC Head BU', r.s===400);
r=await t('produksi','POST',`/material/${mid}/action`,{action:'approve'}); cek('TAJAMA: produksi tidak bisa ACC', r.s===403);
await t('head_bu','POST',`/material/${mid}/action`,{action:'approve'});
r=await t('admin_tajama','GET','/inbox'); cek('TAJAMA: inbox Admin "Teruskan ke Bangun Nusa"', r.d.items.some(i=>i.type.startsWith('Teruskan request material')));
r=await t('admin_tajama','POST',`/material/${mid}/action`,{action:'forward',payment_mode:'rekap_bulanan'}); cek('TAJAMA: Admin teruskan ke Bangun Nusa', r.s===200, JSON.stringify(r.d));
let p=await breq('/bn/order',{cookie:KT}); const oid=Number((p.text.match(/\/bn\/order\/(\d+)"/)||[])[1]); p=await breq(`/bn/order/${oid}`,{cookie:KT});
cek('BN: order TAJAMA masuk (harga diminta, tanpa katalog)', p.text.includes('Plywood 18 mm')&&p.text.includes('Rp 250.000')&&p.text.includes('TAJAMA'), oid);
const it=(p.text.match(/name="item" value="(\d+)"/)||[])[1];
p=await breq(`/bn/order/${oid}/putus`,{method:'POST',cookie:KT,form:new URLSearchParams({item:it,material:'',qty:'10',harga:'250000',ket:'',keterangan:'',aksi:'terima'})});
await tunggu(1200); r=await t('produksi','GET','/material'); cek('TAJAMA: kabar BN "Diterima Bangun Nusa"', r.d[0].status==='Diterima Bangun Nusa', r.d[0].status);
await breq(`/bn/order/${oid}/siapkan`,{method:'POST',cookie:KT,form:new URLSearchParams({item:it,qty:'10',pengantar:'',kendaraan:''})});
p=await breq(`/bn/order/${oid}`,{cookie:KT}); const d1=(p.text.match(/\/kirim\/(\d+)/)||[])[1];
await breq(`/bn/order/${oid}/kirim/${d1}`,{method:'POST',cookie:KT,form:{pengantar:'Pak Udin',kendaraan:'DD 2',perkiraan_tiba:'2026-11-24'}});
await breq(`/bn/order/${oid}/sampai/${d1}`,{method:'POST',cookie:KT,form:{catatan:''}});
await tunggu(1500); r=await t('produksi','GET','/material'); cek('TAJAMA: barang sampai', r.d[0].status==='Barang sampai', r.d[0].status);
const bn=JSON.parse(r.d[0].bn); const fd=new FormData(); fd.append('surat_jalan',bn.pengiriman[0].surat_jalan); fd.append('note','Lengkap'); fd.append('items',JSON.stringify(bn.pengiriman[0].items.map(i=>({item_id:i.item_id,qty_diterima:i.qty})))); fd.append('files',new File([new Uint8Array([255,216,255,224])],'a.jpg',{type:'image/jpeg'}));
r=await t('produksi','POST',`/material/${mid}/receive`,fd); cek('TAJAMA: Diterima → selesai', r.s===200, JSON.stringify(r.d));
r=await t('produksi','GET','/material'); cek('TAJAMA: status Selesai', r.d[0].status==='Selesai', r.d[0].status);
console.log(`\n${lulus} lulus, ${gagal} gagal`); process.exit(gagal?1:0);
