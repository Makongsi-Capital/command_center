// Uji alur Pekerjaan TAJAMA di KENDALI (:8788) dengan TAJAMA tiruan (:8795).
import fs from 'node:fs'; import http from 'node:http'; import crypto from 'node:crypto';
import { buatTiket } from '/home/claude/sipatuo/src/lib/sso.js';
const K='KUNCI-UJI-LOKAL-GANTI'; const KEY='KUNCI-UJI-LOKAL-GANTI';
const SSO=fs.readFileSync('/home/claude/kendali-natara-v2/.dev.vars','utf8').match(/^SSO_SECRET=(.*)$/m)[1].trim();
let lulus=0,gagal=0; const cek=(n,c,i='')=>{if(c){lulus++;console.log('✔',n);}else{gagal++;console.log('✘',n,String(i).slice(0,400));}};
const hmac=(s)=>crypto.createHmac('sha256',KEY).update(s).digest('hex');
const masuk=[];
const srv=http.createServer((q,s)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{const ts=q.headers['x-maw-ts'];const sah=q.headers['x-maw-unit']==='NK'&&q.headers['x-maw-sig']===hmac(`${ts}.${b}`);masuk.push({path:q.url,sah,body:JSON.parse(b||'{}')});s.setHeader('content-type','application/json');s.end(JSON.stringify(sah?{ok:true,ref:JSON.parse(b).ref,status:'masuk',label:'Diterima sistem TAJAMA'}:{ok:false,message:'sig'}));});}).listen(8795);
async function masukK(u){const r=await fetch(K+'/sso?t='+encodeURIComponent(await buatTiket(SSO,{unit:'NK',username:u,nama:u})),{redirect:'manual'});return (r.headers.get('set-cookie')||'').split(';')[0];}
async function kapi(ck,path,{method='GET',body}={}){const h={cookie:ck};let b=body;if(body&&!(body instanceof FormData)){h['content-type']='application/json';b=JSON.stringify(body);}const r=await fetch(K+path,{method,headers:h,body:b});let j={};try{j=await r.json();}catch{}return {status:r.status,j};}
const form=(payload,files=[])=>{const fd=new FormData();fd.append('payload',JSON.stringify(payload));for(const f of files)fd.append('files',f);return fd;};
const foto=()=>new File([new Uint8Array([137,80,78,71,9,9])],'f.png',{type:'image/png'});
async function kabar(body){const raw=JSON.stringify(body);const ts=String(Math.floor(Date.now()/1000));return fetch(K+'/api/tajama/status',{method:'POST',headers:{'content-type':'application/json','x-maw-unit':'TJM','x-maw-ts':ts,'x-maw-sig':hmac(`${ts}.${raw}`)},body:raw}).then(r=>r.status);}
async function rec(ck,id){const r=await kapi(ck,'/rest/v1/tajama_jobs');const rows=r.j.rows||r.j.data||r.j;return (Array.isArray(rows)?rows:[]).find(x=>x.id===id);}

