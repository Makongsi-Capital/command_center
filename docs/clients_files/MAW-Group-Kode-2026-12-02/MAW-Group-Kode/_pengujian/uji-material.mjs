// Uji alur Request Material KENDALI (:8788) ↔ Bangun Nusa (:8790), lewat service binding lokal.
import fs from 'node:fs';
import { buatTiket } from '/home/claude/sipatuo/src/lib/sso.js';
const K='KUNCI-UJI-LOKAL-GANTI', B='KUNCI-UJI-LOKAL-GANTI';
const SSO=fs.readFileSync('/home/claude/kendali-natara-v2/.dev.vars','utf8').match(/^SSO_SECRET=(.*)$/m)[1].trim();
let lulus=0,gagal=0; const cek=(n,c,i='')=>{if(c){lulus++;console.log('✔',n);}else{gagal++;console.log('✘',n,String(i).slice(0,400));}};
const tunggu=ms=>new Promise(r=>setTimeout(r,ms));
async function masuk(username){const r=await fetch(K+'/sso?t='+encodeURIComponent(await buatTiket(SSO,{unit:'NK',username,nama:username})),{redirect:'manual'});return (r.headers.get('set-cookie')||'').split(';')[0];}
async function kapi(ck,path,{method='GET',body}={}){const h={cookie:ck};let b=body;if(body&&!(body instanceof FormData)){h['content-type']='application/json';b=JSON.stringify(body);}const r=await fetch(K+path,{method,headers:h,body:b});let j={};try{j=await r.json();}catch{}return {status:r.status,j};}
async function breq(path,{method='GET',form,cookie}={}){const headers={};if(cookie)headers.Cookie=cookie;let body;if(form){body=form instanceof URLSearchParams?form:new URLSearchParams(form);headers['Content-Type']='application/x-www-form-urlencoded';}const r=await fetch(B+path,{method,headers,body,redirect:'manual'});const sc=r.headers.get('set-cookie');return {status:r.status,loc:decodeURIComponent(r.headers.get('location')||''),text:await r.text(),cookie:sc?sc.split(';')[0]:null};}
async function rec(ck,id){const r=await kapi(ck,'/rest/v1/material_requests');const rows=r.j.rows||r.j.data||r.j;return (Array.isArray(rows)?rows:[]).find(x=>x.id===id);}

// Bangun Nusa: setup + katalog
const KT=(await breq('/login',{method:'POST',form:{username:'kepala',password:'kepala12345'}})).cookie||(await breq('/setup',{method:'POST',form:{nama:'Kepala Toko',username:'kepala',password:'kepala12345',kode:'KUNCI-UJI-LOKAL-GANTI'}})).cookie;
await breq('/bn/impor',{method:'POST',cookie:KT,form:{data:'kode\tnama\tkategori\tsatuan\tharga\tstok_awal\nSMN-50\tSemen Tonasa 50 kg\tSemen\tsak\t65000\t200\nBSI-10\tBesi beton 10 mm\tBesi\tbatang\t95000\t50',aksi:'simpan'}});