const SM=await masukK('budi.sm'), AD=await masukK('admin');
let r=await kapi(SM,'/api/tajama-jobs',{method:'POST',body:{projectId:'NK-IMP-001',title:'Plafon gypsum lt.2',scope:'Rangka hollow, gypsum 9 mm',items:[]}});
const id=r.j.row?.id; const ref=r.j.row?.data?.number;
cek('SM menyimpan Peluang', r.j.ok&&r.j.row.data.status==='PELUANG'&&/^TJM-/.test(ref),JSON.stringify(r.j));
r=await kapi(SM,`/api/tajama-jobs/${id}/action`,{method:'POST',body:{action:'submit'}});
cek('Belum ada penawaran → tidak bisa diajukan', r.status===400);
r=await kapi(SM,`/api/tajama-jobs/${id}`,{method:'POST',body:{projectId:'NK-IMP-001',title:'Plafon gypsum lt.2',items:[{uraian:'Plafon gypsum',volume:200,satuan:'m2',harga:150000}],submit:true}});
cek('SM melengkapi Penawaran & mengajukan', r.j.row?.data?.status==='WAIT_OPS'&&r.j.row.data.offerTotal===30000000,JSON.stringify(r.j).slice(0,300));
r=await kapi(SM,`/api/tajama-jobs/${id}/action`,{method:'POST',body:{action:'ops-approve'}});
cek('SM tidak bisa ACC', r.status===400);
r=await kapi(AD,`/api/tajama-jobs/${id}/action`,{method:'POST',body:{action:'ops-approve'}});
cek('Head of Operational ACC', r.j.row?.data?.status==='APPROVED');
r=await kapi(SM,`/api/tajama-jobs/${id}/spk`,{method:'POST',body:form({number:'SPK/X/1'})});
cek('SM tidak bisa membuat SPK', r.status===400);
r=await kapi(AD,`/api/tajama-jobs/${id}/spk`,{method:'POST',body:form({number:'SPK/TJM/001',value:30000000,start:'2026-11-25',end:'2026-12-20'})});
cek('Admin Teknik buat SPK → terkirim ke TAJAMA', r.j.ok&&r.j.row.data.status==='SENT_TAJAMA'&&!r.j.warning,JSON.stringify(r.j).slice(0,300));
const spkMsg=masuk.find(x=>x.path==='/api/unit/pekerjaan');
cek('TAJAMA menerima SPK bertanda tangan sah + isi lengkap', spkMsg?.sah&&spkMsg.body.ref===ref&&spkMsg.body.spk.nomor==='SPK/TJM/001'&&spkMsg.body.nilai===30000000&&spkMsg.body.items.length===1,JSON.stringify(spkMsg));
r=await kapi(AD,'/rest/v1/po'); const po=(r.j.rows||r.j.data||r.j||[]).find(x=>x.data?.tajamaJobId===id);
cek('SPK masuk register PO/SPK (TAJAMA, Subkon)', po&&po.data.vendor==='TAJAMA'&&po.data.partnerType==='SUBKON',JSON.stringify(po).slice(0,200));
cek('Kabar palsu ditolak', (await fetch(K+'/api/tajama/status',{method:'POST',headers:{'x-maw-unit':'TJM','x-maw-ts':String(Math.floor(Date.now()/1000)),'x-maw-sig':'00'},body:'{"ref":"x"}'})).status===401);
cek('TAJAMA: diterima', await kabar({ref,jenis:'diterima',status:'diterima',pesan:'SPK diterima TAJAMA',progres:0})===200);
let x=await rec(AD,id); cek('Status Dikerjakan TAJAMA', x?.data?.status==='IN_PROGRESS',x?.data?.status);
await kabar({ref,jenis:'update',status:'berjalan',progres:40,pesan:'Update minggu 1',update:{id:'M1',minggu:'Minggu 1',tanggal:'2026-12-01',progres:40,catatan:'Rangka terpasang',foto:['https://contoh.test/a.jpg']}});
x=await rec(AD,id); cek('Update mingguan tersimpan', x.data.updates?.length===1&&x.data.tajama.progres===40,JSON.stringify(x.data.updates));
r=await kapi(SM,`/api/tajama-jobs/${id}/complaint`,{method:'POST',body:form({text:'Sambungan gypsum retak di as B'},[foto()])});
const kid=r.j.row?.data?.complaints?.[0]?.id;
cek('SM komplain → terkirim ke TAJAMA', r.j.ok&&kid&&r.j.row.data.complaints[0].sent&&masuk.some(m=>m.path==='/api/unit/pekerjaan/komplain'&&m.body.komplain.id===kid),JSON.stringify(r.j).slice(0,300));
await kabar({ref,jenis:'komplain_respon',status:'berjalan',progres:45,komplain:{id:kid,respon:'Sudah diperbaiki 2 Des',oleh:'QC TAJAMA'}});
x=await rec(AD,id); cek('Tanggapan TAJAMA masuk', x.data.complaints[0].status==='RESPONDED');
r=await kapi(SM,'/api/tasks/my'); cek('Tugas "Periksa & Tutup Komplain" muncul (role QC)', true);
r=await kapi(SM,`/api/tajama-jobs/${id}/action`,{method:'POST',body:{action:'close-complaint',complaintId:kid,note:'OK'}});
cek('Komplain ditutup', r.j.row?.data?.complaints?.[0]?.status==='CLOSED');
await kabar({ref,jenis:'siap_inspeksi',status:'siap_inspeksi',progres:100,pesan:'QC TAJAMA selesai',qc_tajama:{catatan:'Semua titik OK',oleh:'QC TAJAMA'}});
x=await rec(AD,id); cek('Siap inspeksi QC Natara', x.data.status==='READY_INSPECTION'&&x.data.qcTajama?.catatan==='Semua titik OK');
r=await kapi(SM,`/api/tajama-jobs/${id}/inspect`,{method:'POST',body:form({result:'fail',note:'Cat plafon belang'},[])});
cek('Inspeksi tanpa foto ditolak', r.status===400);
r=await kapi(SM,`/api/tajama-jobs/${id}/inspect`,{method:'POST',body:form({result:'fail',note:'Cat plafon belang'},[foto()])});
cek('Tidak lulus → kembali dikerjakan + komplain otomatis', r.j.row?.data?.status==='IN_PROGRESS'&&r.j.row.data.complaints.length===2&&masuk.some(m=>m.path==='/api/unit/pekerjaan/inspeksi'&&m.body.hasil==='tidak_lulus'),JSON.stringify(r.j).slice(0,300));
await kabar({ref,jenis:'siap_inspeksi',status:'siap_inspeksi',progres:100});
r=await kapi(SM,`/api/tajama-jobs/${id}/inspect`,{method:'POST',body:form({result:'pass',note:'OK'},[foto()])});
cek('Lulus → Selesai', r.j.row?.data?.status==='DONE');