const SM=await masuk('budi.sm'), AD=await masuk('admin');
cek('Login SSO Site Manager & Admin',SM.startsWith('kendali_session=')&&AD.startsWith('kendali_session='));
let r=await kapi(SM,'/api/bangun-nusa/katalog');
cek('Katalog Bangun Nusa terbaca dari KENDALI',r.j.ok&&r.j.materials?.length===2,JSON.stringify(r.j));
r=await kapi(SM,'/api/material-requests',{method:'POST',body:{projectId:'NK-IMP-003',items:[{kode:'SMN-50',nama:'Semen Tonasa 50 kg',qty:5}],submit:true}});
cek('SM tidak bisa request untuk proyek yang bukan miliknya',r.status===403,JSON.stringify(r.j));
r=await kapi(SM,'/api/material-requests',{method:'POST',body:{projectId:'NK-IMP-001',items:[{kode:'SMN-50',nama:'Semen Tonasa 50 kg',spesifikasi:'Tonasa PCC',satuan:'sak',qty:120,harga:60000},{kode:'BSI-10',nama:'Besi beton 10 mm',satuan:'batang',qty:10,harga:95000}],neededDate:'2026-11-25',contact:'0812',submit:true}});
const id=r.j.row?.id; const ref=r.j.row?.data?.number;
cek('SM membuat & mengajukan request',r.j.ok&&r.j.row.data.status==='SUBMITTED'&&/^MR-/.test(ref),JSON.stringify(r.j).slice(0,300));
r=await kapi(SM,`/api/material-requests/${id}/action`,{method:'POST',body:{action:'ops-approve'}});
cek('SM tidak bisa ACC sendiri',r.status===400);
r=await kapi(SM,`/api/material-requests/${id}/action`,{method:'POST',body:{action:'forward'}});
cek('SM tidak bisa meneruskan ke BN',r.status===400);
r=await kapi(AD,`/api/material-requests/${id}/action`,{method:'POST',body:{action:'ops-approve',note:'ok'}});
cek('Head of Operational ACC',r.j.row?.data?.status==='OPS_APPROVED',JSON.stringify(r.j).slice(0,300));
r=await kapi(AD,'/api/tasks/my?scope=team');
cek('Tugas "Teruskan ke Bangun Nusa" muncul untuk Admin Logistik',(r.j.rows||[]).some(t=>(t.data||t).stage==='MR_FORWARD'),JSON.stringify(r.j).slice(0,300));
r=await kapi(AD,`/api/material-requests/${id}/action`,{method:'POST',body:{action:'forward',paymentMode:'rekap_bulanan'}});
cek('Admin Logistik meneruskan ke Bangun Nusa',r.j.ok&&r.j.row.data.status==='SENT_BN'&&r.j.row.data.bn.nomor,JSON.stringify(r.j).slice(0,400));
r=await kapi(AD,`/api/material-requests/${id}/action`,{method:'POST',body:{action:'forward'}});
cek('Tidak bisa diteruskan dua kali',r.status===400);