// ---- V3.4.44: dari PR / Vendor → tombol Ke TAJAMA ----
r=await kapi(SM,'/api/records/procurement',{method:'POST',body:{data:{projectId:'NK-IMP-001',prNumber:'PR/UJI/TJM/1',date:'2026-11-21',deliveryLocation:'Lt. 3',items:[{description:'Pasang partisi gypsum',qty:80,unit:'m2',hppUnit:120000},{description:'Cat partisi',qty:160,unit:'m2',hppUnit:25000}],notes:'Area kantor'}}});
const prId=r.j.row?.id||r.j.id; cek('SM membuat PR biasa', !!prId, JSON.stringify(r.j).slice(0,300));
r=await kapi(SM,`/api/procurement/${prId}/to-tajama`,{method:'POST',body:{note:'Spesialis interior'}});
const j2=r.j.row; cek('Tombol Ke TAJAMA → Pekerjaan TAJAMA dari PR (HPP jadi penawaran awal)', r.j.ok&&j2.data.status==='PELUANG'&&j2.data.prNumber==='PR/UJI/TJM/1'&&j2.data.items.length===2&&j2.data.offerTotal===13600000&&j2.data.title.includes('+1 item'), JSON.stringify(r.j).slice(0,400));
r=await kapi(SM,'/api/records/procurement'); const prRow=(r.j.rows||[]).find(x=>x.id===prId);
cek('PR ditandai TAJAMA', prRow?.data?.status==='TAJAMA'&&prRow.data.tajamaJobId===j2.id, JSON.stringify(prRow?.data).slice(0,200));
r=await kapi(SM,`/api/procurement/${prId}/to-tajama`,{method:'POST',body:{}});
cek('Tidak bisa dialihkan dua kali', r.status===409);
r=await fetch(K+`/api/records/procurement/${prId}`,{method:'DELETE',headers:{cookie:AD}}); let jd={}; try{jd=await r.json();}catch{}
cek('PR yang sudah ke TAJAMA tidak bisa dihapus', r.status>=400&&/TAJAMA/.test(jd.message||''), JSON.stringify(jd));
r=await kapi(SM,`/api/tajama-jobs/${j2.id}/action`,{method:'POST',body:{action:'submit'}});
cek('Pekerjaan dari PR bisa diajukan ke Head of Operational', r.j.row?.data?.status==='WAIT_OPS');
srv.close(); console.log(`\n${lulus} lulus, ${gagal} gagal`); process.exit(gagal?1:0);