// Bangun Nusa memutuskan sebagian
let x;let p=await breq('/bn/order',{cookie:KT}); const oid=Number((p.text.match(/\/bn\/order\/(\d+)"/)||[])[1]);
p=await breq(`/bn/order/${oid}`,{cookie:KT});
cek('Order tampil di Bangun Nusa dengan cara bayar rekap',!!oid&&p.text.includes('Rekap bulanan')&&p.text.includes(ref),oid);
const itemIds=[...p.text.matchAll(/name="item" value="(\d+)"/g)].map(x=>x[1]);
const smn=(p.text.match(/<option value="(\d+)"[^>]*>Semen Tonasa/)||[])[1], bsi=(p.text.match(/<option value="(\d+)"[^>]*>Besi beton/)||[])[1];
cek('BN melihat harga diminta & spesifikasi',p.text.includes('Rp 60.000')&&p.text.includes('Tonasa PCC'));
const putusBN=(harga,ket)=>{const f=new URLSearchParams(); itemIds.forEach((x,i)=>{f.append('item',x);f.append('material',[smn,bsi][i]);f.append('qty',['100','10'][i]);f.append('harga',harga[i]);f.append('ket','');}); f.append('keterangan',ket); f.append('aksi','terima'); return breq(`/bn/order/${oid}/putus`,{method:'POST',cookie:KT,form:f});};
p=await putusBN(['65000','95000'],'Semen tinggal 100 sak; harga semen 65rb');
cek('Harga beda → BN mengirim penawaran (nego)',p.loc.includes('penawaran harga'),p.loc);
await tunggu(1500); x=await rec(AD,id);
cek('KENDALI: status Penawaran harga + tugas Admin Logistik',x?.data?.status==='BN_NEGO',x?.data?.status);
r=await kapi(AD,`/api/material-requests/${id}/action`,{method:'POST',body:{action:'nego',jawab:'tawar',note:'Bisa 62rb?',items:[{item_id:x.data.bn.items[0].item_id,harga:62000}]}});
cek('Admin Logistik menawar balik → kembali ke BN',r.j.ok&&r.j.row.data.status==='SENT_BN'&&r.j.row.data.bn.items[0].harga_diminta===62000,JSON.stringify(r.j).slice(0,300));
p=await breq(`/bn/order/${oid}`,{cookie:KT});
cek('BN melihat tawaran balik ke-1',p.text.includes('tawaran balik ke-1')&&p.text.includes('Rp 62.000'));
p=await putusBN(['63000','95000'],'Semen tinggal 100 sak; paling rendah 63rb');
await tunggu(1500); x=await rec(AD,id);
r=await kapi(AD,`/api/material-requests/${id}/action`,{method:'POST',body:{action:'nego',jawab:'setuju',items:[]}});
cek('Admin Logistik menyetujui harga 63rb → Diterima sebagian',r.j.ok&&r.j.row.data.status==='BN_PARTIAL'&&r.j.row.data.bn.items[0].harga_satuan===63000,JSON.stringify(r.j).slice(0,300));
let f;
await tunggu(1500);
x=await rec(AD,id);
cek('KENDALI menerima kabar: Diterima sebagian + keterangan',x?.data?.status==='BN_PARTIAL'&&x.data.bn.keterangan.includes('Semen tinggal'),JSON.stringify(x?.data?.bn||x).slice(0,300));
// siapkan, kirim, sampai
f=new URLSearchParams(); itemIds.forEach((x,i)=>{f.append('item',x);f.append('qty',['100','10'][i]);}); f.append('pengantar','');f.append('kendaraan','DD 1');
p=await breq(`/bn/order/${oid}/siapkan`,{method:'POST',cookie:KT,form:f});
p=await breq(`/bn/order/${oid}`,{cookie:KT}); const d1=(p.text.match(/\/kirim\/(\d+)/)||[])[1];
await breq(`/bn/order/${oid}/kirim/${d1}`,{method:'POST',cookie:KT,form:{pengantar:'Pak Udin',kendaraan:'DD 1',perkiraan_tiba:'2026-11-21'}});
await tunggu(1200); x=await rec(AD,id);
cek('Status Dalam pengiriman',x?.data?.status==='SHIPPING',x?.data?.status);
await breq(`/bn/order/${oid}/sampai/${d1}`,{method:'POST',cookie:KT,form:{catatan:''}});
await tunggu(1200); x=await rec(AD,id);
cek('Status Barang sampai',x?.data?.status==='ARRIVED',x?.data?.status);
r=await kapi(SM,'/api/tasks/my');
cek('Tugas "Konfirmasi Diterima" muncul untuk Site Manager',(r.j.rows||[]).some(t=>(t.data||t).stage==='MR_RECEIVE'),JSON.stringify(r.j).slice(0,300));
const sj=x.data.bn.pengiriman[0].surat_jalan;
let fd=new FormData(); fd.append('suratJalan',sj); fd.append('note','Lengkap'); fd.append('items',JSON.stringify(x.data.bn.pengiriman[0].items.map(i=>({item_id:i.item_id,qty_diterima:i.qty}))));
r=await kapi(SM,`/api/material-requests/${id}/receive`,{method:'POST',body:fd});
cek('Diterima tanpa foto ditolak',r.status===400&&/Foto/.test(r.j.message),JSON.stringify(r.j));
fd.append('files',new File([new Uint8Array([137,80,78,71,1,2,3])],'foto.png',{type:'image/png'}));
r=await kapi(SM,`/api/material-requests/${id}/receive`,{method:'POST',body:fd});
cek('Site Manager menekan Diterima → Selesai',r.j.ok&&r.j.row.data.status==='DONE'&&r.j.row.data.receipts?.[0]?.photoDocIds?.length===1,JSON.stringify(r.j).slice(0,400));
p=await breq(`/bn/order/${oid}`,{cookie:KT});
cek('Order di Bangun Nusa selesai',/Selesai/i.test(p.text));
r=await fetch(K+'/api/bangun-nusa/status',{method:'POST',headers:{'content-type':'application/json','x-bn-unit':'BN','x-bn-ts':String(Math.floor(Date.now()/1000)),'x-bn-sig':'00'},body:'{"ref":"x"}'});
cek('Kabar status tanpa tanda tangan sah ditolak',r.status===401);
console.log(`\n${lulus} lulus, ${gagal} gagal`); process.exit(gagal?1:0);
