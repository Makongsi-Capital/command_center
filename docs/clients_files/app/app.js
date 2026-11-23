const CFG=window.MAW_CONFIG||{};
const CLOUD=Boolean(CFG.SUPABASE_URL&&CFG.SUPABASE_ANON_KEY);
const sb=CLOUD?window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY):null;
const APP_KEY='maw_os_v1_state';
const units={
 HOLDING:{name:'MAW Group',desc:'Holding & Executive Governance',id:'Holding dan pengendalian seluruh Business Unit.',logo:'assets/logos/maw.png'},
 AZETTA:{name:'AZETTA',desc:'Property Development',id:'Pengembangan properti dan aset.',logo:'assets/logos/azetta-wordmark.svg'},
 DAARP:{name:'DAARP Architect\'s Studio',desc:'Design & Planning',id:'Perencanaan, desain, DED dan design readiness.',logo:'assets/logos/daarp.png',dark:true},
 NATARA:{name:'Natara Konstruksi',desc:'Construction Execution',id:'Pelaksanaan konstruksi dan project execution.',logo:'assets/logos/natara.png'},
 BANGUN_NUSA:{name:'Bangun Nusa',desc:'Material Supply',id:'Penyedia material dan demand forecasting.',logo:'assets/logos/bangun-nusa.png'},
 TAJAMA:{name:'TAJAMA',desc:'Manufacturing & Specialist',id:'Manufaktur, specialist work dan project-led innovation.',logo:'assets/logos/tajama.jpg',dark:true},
 ATI:{name:'Akademi Tukang Indonesia',desc:'Workforce Development',id:'Pelatihan dan penyediaan tenaga terampil.',logo:'assets/logos/ati.png'},
 HERFEE:{name:'HERFEE',desc:'Coffee & Botanical Lab',id:'Experience brand dan living lab.',logo:'assets/logos/herfee.jpg'}
};
const roles={system_admin:'System Admin',board:'Board',head_bu:'Head BU',manager:'Manager',finance:'Finance',admin:'Admin',operational:'Operational Staff',read_only:'Read Only'};
const nav=[
 ['CORE',[['dashboard','⌂','Executive Command Center','Ringkasan kondisi grup untuk Board/Holding'],['units','▦','Business Units','Performa dan kesehatan setiap unit'],['ecosystem','⌘','Ecosystem Map','Hubungan antarunit dan partner ekosistem']]],
 ['BUSINESS',[['opportunities','◈','Opportunity Engine','Peta peluang pendapatan lintas ekosistem'],['projects','▤','Project 360°','Satu Project ID, seluruh keterkaitan'],['requests','⇄','Requests & Workflow','Permintaan antarunit dan status tindak lanjut']]],
 ['FINANCE',[['finance','◫','Finance & Obligations','Utang, piutang, cash, OPEX dan kewajiban'],['intercompany','↔','Intercompany Transactions','Transaksi B2B nyata antar Business Unit'],['payments','✓','Payment Approval','Persetujuan pembayaran oleh Finance masing-masing BU']]],
 ['PEOPLE & SYSTEM',[['workforce','♙','ATI Workforce','Database tukang, availability dan deployment'],['notifications','●','Notification Center','Notifikasi dashboard dan email'],['access','⚿','Users & Access','Pendaftaran, approval dan hak akses']]]
];
let current='dashboard',workspace='HOLDING',profile={full_name:'Eng',unit_code:'HOLDING',role:'board',status:'approved'};
let state=null,notifOpen=false;

const emptyState=()=>({
 meta:{started_at:new Date().toISOString(),opening_balance_mode:'ZERO',version:'1.0.0'},
 projects:[],opportunities:[],requests:[],obligations:[],intercompany:[],payments:[],workers:[],materials:[],design_signals:[],progress:[],notifications:[],access_requests:[],finance_entries:[],audit:[]
});
function loadLocal(){try{const raw=localStorage.getItem(APP_KEY);state=raw?JSON.parse(raw):null}catch{state=null}}
function saveLocal(){localStorage.setItem(APP_KEY,JSON.stringify(state))}
function startFresh(){state=emptyState();saveLocal();toast('MAW Group OS dimulai dari nol · Opening Balance = 0');render()}
function resetPilot(){if(confirm('Reset seluruh data Local Pilot ke nol?')){localStorage.removeItem(APP_KEY);state=null;render()}}
const esc=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n||0));
const fmtDate=s=>s?new Intl.DateTimeFormat('id-ID',{dateStyle:'medium'}).format(new Date(s)):'—';
const $=q=>document.querySelector(q);
function helper(en,id){return `<div class="helper">${id?esc(id):''}</div>`}
function kpi(title,id,value,meta='',tone=''){return `<div class="card kpi"><b>${esc(title)}</b>${helper('',id)}<div class="val">${esc(value)}</div><div class="meta">${esc(meta)}</div>${tone?`<div style="margin-top:8px"><span class="tag ${tone}">${tone==='red'?'Attention':tone==='amber'?'Watch':'On Track'}</span></div>`:''}</div>`}
function status(s){const x=String(s||'').toUpperCase();let c='';if(/DONE|APPROVED|PAID|FULFILLED|WON|ACTIVE/.test(x))c='good';else if(/PENDING|REVIEW|PROCESS|NEW|MATCHING|FORECAST|DRAFT/.test(x))c='warn';else if(/REJECT|OVERDUE|BLOCKED|LOST|CRITICAL/.test(x))c='bad';return `<span class="status ${c}">${esc(x||'—')}</span>`}
function logo(code,cls='unitLogo'){const u=units[code];return u?`<img class="${cls}${u.dark?' dark':''}" src="${u.logo}" alt="${esc(u.name)}">`:''}
function addAudit(action,object_type,object_id,detail){state.audit.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),user:profile.full_name,unit:profile.unit_code,action,object_type,object_id,detail});saveLocal()}
function addNotification(to_unit,title,body,priority='INFO',object_type='',object_id=''){state.notifications.unshift({id:crypto.randomUUID(),to_unit,title,body,priority,object_type,object_id,created_at:new Date().toISOString(),read:false,email_status:'QUEUED'});saveLocal()}
function toast(t){const el=$('#toast');if(!el)return;el.textContent=t;el.style.display='block';clearTimeout(window.__tt);window.__tt=setTimeout(()=>el.style.display='none',2400)}
function countUnread(){return (state?.notifications||[]).filter(n=>!n.read).length}
function pageHead(title,id,actions=''){return `<div class="pageHead"><div><div class="eyebrow">MAW GROUP OS · ${CLOUD?'CONNECTED MODE':'LOCAL PILOT'}</div><h1>${esc(title)}</h1><div class="desc">${esc(id)}</div></div><div class="actions">${actions}</div></div>`}
function empty(title,id,action=''){return `<div class="empty"><b>${esc(title)}</b><div>${esc(id)}</div>${action?`<div style="margin-top:12px">${action}</div>`:''}</div>`}

function startScreen(){return `<div class="setupStart"><div class="startCard">${logo('HOLDING','authBrand')}<div class="eyebrow">FINAL v1.0 · START FRESH</div><h1>Start MAW Group OS</h1><p>Versi ini menggunakan <b>Opening Balance = 0</b>. Tidak ada saldo historis yang dipaksakan masuk. Semua transaksi, utang, piutang, project, opportunity, dan kewajiban dicatat mulai dari tanggal sistem digunakan.</p><div class="startChoice"><div class="choice" onclick="startFresh()"><b>Start Fresh — Local Pilot</b><small>Mulai sekarang di perangkat ini. Cocok untuk menguji flow dan menginput data awal. Data tersimpan di browser ini dan belum dibagikan ke pengguna lain.</small></div><div class="choice" onclick="showCloudSetup()"><b>Connect Realtime</b><small>Hubungkan ke Supabase agar semua user membaca database yang sama secara realtime, memakai login, approval, RLS, audit trail, dan notifikasi.</small></div></div><div class="helper" style="margin-top:18px">Source & Initiator — Eng · Allah makes the way. Eng just drives.</div></div></div>`}
function showCloudSetup(){modal('Connect Realtime','Hubungkan sistem ke database bersama.',`<div class="alert"><div class="alertIcon">1</div><div><b>Supabase Project</b><p>Buat project gratis lalu jalankan file <code>supabase/schema.sql</code>.</p></div></div><div class="alert"><div class="alertIcon">2</div><div><b>config.js</b><p>Isi SUPABASE_URL dan SUPABASE_ANON_KEY. Jangan masukkan service_role key.</p></div></div><div class="alert"><div class="alertIcon">3</div><div><b>Deploy</b><p>Upload folder ini ke GitHub Pages / Netlify. Setelah itu seluruh user memakai URL yang sama.</p></div></div>`, `<button class="btn ghost" onclick="closeModal()">Close</button>`)}

function shell(){return `<div class="appShell"><aside class="sidebar"><div class="brandBox">${logo('HOLDING','')}<div class="brandCopy"><b>MAW Group OS</b><small>Board & Ecosystem Operating System</small></div></div><div class="modeBadge"><b>${CLOUD?'CONNECTED REALTIME · v1.7':'LOCAL PILOT · v1.7'}</b><br>${CLOUD?'Data tersinkron pada database pusat.':'Data hanya tersimpan di browser ini.'}</div><div id="nav"></div><div class="sideFoot"><b>Source & Initiator — Eng</b><br>Allah makes the way. Eng just drives.</div></aside><main class="main"><header class="topbar"><div class="crumb"><b id="crumbTitle">Executive Command Center</b><small id="crumbSub">Ringkasan untuk Board/Holding</small></div><div class="topActions"><select class="select workspaceSelect" id="workspace" onchange="changeWorkspace(this.value)">${Object.entries(units).map(([k,u])=>`<option value="${k}" ${workspace===k?'selected':''}>${esc(u.name)}</option>`).join('')}</select><button class="iconBtn" onclick="toggleNotifications()">🔔<span class="notifBadge">${countUnread()}</span></button><div class="avatar">${esc((profile.full_name||'U').slice(0,2).toUpperCase())}</div></div></header><div class="content" id="content"></div><div class="footerMain"><b>Source & Initiator — Eng</b> · Allah makes the way. Eng just drives.</div></main></div><div id="notifyHost"></div><div id="modalHost"></div>`}
function renderNav(){const h=nav.map(([label,items])=>`<div class="navLabel">${label}</div>${items.map(([id,ic,en,idn])=>`<button class="navBtn ${current===id?'active':''}" onclick="go('${id}')"><span class="navI">${ic}</span><span class="navT"><b>${en}</b><small>${idn}</small></span></button>`).join('')}`).join('');$('#nav').innerHTML=h}
function go(p){current=p;renderNav();renderPage();window.scrollTo({top:0,behavior:'smooth'})}
function changeWorkspace(v){workspace=v;current='dashboard';renderPage()}
function render(){loadLocal();if(!CLOUD&&!state){document.getElementById('app').innerHTML=startScreen();return}if(!state)state=emptyState();document.getElementById('app').innerHTML=shell();renderNav();renderPage()}
function renderPage(){
  if(!$('#content')) return;
  const map={
    dashboard: dashboard,
    units: unitsPage,
    ecosystem: ecosystem,
    opportunities: opportunities,
    projects: projects,
    requests: requests,
    finance: finance,
    intercompany: intercompany,
    payments: payments,
    workforce: workforce,
    notifications: notificationsPage,
    access: accessPage
  };
  const renderer = map[current] || dashboard;
  $('#content').innerHTML = renderer();
  const item = nav.flatMap(x=>x[1]).find(x=>x[0]===current);
  if(item){
    if(current==='dashboard' && !(profile.role==='system_admin' || (profile.role==='board' && profile.unit_code==='HOLDING'))){
      $('#crumbTitle').textContent='My Workspace';
      $('#crumbSub').textContent='Pekerjaan, KPI, tugas dan akses sesuai posisi Anda';
    }else{
      $('#crumbTitle').textContent=item[2];
      $('#crumbSub').textContent=item[3];
    }
  }
}

function dashboard(){if(workspace!=='HOLDING')return unitWorkspace(workspace);
 const extRevenue=state.finance_entries.filter(x=>x.type==='REVENUE'&&x.source==='EXTERNAL').reduce((a,b)=>a+Number(b.amount||0),0);
 const holdingDebt=state.obligations.filter(x=>x.type==='HOLDING_LOAN').reduce((a,b)=>a+Number(b.outstanding||0),0);
 const opp=state.opportunities.filter(x=>!['WON','LOST'].includes(x.status)).reduce((a,b)=>a+Number(b.value||0),0);
 const critical=state.notifications.filter(x=>x.priority==='CRITICAL'&&!x.read).length;
 return pageHead('Executive Command Center','Pandangan utama Board untuk memahami performa, utang, peluang, project dan risiko seluruh MAW Group.',`<button class="btn primary" onclick="openQuickAdd()">+ Quick Entry${helper('','Input data baru')}</button>`)+
 `<div class="grid kpis">${kpi('External Revenue','Pendapatan yang benar-benar berasal dari luar ekosistem',money(extRevenue),'Since Start')}${kpi('Holding Loan Outstanding','Total pinjaman BU kepada Holding yang belum dikembalikan',money(holdingDebt),'Opening Balance = 0',holdingDebt?'amber':'')}${kpi('Qualified Opportunity','Peluang yang sedang dikejar oleh Business Unit',money(opp),state.opportunities.length+' opportunities')}${kpi('Critical Alerts','Peringatan penting yang belum selesai',String(critical),'Action Required',critical?'red':'')}</div>`+
 `<div class="grid two section"><div class="card"><div class="sectionTitle"><h3>Business Unit Health</h3>${helper('','Kondisi ringkas setiap unit berdasarkan data yang sudah masuk.')}</div>${unitHealthTable()}</div><div class="card"><div class="sectionTitle"><h3>Board Alerts</h3>${helper('','Masalah atau keputusan yang perlu perhatian Holding.')}</div><div class="alertList">${boardAlerts()}</div></div></div>`+
 `<div class="grid two section"><div class="card"><div class="sectionTitle"><h3>Opportunity Pulse</h3>${helper('','Peluang pendapatan terbaru dari Natara, DAARP, AZETTA dan sumber lain.')}</div>${opportunityMini()}</div><div class="card"><div class="sectionTitle"><h3>Recent Activity</h3>${helper('','Perubahan terbaru yang tercatat dalam sistem.')}</div>${activityMini()}</div></div>`}
function unitHealthTable(){const rows=Object.keys(units).filter(k=>k!=='HOLDING').map(code=>{const rev=state.finance_entries.filter(x=>x.unit_code===code&&x.type==='REVENUE').reduce((a,b)=>a+Number(b.amount||0),0);const debt=state.obligations.filter(x=>x.unit_code===code).reduce((a,b)=>a+Number(b.outstanding||0),0);const pipeline=state.opportunities.filter(x=>x.owner_unit===code&&!['WON','LOST'].includes(x.status)).reduce((a,b)=>a+Number(b.value||0),0);return `<tr><td><div style="display:flex;align-items:center;gap:9px">${logo(code,'unitLogo')}<div><b>${units[code].name}</b>${helper('',units[code].id)}</div></div></td><td>${money(rev)}</td><td>${money(pipeline)}</td><td>${money(debt)}</td><td>${rev===0&&debt>0?'<span class="tag amber">Dependent</span>':'<span class="tag green">Track</span>'}</td></tr>`}).join('');return `<div class="tableWrap"><table class="table"><thead><tr><th>BUSINESS UNIT</th><th>REVENUE</th><th>PIPELINE</th><th>OBLIGATION</th><th>HEALTH</th></tr></thead><tbody>${rows}</tbody></table></div>`}
function boardAlerts(){const arr=state.notifications.filter(n=>!n.read).slice(0,6);if(!arr.length)return empty('No Active Board Alert','Belum ada peringatan. Sistem dimulai dari nol.');return arr.map(n=>`<div class="alert"><div class="alertIcon">${n.priority==='CRITICAL'?'🔴':n.priority==='IMPORTANT'?'🟠':'🔵'}</div><div><b>${esc(n.title)}</b><p>${esc(n.body)}</p></div></div>`).join('')}
function opportunityMini(){const arr=state.opportunities.slice(0,6);if(!arr.length)return empty('No Opportunity Yet','Natara, DAARP, AZETTA, TAJAMA atau unit lain dapat mulai mengirim opportunity.',`<button class="btn primary" onclick="openOpportunityForm()">Create Opportunity</button>`);return `<div class="tableWrap"><table class="table"><thead><tr><th>SOURCE</th><th>OWNER</th><th>OPPORTUNITY</th><th>VALUE</th><th>STATUS</th></tr></thead><tbody>${arr.map(o=>`<tr><td>${esc(o.source_unit)}</td><td>${esc(o.owner_unit)}</td><td>${esc(o.title)}</td><td>${money(o.value)}</td><td>${status(o.status)}</td></tr>`).join('')}</tbody></table></div>`}
function activityMini(){const arr=state.audit.slice(0,7);if(!arr.length)return empty('No Activity Yet','Setiap perubahan data akan tercatat di Audit Trail.');return `<div class="alertList">${arr.map(a=>`<div class="alert"><div class="alertIcon">↺</div><div><b>${esc(a.action)} · ${esc(a.object_type)}</b><p>${esc(a.detail||'')} · ${fmtDate(a.at)} · ${esc(a.user)}</p></div></div>`).join('')}</div>`}

function unitsPage(){return pageHead('Business Units','Semua Business Unit yang berada di bawah MAW Group dan terhubung pada satu operating system.')+`<div class="grid unitGrid">${Object.keys(units).filter(k=>k!=='HOLDING').map(code=>unitCard(code)).join('')}</div>`}
function unitCard(code){const rev=state.finance_entries.filter(x=>x.unit_code===code&&x.type==='REVENUE').reduce((a,b)=>a+Number(b.amount||0),0);const debt=state.obligations.filter(x=>x.unit_code===code).reduce((a,b)=>a+Number(b.outstanding||0),0);return `<div class="card unitCard" onclick="openUnit('${code}')"><div class="unitLogoWrap">${logo(code)}</div><div class="unitName">${units[code].name}</div>${helper('',units[code].id)}<div class="unitStatRow"><div class="unitStat"><b>${money(rev)}</b><small>Revenue · pendapatan</small></div><div class="unitStat"><b>${money(debt)}</b><small>Obligation · kewajiban</small></div></div></div>`}
function openUnit(code){workspace=code;$('#workspace').value=code;current='dashboard';renderPage()}
function unitWorkspace(code){const rev=state.finance_entries.filter(x=>x.unit_code===code&&x.type==='REVENUE').reduce((a,b)=>a+Number(b.amount||0),0);const exp=state.finance_entries.filter(x=>x.unit_code===code&&x.type==='EXPENSE').reduce((a,b)=>a+Number(b.amount||0),0);const debt=state.obligations.filter(x=>x.unit_code===code).reduce((a,b)=>a+Number(b.outstanding||0),0);const pipe=state.opportunities.filter(x=>x.owner_unit===code&&!['WON','LOST'].includes(x.status)).reduce((a,b)=>a+Number(b.value||0),0);let special='';if(code==='TAJAMA')special=tajamaPanel();if(code==='NATARA')special=nataraPanel();if(code==='ATI')special=atiPanel();if(code==='DAARP')special=daarpPanel();if(code==='AZETTA')special=azettaPanel();if(code==='BANGUN_NUSA')special=bangunPanel();
 return pageHead(`${units[code].name} Workspace`,`${units[code].desc} · ${units[code].id}`,`<button class="btn primary" onclick="openQuickAdd('${code}')">+ New Entry${helper('','Tambah data')}</button>`)+`<div class="card" style="padding:14px;margin-bottom:13px;display:flex;align-items:center;gap:14px"><div style="width:160px">${logo(code)}</div><div><b>${units[code].desc}</b>${helper('',units[code].id)}</div></div><div class="grid kpis">${kpi('Revenue','Pendapatan tercatat sejak sistem dimulai',money(rev),'Opening Balance = 0')}${kpi('Expense','Pengeluaran tercatat sejak sistem dimulai',money(exp),'Live transactions')}${kpi('Outstanding Obligation','Total kewajiban yang belum selesai',money(debt),state.obligations.filter(x=>x.unit_code===code).length+' items',debt?'amber':'')}${kpi('Opportunity Pipeline','Peluang pendapatan yang belum selesai',money(pipe),state.opportunities.filter(x=>x.owner_unit===code).length+' opportunities')}</div>${special}<div class="grid two section"><div class="card"><div class="sectionTitle"><h3>Recent Transactions</h3>${helper('','Transaksi terbaru unit ini.')}</div>${financeMini(code)}</div><div class="card"><div class="sectionTitle"><h3>My Requests</h3>${helper('','Permintaan yang dikirim atau diterima unit ini.')}</div>${requestMini(code)}</div></div>`}
function financeMini(code){const arr=state.finance_entries.filter(x=>x.unit_code===code).slice(0,8);if(!arr.length)return empty('No Transaction Yet','Belum ada transaksi sejak tombol Start digunakan.');return `<div class="tableWrap"><table class="table"><thead><tr><th>DATE</th><th>TYPE</th><th>DESCRIPTION</th><th>AMOUNT</th></tr></thead><tbody>${arr.map(x=>`<tr><td>${fmtDate(x.date)}</td><td>${status(x.type)}</td><td>${esc(x.description)}</td><td>${money(x.amount)}</td></tr>`).join('')}</tbody></table></div>`}
function requestMini(code){const arr=state.requests.filter(x=>x.from_unit===code||x.to_unit===code).slice(0,7);if(!arr.length)return empty('No Request Yet','Belum ada permintaan lintas unit.');return `<div class="tableWrap"><table class="table"><tbody>${arr.map(x=>`<tr><td><b>${esc(x.title)}</b>${helper('',x.from_unit+' → '+x.to_unit)}</td><td>${status(x.status)}</td></tr>`).join('')}</tbody></table></div>`}
function tajamaPanel(){const arr=state.opportunities.filter(x=>x.owner_unit==='TAJAMA');return `<div class="grid two section"><div class="card"><div class="sectionTitle"><h3>Revenue Radar</h3>${helper('','Potensi pendapatan dari Natara RAB, DAARP Early Signal, AZETTA Direct dan external market.')}</div>${arr.length?opportunityMini():empty('Revenue Radar is Ready','Belum ada opportunity. Kirim signal pertama dari Natara, DAARP atau AZETTA.',`<button class="btn primary" onclick="openOpportunityForm('TAJAMA')">Create Opportunity</button>`)}</div><div class="card"><div class="sectionTitle"><h3>Road to Independence</h3>${helper('','Kemampuan TAJAMA membiayai OPEX dan kewajiban tanpa Holding support.')}</div><div style="padding:16px"><b>Stage 0 — Start Fresh</b>${helper('','Belum ada data historis. Semua indikator mulai dihitung dari transaksi live.')}</div></div></div>`}
function nataraPanel(){return `<div class="card section"><div class="sectionTitle"><h3>RAB Intelligence → TAJAMA</h3>${helper('','Natara dapat mengirim paket pekerjaan potensial dari RAB kepada TAJAMA sebelum vendor diputuskan.')}</div>${empty('No RAB Opportunity Yet','Mulai dari project baru atau upload ringkasan RAB kemudian kirim specialist opportunity.',`<button class="btn primary" onclick="openOpportunityForm('TAJAMA','NATARA')">Send Opportunity to TAJAMA</button>`)}</div>`}
function atiPanel(){return `<div class="card section"><div class="sectionTitle"><h3>Workforce Command</h3>${helper('','Database tenaga terampil: Available, Assigned, Training dan Not Active.')}</div>${state.workers.length?workerTable():empty('Talent Database = 0','Tambahkan tukang pertama untuk mulai membangun talent pool.',`<button class="btn primary" onclick="openWorkerForm()">Add Worker</button>`)}</div>`}
function daarpPanel(){return `<div class="card section"><div class="sectionTitle"><h3>Early Design Signal</h3>${helper('','DAARP dapat mengirim sinyal peluang kepada TAJAMA bahkan sebelum RAB final tersedia.')}</div>${empty('No Early Signal Yet','Buat opportunity ketika desain menunjukkan potensi interior, aluminium, custom furniture atau specialist work.',`<button class="btn primary" onclick="openOpportunityForm('TAJAMA','DAARP')">Send Early Signal</button>`)}</div>`}
function azettaPanel(){return `<div class="card section"><div class="sectionTitle"><h3>Direct Opportunity & Rumani Connection</h3>${helper('','AZETTA dapat mengirim peluang langsung ke TAJAMA dan mencatat metode pembelian customer melalui Rumani bila relevan.')}</div>${empty('No AZETTA Opportunity Yet','Project development maupun external opportunity dapat langsung dikirim ke unit yang tepat.',`<button class="btn primary" onclick="openOpportunityForm('TAJAMA','AZETTA')">Create Direct Opportunity</button>`)}</div>`}
function bangunPanel(){return `<div class="card section"><div class="sectionTitle"><h3>Material Demand Forecast</h3>${helper('','Proyeksi kebutuhan material dari Natara, TAJAMA dan unit lain.')}</div>${state.materials.length?materialTable():empty('No Material Demand Yet','Material request dan forecast akan muncul di sini ketika unit lain mengirim kebutuhan.')}</div>`}

function ecosystem(){return pageHead('Ecosystem Map','MAW OS fokus pada Business Unit MAW. KSPPS SKI, Rumsy dan Rumani masuk sebagai ecosystem partner ketika memiliki transaksi langsung dengan unit MAW.')+`<div class="card"><div class="flow"><div class="flowRow"><div class="flowNode">${logo('HOLDING')}<b>MAW Group</b><small>Holding & Board Control</small></div><span class="arrow">→</span><div class="flowNode"><b>AZETTA</b><small>Property Development</small></div><span class="arrow">→</span><div class="flowNode"><b>Natara</b><small>Construction Execution</small></div><span class="arrow">→</span><div class="flowNode"><b>TAJAMA / ATI / Bangun Nusa</b><small>Specialist · Workforce · Material</small></div></div><div class="flowRow" style="margin-top:12px"><div class="flowNode"><img src="assets/logos/kspps.png" style="max-width:110px;max-height:55px;object-fit:contain"><b>KSPPS SKI</b><small>External ecosystem financial partner</small></div><span class="arrow">→</span><div class="flowNode"><b>Rumsy</b><small>Program pembiayaan konstruksi</small></div><span class="arrow">→</span><div class="flowNode"><b>Natara / DAARP</b><small>Contractor / design provider</small></div><span class="arrow">·</span><div class="flowNode"><b>Rumani</b><small>Program pembelian aset dengan cicilan</small></div><span class="arrow">→</span><div class="flowNode"><b>AZETTA / TAJAMA</b><small>Property buyer / land obligation</small></div></div></div></div>`}

function opportunities(){const stages=['SIGNAL','IDENTIFIED','QUALIFIED','ESTIMATING','PROPOSAL','NEGOTIATION'];return pageHead('Opportunity Engine','Setiap unit dapat memberikan sinyal kepada unit lain tentang potensi pekerjaan yang akan datang. Tidak semua opportunity otomatis menjadi revenue.',`<button class="btn primary" onclick="openOpportunityForm()">+ Create Opportunity${helper('','Buat peluang baru')}</button>`)+`<div class="laneGrid">${stages.map(s=>{const arr=state.opportunities.filter(x=>x.status===s);return `<div class="lane"><div class="laneHead"><b>${s}</b><span class="tag">${arr.length}</span></div>${arr.map(o=>`<div class="opp"><b>${esc(o.title)}</b><p>${esc(o.source_unit)} → ${esc(o.owner_unit)}<br>${esc(o.project_name||'No Project')}</p><div class="oppMeta"><span>${money(o.value)}</span><span>${esc(o.confidence||'—')}</span></div><div style="margin-top:8px"><button class="btn ghost" style="padding:7px 8px" onclick="advanceOpportunity('${o.id}')">Advance</button></div></div>`).join('')||`<div class="helper">Belum ada data.</div>`}</div>`}).join('')}</div>`}
function advanceOpportunity(id){const order=['SIGNAL','IDENTIFIED','QUALIFIED','ESTIMATING','PROPOSAL','NEGOTIATION','WON'];const o=state.opportunities.find(x=>x.id===id);if(!o)return;const i=order.indexOf(o.status);o.status=order[Math.min(i+1,order.length-1)];addAudit('UPDATE','OPPORTUNITY',id,`${o.title} → ${o.status}`);if(o.owner_unit)addNotification(o.owner_unit,'Opportunity Status Updated',`${o.title} sekarang ${o.status}`,'INFO','OPPORTUNITY',id);saveLocal();renderPage()}
function projects(){return pageHead('Project 360°','Satu Project ID menghubungkan design, construction, material, manpower, specialist work, finance, issue dan opportunity.',`<button class="btn primary" onclick="openProjectForm()">+ New Project${helper('','Buat proyek')}</button>`)+(state.projects.length?`<div class="card"><div class="tableWrap"><table class="table"><thead><tr><th>PROJECT ID</th><th>PROJECT</th><th>ORIGIN</th><th>OWNER</th><th>STATUS</th><th>VALUE</th></tr></thead><tbody>${state.projects.map(p=>`<tr><td>${esc(p.code)}</td><td><b>${esc(p.name)}</b>${helper('',p.location||'')}</td><td>${esc(p.origin)}</td><td>${esc(p.owner_unit)}</td><td>${status(p.status)}</td><td>${money(p.value)}</td></tr>`).join('')}</tbody></table></div></div>`:empty('No Project Yet','Project pertama yang dibuat akan menjadi pusat hubungan antarunit.',`<button class="btn primary" onclick="openProjectForm()">Create First Project</button>`))}
function requests(){return pageHead('Requests & Workflow','Permintaan lintas unit memiliki requester, receiver, project, priority, due date, PIC dan status.',`<button class="btn primary" onclick="openRequestForm()">+ New Request${helper('','Ajukan kebutuhan')}</button>`)+(state.requests.length?`<div class="card"><div class="tableWrap"><table class="table"><thead><tr><th>REQUEST</th><th>FROM</th><th>TO</th><th>TYPE</th><th>DUE</th><th>STATUS</th></tr></thead><tbody>${state.requests.map(r=>`<tr><td><b>${esc(r.title)}</b>${helper('',r.project_name||'')}</td><td>${esc(r.from_unit)}</td><td>${esc(r.to_unit)}</td><td>${esc(r.type)}</td><td>${fmtDate(r.due_date)}</td><td>${status(r.status)}</td></tr>`).join('')}</tbody></table></div></div>`:empty('No Request Yet','Contoh: Natara → ATI manpower, Natara → Bangun Nusa material, DAARP → TAJAMA opportunity.',`<button class="btn primary" onclick="openRequestForm()">Create Request</button>`))}
function finance(){const debt=state.obligations.reduce((a,b)=>a+Number(b.outstanding||0),0);const receivable=state.finance_entries.filter(x=>x.type==='RECEIVABLE').reduce((a,b)=>a+Number(b.amount||0),0);const payable=state.finance_entries.filter(x=>x.type==='PAYABLE').reduce((a,b)=>a+Number(b.amount||0),0);return pageHead('Finance & Obligations','Semua saldo historis dimulai dari nol. Kewajiban baru dicatat berdasarkan transaksi aktual sejak go-live.',`<button class="btn primary" onclick="openObligationForm()">+ Add Obligation</button><button class="btn ghost" onclick="openFinanceForm()">+ Finance Entry</button>`)+`<div class="grid kpis">${kpi('Total Obligation','Seluruh kewajiban aktif Business Unit',money(debt),'Since Start',debt?'amber':'')}${kpi('Receivable','Piutang yang belum diterima',money(receivable),'Since Start')}${kpi('Payable','Utang dagang yang belum dibayar',money(payable),'Since Start')}${kpi('Opening Balance','Saldo awal historis','Rp 0','Start Fresh')}</div><div class="card section"><div class="sectionTitle"><h3>Obligation Ledger</h3>${helper('','Rumani, Rumsy, Holding Loan, Trade Payable dan kewajiban lain dicatat terpisah.')}</div>${state.obligations.length?obligationTable():empty('No Obligation Yet','Belum ada kewajiban yang dicatat setelah go-live.')}</div>`}
function obligationTable(){return `<div class="tableWrap"><table class="table"><thead><tr><th>UNIT</th><th>TYPE</th><th>COUNTERPARTY</th><th>ORIGINAL</th><th>PAID</th><th>OUTSTANDING</th></tr></thead><tbody>${state.obligations.map(o=>`<tr><td>${esc(o.unit_code)}</td><td>${esc(o.type)}</td><td>${esc(o.counterparty)}</td><td>${money(o.original)}</td><td>${money(o.paid)}</td><td><b>${money(o.outstanding)}</b></td></tr>`).join('')}</tbody></table></div>`}
function intercompany(){return pageHead('Intercompany Transactions','Transaksi antar Business Unit tetap dicatat sebagai B2B nyata. Holding dapat membedakan internal revenue dan external revenue.',`<button class="btn primary" onclick="openIntercompanyForm()">+ New Transaction</button>`)+(state.intercompany.length?`<div class="card"><div class="tableWrap"><table class="table"><thead><tr><th>BUYER</th><th>SELLER</th><th>DESCRIPTION</th><th>VALUE</th><th>STATUS</th></tr></thead><tbody>${state.intercompany.map(x=>`<tr><td>${esc(x.buyer)}</td><td>${esc(x.seller)}</td><td>${esc(x.description)}</td><td>${money(x.value)}</td><td>${status(x.status)}</td></tr>`).join('')}</tbody></table></div></div>`:empty('No Intercompany Transaction Yet','Contoh: Natara membeli material Bangun Nusa atau specialist work TAJAMA.'))}
function payments(){return pageHead('Payment Approval','Setiap pembayaran disetujui oleh Finance dari Business Unit pemilik transaksi. Holding dapat melihat audit trail, tetapi bukan default approver.',`<button class="btn primary" onclick="openPaymentForm()">+ Payment Request</button>`)+(state.payments.length?`<div class="card"><div class="tableWrap"><table class="table"><thead><tr><th>UNIT</th><th>REQUEST</th><th>AMOUNT</th><th>REQUESTER</th><th>FINANCE APPROVAL</th></tr></thead><tbody>${state.payments.map(p=>`<tr><td>${esc(p.unit_code)}</td><td>${esc(p.description)}</td><td>${money(p.amount)}</td><td>${esc(p.requester)}</td><td>${status(p.status)} ${profile.role==='finance'&&profile.unit_code===p.unit_code&&p.status==='PENDING'?`<button class="btn success" style="padding:6px 8px" onclick="approvePayment('${p.id}')">Approve</button>`:''}</td></tr>`).join('')}</tbody></table></div></div>`:empty('No Payment Request Yet','Finance masing-masing Business Unit akan menerima request pembayaran unitnya sendiri.'))}
function approvePayment(id){const p=state.payments.find(x=>x.id===id);if(!p)return;p.status='APPROVED';p.approved_by=profile.full_name;p.approved_at=new Date().toISOString();addAudit('APPROVE','PAYMENT',id,p.description);addNotification(p.unit_code,'Payment Approved',`${p.description} disetujui Finance ${p.unit_code}`,'INFO','PAYMENT',id);saveLocal();renderPage()}
function workforce(){return pageHead('ATI Workforce','Talent database dan manpower orchestration. Status tenaga: Available, Assigned, Training, Leave, Not Active.',`<button class="btn primary" onclick="openWorkerForm()">+ Add Worker</button>`)+(state.workers.length?workerTable():empty('Talent Database = 0','Mulai dengan menambahkan tukang pertama.'))}
function workerTable(){return `<div class="tableWrap"><table class="table"><thead><tr><th>NAME</th><th>SKILL</th><th>LEVEL</th><th>STATUS</th><th>ASSIGNED PROJECT</th></tr></thead><tbody>${state.workers.map(w=>`<tr><td><b>${esc(w.name)}</b></td><td>${esc(w.skill)}</td><td>${esc(w.level)}</td><td>${status(w.status)}</td><td>${esc(w.project_name||'—')}</td></tr>`).join('')}</tbody></table></div>`}
function materialTable(){return `<div class="tableWrap"><table class="table"><tbody>${state.materials.map(m=>`<tr><td><b>${esc(m.item)}</b>${helper('',m.project_name||'')}</td><td>${esc(m.qty)} ${esc(m.unit)}</td><td>${fmtDate(m.needed_date)}</td><td>${status(m.status)}</td></tr>`).join('')}</tbody></table></div>`}
function notificationsPage(){return pageHead('Notification Center','Setiap event penting dapat muncul di dashboard dan masuk ke email pengguna terkait. Email delivery aktif setelah email provider dikonfigurasi.')+(state.notifications.length?`<div class="card">${state.notifications.map(n=>`<div class="notifyItem ${n.read?'':'unread'}"><b>${esc(n.priority)} · ${esc(n.title)}</b><p>${esc(n.body)}</p><div class="helper">In-App: ${n.read?'Read':'Unread'} · Email: ${esc(n.email_status)} · ${fmtDate(n.created_at)}</div></div>`).join('')}</div>`:empty('No Notification Yet','Notifikasi akan dibuat otomatis ketika ada request, opportunity, approval, due date atau alert.'))}
function accessPage(){return pageHead('Users & Access','User boleh mendaftar sendiri dan mengklaim unit/jabatan, tetapi tidak mendapat akses data sampai Admin MAW meng-approve unit dan role final.',`<button class="btn primary" onclick="openRegistrationPreview()">Registration Preview</button>`)+`<div class="grid two"><div class="card"><div class="sectionTitle"><h3>Pending Access Requests</h3>${helper('','Klaim user belum menjadi hak akses sebelum disetujui Admin.')}</div>${state.access_requests.length?state.access_requests.map(a=>`<div class="alert"><div class="alertIcon">👤</div><div style="flex:1"><b>${esc(a.name)}</b><p>${esc(a.email)} · Claims ${esc(a.claimed_unit)} · ${esc(a.position)}</p></div><div><button class="btn success" onclick="approveAccess('${a.id}')">Approve</button> <button class="btn danger" onclick="rejectAccess('${a.id}')">Reject</button></div></div>`).join(''):empty('No Pending User','Pendaftaran baru akan masuk ke antrian approval.')}</div><div class="card"><div class="sectionTitle"><h3>Security Policy</h3>${helper('','Aturan keamanan utama MAW Group OS.')}</div><div class="alertList"><div class="alert"><div class="alertIcon">1</div><div><b>No Self-Assigned Access</b><p>User boleh memilih klaim unit, tetapi role final hanya diberikan Admin.</p></div></div><div class="alert"><div class="alertIcon">2</div><div><b>Row Level Security</b><p>Database menolak akses di luar kewenangan user.</p></div></div><div class="alert"><div class="alertIcon">3</div><div><b>Audit Trail</b><p>Perubahan data, approval dan role dicatat dengan user + timestamp.</p></div></div></div></div></div>`}
function approveAccess(id){const a=state.access_requests.find(x=>x.id===id);if(!a)return;a.status='APPROVED';addAudit('APPROVE','ACCESS',id,`${a.name} approved for ${a.claimed_unit}`);saveLocal();renderPage();toast('User approved in Local Pilot')}
function rejectAccess(id){state.access_requests=state.access_requests.filter(x=>x.id!==id);saveLocal();renderPage();toast('User rejected')}

function modal(title,id,body,foot=''){document.getElementById('modalHost')?.remove();const host=document.createElement('div');host.id='modalHost';host.innerHTML=`<div class="modalBack" onclick="if(event.target===this)closeModal()"><div class="modal"><div class="modalHead"><div><b>${esc(title)}</b>${helper('',id)}</div><button class="close" onclick="closeModal()">×</button></div><div class="modalBody">${body}</div>${foot?`<div class="modalFoot">${foot}</div>`:''}</div></div>`;document.body.appendChild(host)}
function closeModal(){document.getElementById('modalHost')?.remove()}
function formVal(id){return document.getElementById(id)?.value?.trim()||''}
function selectOptions(obj,sel=''){return Object.entries(obj).map(([k,v])=>`<option value="${k}" ${sel===k?'selected':''}>${esc(v.name||v)}</option>`).join('')}
function openQuickAdd(unit=workspace){modal('Quick Entry','Pilih jenis data yang ingin dicatat.',`<div class="grid three"><div class="choice" onclick="closeModal();openProjectForm('${unit}')"><b>Project</b><small>Buat Project ID baru.</small></div><div class="choice" onclick="closeModal();openOpportunityForm('${unit}')"><b>Opportunity</b><small>Catat peluang pendapatan.</small></div><div class="choice" onclick="closeModal();openRequestForm('${unit}')"><b>Cross-Unit Request</b><small>Kirim kebutuhan ke unit lain.</small></div><div class="choice" onclick="closeModal();openFinanceForm('${unit}')"><b>Finance Entry</b><small>Catat revenue, expense, receivable atau payable.</small></div><div class="choice" onclick="closeModal();openObligationForm('${unit}')"><b>Obligation</b><small>Catat Rumsy, Rumani, Holding Loan atau payable.</small></div><div class="choice" onclick="closeModal();openPaymentForm('${unit}')"><b>Payment Request</b><small>Ajukan pembayaran ke Finance unit.</small></div></div>`)}
function openProjectForm(unit=workspace){modal('New Project','Buat satu Project ID sebagai sumber data bersama.',`<div class="formGrid"><div class="field"><label>PROJECT CODE${helper('','Kode proyek unik')}</label><input id="p_code" placeholder="MAW-PRJ-2026-001"></div><div class="field"><label>PROJECT NAME${helper('','Nama proyek')}</label><input id="p_name"></div><div class="field"><label>OWNER UNIT${helper('','Unit penanggung jawab utama')}</label><select id="p_owner">${selectOptions(units,unit)}</select></div><div class="field"><label>PROJECT ORIGIN${helper('','Sumber asal proyek')}</label><select id="p_origin"><option>EXTERNAL_DIRECT</option><option>RUMSY</option><option>AZETTA</option><option>INTERNAL_MAW</option><option>OTHER</option></select></div><div class="field"><label>LOCATION${helper('','Lokasi proyek')}</label><input id="p_location"></div><div class="field"><label>CONTRACT VALUE${helper('','Nilai kontrak awal')}</label><input id="p_value" type="number" min="0" value="0"></div></div>`,`<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveProject()">Save Project</button>`)}
function saveProject(){const code=formVal('p_code'),name=formVal('p_name');if(!code||!name)return toast('Project code dan name wajib diisi');const x={id:crypto.randomUUID(),code,name,owner_unit:formVal('p_owner'),origin:formVal('p_origin'),location:formVal('p_location'),value:Number(formVal('p_value')||0),status:'ACTIVE',created_at:new Date().toISOString()};state.projects.unshift(x);addAudit('CREATE','PROJECT',x.id,`${code} · ${name}`);saveLocal();closeModal();renderPage();toast('Project saved')}
function openOpportunityForm(owner='TAJAMA',source=workspace){modal('Create Opportunity','Catat signal atau peluang bisnis tanpa menganggapnya sebagai revenue.',`<div class="formGrid"><div class="field"><label>SOURCE UNIT${helper('','Unit yang menemukan peluang')}</label><select id="o_source">${selectOptions(units,source)}</select></div><div class="field"><label>OWNER UNIT${helper('','Unit yang berpotensi menerima pekerjaan')}</label><select id="o_owner">${selectOptions(units,owner)}</select></div><div class="field"><label>OPPORTUNITY TITLE${helper('','Nama peluang')}</label><input id="o_title" placeholder="Interior package / aluminium / direct project"></div><div class="field"><label>PROJECT${helper('','Hubungkan ke Project ID bila sudah ada')}</label><select id="o_project"><option value="">No Project / Early Signal</option>${state.projects.map(p=>`<option value="${p.id}">${esc(p.code)} · ${esc(p.name)}</option>`).join('')}</select></div><div class="field"><label>POTENTIAL VALUE${helper('','Nilai indikatif, bukan revenue')}</label><input id="o_value" type="number" min="0" value="0"></div><div class="field"><label>CONFIDENCE${helper('','Tingkat keyakinan peluang')}</label><select id="o_conf"><option>LOW</option><option selected>MEDIUM</option><option>HIGH</option></select></div></div>`,`<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveOpportunity()">Save Opportunity</button>`)}
function saveOpportunity(){const title=formVal('o_title');if(!title)return toast('Opportunity title wajib diisi');const pid=formVal('o_project'),p=state.projects.find(x=>x.id===pid);const x={id:crypto.randomUUID(),source_unit:formVal('o_source'),owner_unit:formVal('o_owner'),title,project_id:pid||null,project_name:p?.name||'',value:Number(formVal('o_value')||0),confidence:formVal('o_conf'),status:'SIGNAL',created_at:new Date().toISOString()};state.opportunities.unshift(x);addAudit('CREATE','OPPORTUNITY',x.id,`${title} · ${x.source_unit} → ${x.owner_unit}`);addNotification(x.owner_unit,'New Opportunity',`${x.source_unit} mengirim peluang: ${title}`,'ACTION REQUIRED','OPPORTUNITY',x.id);saveLocal();closeModal();renderPage();toast('Opportunity created')}
function openRequestForm(from=workspace){modal('New Cross-Unit Request','Kirim permintaan kepada Business Unit lain.',`<div class="formGrid"><div class="field"><label>FROM UNIT${helper('','Unit pengirim')}</label><select id="r_from">${selectOptions(units,from)}</select></div><div class="field"><label>TO UNIT${helper('','Unit penerima')}</label><select id="r_to">${selectOptions(units,'ATI')}</select></div><div class="field"><label>REQUEST TYPE${helper('','Jenis kebutuhan')}</label><select id="r_type"><option>MANPOWER</option><option>MATERIAL</option><option>SPECIALIST</option><option>DESIGN</option><option>R&D</option><option>PAYMENT</option><option>GENERAL</option></select></div><div class="field"><label>TITLE${helper('','Kebutuhan singkat')}</label><input id="r_title"></div><div class="field"><label>PROJECT${helper('','Project terkait')}</label><select id="r_project"><option value="">General / No Project</option>${state.projects.map(p=>`<option value="${p.id}">${esc(p.code)} · ${esc(p.name)}</option>`).join('')}</select></div><div class="field"><label>DUE DATE${helper('','Batas waktu dibutuhkan')}</label><input id="r_due" type="date"></div></div>`,`<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveRequest()">Send Request</button>`)}
function saveRequest(){const title=formVal('r_title');if(!title)return toast('Request title wajib diisi');const pid=formVal('r_project'),p=state.projects.find(x=>x.id===pid);const x={id:crypto.randomUUID(),from_unit:formVal('r_from'),to_unit:formVal('r_to'),type:formVal('r_type'),title,project_id:pid||null,project_name:p?.name||'',due_date:formVal('r_due'),priority:'NORMAL',status:'NEW',created_at:new Date().toISOString()};state.requests.unshift(x);addAudit('CREATE','REQUEST',x.id,`${x.from_unit} → ${x.to_unit}: ${title}`);addNotification(x.to_unit,'New Request',`${x.from_unit} mengirim ${x.type}: ${title}`,'ACTION REQUIRED','REQUEST',x.id);saveLocal();closeModal();renderPage();toast('Request sent')}
function openFinanceForm(unit=workspace){modal('Finance Entry','Catat transaksi live sejak sistem mulai digunakan.',`<div class="formGrid"><div class="field"><label>BUSINESS UNIT${helper('','Unit pemilik transaksi')}</label><select id="f_unit">${selectOptions(units,unit)}</select></div><div class="field"><label>ENTRY TYPE${helper('','Jenis pencatatan')}</label><select id="f_type"><option>REVENUE</option><option>EXPENSE</option><option>RECEIVABLE</option><option>PAYABLE</option></select></div><div class="field"><label>SOURCE${helper('','External atau internal ecosystem')}</label><select id="f_source"><option>EXTERNAL</option><option>INTERCOMPANY</option><option>HOLDING</option><option>KSPPS_PROGRAM</option></select></div><div class="field"><label>AMOUNT${helper('','Nilai rupiah')}</label><input id="f_amount" type="number" min="0"></div><div class="field" style="grid-column:1/-1"><label>DESCRIPTION${helper('','Keterangan transaksi')}</label><input id="f_desc"></div><div class="field"><label>DATE${helper('','Tanggal transaksi')}</label><input id="f_date" type="date" value="${new Date().toISOString().slice(0,10)}"></div></div>`,`<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveFinance()">Save Entry</button>`)}
function saveFinance(){const amount=Number(formVal('f_amount')||0),desc=formVal('f_desc');if(!amount||!desc)return toast('Amount dan description wajib diisi');const x={id:crypto.randomUUID(),unit_code:formVal('f_unit'),type:formVal('f_type'),source:formVal('f_source'),amount,description:desc,date:formVal('f_date'),created_at:new Date().toISOString()};state.finance_entries.unshift(x);addAudit('CREATE','FINANCE',x.id,`${x.unit_code} ${x.type} ${money(amount)}`);saveLocal();closeModal();renderPage();toast('Finance entry saved')}
function openObligationForm(unit=workspace){modal('Add Obligation','Catat kewajiban baru. Opening balance historis tetap nol.',`<div class="formGrid"><div class="field"><label>BUSINESS UNIT${helper('','Unit yang memiliki kewajiban')}</label><select id="ob_unit">${selectOptions(units,unit)}</select></div><div class="field"><label>OBLIGATION TYPE${helper('','Jenis kewajiban')}</label><select id="ob_type"><option>HOLDING_LOAN</option><option>RUMSY</option><option>RUMANI</option><option>TRADE_PAYABLE</option><option>OTHER</option></select></div><div class="field"><label>COUNTERPARTY${helper('','Pihak pemberi pembiayaan / vendor')}</label><input id="ob_counter" placeholder="MAW Holding / KSPPS SKI / Vendor"></div><div class="field"><label>ORIGINAL VALUE${helper('','Nilai awal kewajiban')}</label><input id="ob_original" type="number" min="0"></div><div class="field"><label>PAID${helper('','Sudah dibayar setelah go-live')}</label><input id="ob_paid" type="number" min="0" value="0"></div><div class="field"><label>MONTHLY INSTALLMENT${helper('','Cicilan rutin bila ada')}</label><input id="ob_monthly" type="number" min="0" value="0"></div></div>`,`<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveObligation()">Save Obligation</button>`)}
function saveObligation(){const original=Number(formVal('ob_original')||0),paid=Number(formVal('ob_paid')||0);if(!original)return toast('Original value wajib diisi');const x={id:crypto.randomUUID(),unit_code:formVal('ob_unit'),type:formVal('ob_type'),counterparty:formVal('ob_counter'),original,paid,outstanding:Math.max(0,original-paid),monthly:Number(formVal('ob_monthly')||0),created_at:new Date().toISOString()};state.obligations.unshift(x);addAudit('CREATE','OBLIGATION',x.id,`${x.unit_code} ${x.type} ${money(x.outstanding)}`);saveLocal();closeModal();renderPage();toast('Obligation saved')}
function openIntercompanyForm(){modal('New Intercompany Transaction','Catat transaksi B2B nyata antar Business Unit.',`<div class="formGrid"><div class="field"><label>BUYER UNIT${helper('','Unit pembeli')}</label><select id="ic_buyer">${selectOptions(units,'NATARA')}</select></div><div class="field"><label>SELLER UNIT${helper('','Unit penjual')}</label><select id="ic_seller">${selectOptions(units,'TAJAMA')}</select></div><div class="field"><label>DESCRIPTION${helper('','Barang atau jasa')}</label><input id="ic_desc"></div><div class="field"><label>VALUE${helper('','Nilai transaksi')}</label><input id="ic_value" type="number"></div></div>`,`<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveIntercompany()">Save Transaction</button>`)}
function saveIntercompany(){const v=Number(formVal('ic_value')||0),d=formVal('ic_desc');if(!v||!d)return toast('Value dan description wajib diisi');const x={id:crypto.randomUUID(),buyer:formVal('ic_buyer'),seller:formVal('ic_seller'),description:d,value:v,status:'OPEN',created_at:new Date().toISOString()};state.intercompany.unshift(x);addAudit('CREATE','INTERCOMPANY',x.id,`${x.buyer} → ${x.seller} ${money(v)}`);addNotification(x.seller,'New Intercompany Transaction',`${x.buyer} membuat transaksi: ${d}`,'IMPORTANT','INTERCOMPANY',x.id);saveLocal();closeModal();renderPage()}
function openPaymentForm(unit=workspace){modal('Payment Request','Ajukan pembayaran kepada Finance dari unit yang sama.',`<div class="formGrid"><div class="field"><label>BUSINESS UNIT${helper('','Unit pemilik pembayaran')}</label><select id="pay_unit">${selectOptions(units,unit)}</select></div><div class="field"><label>AMOUNT${helper('','Nilai pembayaran')}</label><input id="pay_amount" type="number"></div><div class="field" style="grid-column:1/-1"><label>DESCRIPTION${helper('','Tujuan pembayaran')}</label><input id="pay_desc"></div></div>`,`<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="savePayment()">Submit to Finance</button>`)}
function savePayment(){const v=Number(formVal('pay_amount')||0),d=formVal('pay_desc'),u=formVal('pay_unit');if(!v||!d)return toast('Amount dan description wajib diisi');const x={id:crypto.randomUUID(),unit_code:u,amount:v,description:d,requester:profile.full_name,status:'PENDING',created_at:new Date().toISOString()};state.payments.unshift(x);addAudit('CREATE','PAYMENT',x.id,`${u} payment request ${money(v)}`);addNotification(u,'Payment Approval Required',`${d} · ${money(v)} menunggu Finance ${u}`,'ACTION REQUIRED','PAYMENT',x.id);saveLocal();closeModal();renderPage();toast('Payment request submitted')}
function openWorkerForm(){modal('Add ATI Worker','Tambahkan tenaga terampil ke database ATI.',`<div class="formGrid"><div class="field"><label>NAME${helper('','Nama tenaga kerja')}</label><input id="w_name"></div><div class="field"><label>PRIMARY SKILL${helper('','Keahlian utama')}</label><input id="w_skill" placeholder="Tukang batu / besi / finishing"></div><div class="field"><label>LEVEL${helper('','Tingkat kemampuan')}</label><select id="w_level"><option>BEGINNER</option><option>INTERMEDIATE</option><option>ADVANCED</option></select></div><div class="field"><label>STATUS${helper('','Ketersediaan saat ini')}</label><select id="w_status"><option>AVAILABLE</option><option>ASSIGNED</option><option>TRAINING</option><option>LEAVE</option><option>NOT_ACTIVE</option></select></div></div>`,`<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveWorker()">Save Worker</button>`)}
function saveWorker(){const n=formVal('w_name'),s=formVal('w_skill');if(!n||!s)return toast('Name dan skill wajib diisi');const x={id:crypto.randomUUID(),name:n,skill:s,level:formVal('w_level'),status:formVal('w_status'),created_at:new Date().toISOString()};state.workers.unshift(x);addAudit('CREATE','WORKER',x.id,`${n} · ${s}`);saveLocal();closeModal();renderPage()}
function openRegistrationPreview(){modal('Self Registration','User mengisi klaim identitas. Hak akses belum aktif sebelum Admin approve.',`<div class="formGrid"><div class="field"><label>FULL NAME${helper('','Nama lengkap')}</label><input id="a_name"></div><div class="field"><label>EMAIL${helper('','Email login dan notifikasi')}</label><input id="a_email" type="email"></div><div class="field"><label>CLAIMED BUSINESS UNIT${helper('','Unit yang diklaim user')}</label><select id="a_unit">${selectOptions(units,'TAJAMA')}</select></div><div class="field"><label>POSITION${helper('','Jabatan')}</label><input id="a_position"></div><div class="field"><label>DEPARTMENT${helper('','Departemen')}</label><input id="a_dept"></div><div class="field"><label>DIRECT SUPERVISOR${helper('','Atasan langsung')}</label><input id="a_supervisor"></div></div>`,`<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveAccessRequest()">Request Access</button>`)}
function saveAccessRequest(){const n=formVal('a_name'),e=formVal('a_email');if(!n||!e)return toast('Name dan email wajib diisi');const x={id:crypto.randomUUID(),name:n,email:e,claimed_unit:formVal('a_unit'),position:formVal('a_position'),department:formVal('a_dept'),supervisor:formVal('a_supervisor'),status:'PENDING',created_at:new Date().toISOString()};state.access_requests.unshift(x);addAudit('CREATE','ACCESS_REQUEST',x.id,`${n} claims ${x.claimed_unit}`);addNotification('HOLDING','New Access Request',`${n} meminta akses sebagai ${x.claimed_unit}`,'ACTION REQUIRED','ACCESS',x.id);saveLocal();closeModal();renderPage();toast('Access request submitted')}
function toggleNotifications(){
  notifOpen=!notifOpen;
  const h=document.getElementById('notifyHost');
  if(!notifOpen){h.innerHTML='';return}
  const arr=(state.notifications||[]).slice(0,12);
  h.innerHTML=`<div class="notifyPanel"><div class="notifyHead"><b>Notification Center</b>${helper('','Notifikasi yang memang boleh dilihat oleh akun ini.')}</div>${arr.length?arr.map(n=>`<div class="notifyItem ${n.read?'':'unread'}" onclick="markRead('${n.id}')"><b>${esc(n.title)}</b><p>${esc(n.body)}</p><div class="helper">${esc(n.priority)} · Email ${esc(n.email_status)}</div></div>`).join(''):empty('No Notification','Belum ada notifikasi.')}</div>`;
}
function markRead(id){const n=state.notifications.find(x=>x.id===id);if(n)n.read=true;saveLocal();notifOpen=false;render();}

// Cloud authentication entry points are intentionally lightweight in the UI package.
async function cloudRegister(payload){if(!CLOUD)throw new Error('Cloud mode belum dikonfigurasi.');return sb.auth.signUp({email:payload.email,password:payload.password,options:{data:payload}})}
async function cloudLogin(email,password){if(!CLOUD)throw new Error('Cloud mode belum dikonfigurasi.');return sb.auth.signInWithPassword({email,password})}



/* ==========================================================
   MAW Group OS v1.1 — Connected Auth + First Admin + Access
   ========================================================== */
let cloudSession=null;
let cloudReady=false;
let cloudBusy=false;

const _localShell=shell;
const _localRenderNav=renderNav;
const _localAccessPage=accessPage;
const _localApproveAccess=approveAccess;
const _localRejectAccess=rejectAccess;
const _localDashboard=dashboard;
const _localSaveProject=saveProject;
const _localSaveOpportunity=saveOpportunity;
const _localSaveRequest=saveRequest;
const _localSaveFinance=saveFinance;
const _localSaveObligation=saveObligation;
const _localSaveIntercompany=saveIntercompany;
const _localSavePayment=savePayment;
const _localSaveWorker=saveWorker;
const _localApprovePayment=approvePayment;
const _localMarkRead=markRead;

function authBrand(){return `<div class="brandBox" style="padding:0;background:transparent">${logo('HOLDING','authBrand')}<div class="brandCopy"><b>MAW Group OS</b><small>Board & Ecosystem Operating System</small></div></div>`}
function renderAuth(message=''){
 document.getElementById('app').innerHTML=`<div class="setupStart"><div class="startCard" style="max-width:760px">${authBrand()}<div class="eyebrow">CONNECTED ACCESS</div><h1>Login to MAW Group OS</h1><p>Gunakan akun yang sudah terdaftar. Pengguna baru boleh mendaftar sendiri, tetapi belum dapat melihat data sampai disetujui System Admin.</p>${message?`<div class="alert"><div class="alertIcon">i</div><div><b>Information</b><p>${esc(message)}</p></div></div>`:''}<div class="grid two" style="margin-top:18px"><div class="card" style="padding:18px"><h3>Sign In</h3>${helper('','Masuk ke akun yang sudah aktif atau masih menunggu approval.')}<div class="field"><label>EMAIL</label><input id="login_email" type="email" autocomplete="email"></div><div class="field"><label>PASSWORD</label><input id="login_password" type="password" autocomplete="current-password"></div><button class="btn primary" style="width:100%;margin-top:12px" onclick="doCloudLogin()">Sign In</button></div><div class="card" style="padding:18px"><h3>Request Access</h3>${helper('','Daftar sendiri. Unit dan jabatan yang dipilih hanya klaim sampai Admin meng-approve.')}<div class="field"><label>FULL NAME</label><input id="reg_name"></div><div class="field"><label>EMAIL</label><input id="reg_email" type="email"></div><div class="field"><label>PASSWORD</label><input id="reg_password" type="password" minlength="8"></div><div class="field"><label>CLAIMED BUSINESS UNIT</label><select id="reg_unit">${selectOptions(units,'TAJAMA')}</select></div><div class="field"><label>POSITION</label><input id="reg_position" placeholder="Admin / Estimator / Site Manager / dll"></div><div class="field"><label>DEPARTMENT</label><input id="reg_department"></div><div class="field"><label>DIRECT SUPERVISOR</label><input id="reg_supervisor"></div><button class="btn ghost" style="width:100%;margin-top:12px" onclick="doCloudRegister()">Create Account & Request Access</button></div></div><div class="helper" style="margin-top:18px">Source & Initiator — Eng · Allah makes the way. Eng just drives.</div></div></div>`;
}
async function doCloudLogin(){
 const email=$('#login_email')?.value.trim(), password=$('#login_password')?.value||'';
 if(!email||!password)return toast('Email dan password wajib diisi');
 const {error}=await sb.auth.signInWithPassword({email,password});
 if(error)return renderAuth(error.message);
 await bootCloud();
}
async function doCloudRegister(){
 const full_name=$('#reg_name')?.value.trim(),email=$('#reg_email')?.value.trim(),password=$('#reg_password')?.value||'',claimed_unit=$('#reg_unit')?.value,position=$('#reg_position')?.value.trim(),department=$('#reg_department')?.value.trim(),direct_supervisor=$('#reg_supervisor')?.value.trim();
 if(!full_name||!email||password.length<8)return toast('Nama, email dan password minimal 8 karakter wajib diisi');
 const {data,error}=await sb.auth.signUp({email,password,options:{data:{full_name,claimed_unit,position,department,direct_supervisor}}});
 if(error){
   const msg=String(error.message||'');
   if(/Database error saving new user/i.test(msg)){
     return renderAuth('Pendaftaran belum selesai dengan sempurna. Silakan cek email verifikasi. Jika email masuk, verifikasi lalu Sign In. Jika tidak ada email, coba lagi setelah Admin memastikan patch v1.6 sudah aktif.');
   }
   return renderAuth(msg);
 }
 if(!data.session){return renderAuth('Akun berhasil dibuat. Periksa email Anda untuk verifikasi, lalu kembali dan Sign In. Setelah login, status awal tetap Pending Approval.');}
 await bootCloud();
}
async function doCloudLogout(){await sb.auth.signOut();cloudSession=null;cloudReady=false;renderAuth('Anda sudah keluar dari sistem.');}

async function fetchMyProfile(retry=0){
 if(!cloudSession)return null;
 const {data,error}=await sb.from('profiles').select('*').eq('user_id',cloudSession.user.id).maybeSingle();
 if(error) throw error;
 if(!data && retry<4){await new Promise(r=>setTimeout(r,500));return fetchMyProfile(retry+1)}
 return data;
}
async function getAdminCount(){const {data,error}=await sb.rpc('system_admin_count');if(error)return null;return Number(data||0)}
function renderPending(p,adminCount){
 const first=adminCount===0;
 document.getElementById('app').innerHTML=`<div class="setupStart"><div class="startCard" style="max-width:680px">${authBrand()}<div class="eyebrow">ACCOUNT STATUS</div><h1>${first?'First Admin Setup':'Pending Approval'}</h1><p>${first?'Belum ada System Admin aktif di database ini. Untuk keamanan, aktivasi First System Admin dilakukan satu kali dari Supabase SQL Editor menggunakan email Anda.':'Akun Anda sudah terdaftar, tetapi belum mendapat akses data perusahaan.'}</p><div class="card" style="padding:18px;margin-top:16px"><b>${esc(p?.full_name||cloudSession?.user?.email||'User')}</b>${helper('',p?.email||cloudSession?.user?.email||'')}<div style="margin-top:12px">${status(p?.status||'PENDING')}</div>${p?.claimed_unit?`<div class="helper" style="margin-top:8px">Claimed Unit: ${esc(p.claimed_unit)} · ${esc(p.position||'')}</div>`:''}</div>${first?`<div class="alert" style="margin-top:16px"><div class="alertIcon">1</div><div><b>Bootstrap First System Admin</b><p>Buka Supabase → SQL Editor, lalu jalankan perintah berikut satu kali:</p><pre style="white-space:pre-wrap;overflow:auto;background:#0f172a;color:#fff;padding:12px;border-radius:10px">select public.bootstrap_first_admin('${esc(cloudSession.user.email)}');</pre><p>Setelah berhasil, kembali ke halaman ini lalu tekan Refresh Access.</p></div></div>`:`<div class="alert" style="margin-top:16px"><div class="alertIcon">⏳</div><div><b>Waiting for System Admin</b><p>System Admin akan menentukan Business Unit dan Role final Anda. Pilihan saat daftar tidak otomatis menjadi hak akses.</p></div></div>`}<div class="actions" style="margin-top:18px"><button class="btn primary" onclick="bootCloud()">Refresh Access</button><button class="btn ghost" onclick="doCloudLogout()">Sign Out</button></div><div class="helper" style="margin-top:18px">Source & Initiator — Eng · Allah makes the way. Eng just drives.</div></div></div>`;
}

async function safeSelect(table, cols='*'){
 const {data,error}=await sb.from(table).select(cols);
 if(error){console.warn(table,error.message);return []}
 return data||[];
}
async function loadCloudState(){
 if(CLOUD && cloudSession){
   try{ await sb.rpc('ensure_my_monthly_kpis'); }catch(e){ console.warn('ensure_my_monthly_kpis',e?.message||e); }
 }
 const [projectsD,oppsD,reqD,oblD,finD,icD,payD,workersD,matD,designD,progD,notifD,auditD,posD,posKpiD,userPosD,kpiMonthD,workD] = await Promise.all([
  safeSelect('projects'),safeSelect('opportunities'),safeSelect('requests'),safeSelect('obligations'),safeSelect('finance_entries'),safeSelect('intercompany_transactions'),safeSelect('payment_requests'),safeSelect('workers'),safeSelect('material_requests'),safeSelect('design_signals'),safeSelect('project_progress'),safeSelect('notifications'),safeSelect('audit_logs'),
  safeSelect('position_catalog'),safeSelect('position_kpis'),safeSelect('user_positions'),safeSelect('kpi_monthly'),safeSelect('work_items')
 ]);
 state=emptyState();
 state.projects=projectsD;
 const pmap=Object.fromEntries(projectsD.map(p=>[p.id,p]));
 state.opportunities=oppsD.map(x=>({...x,project_name:pmap[x.project_id]?.name||''}));
 state.requests=reqD.map(x=>({...x,type:x.request_type,project_name:pmap[x.project_id]?.name||''}));
 state.obligations=oblD.map(x=>({...x,type:x.obligation_type,original:Number(x.original_value||0),paid:Number(x.paid_value||0),monthly:Number(x.monthly_installment||0)}));
 state.finance_entries=finD.map(x=>({...x,type:x.entry_type,source:x.source_type,date:x.transaction_date}));
 state.intercompany=icD.map(x=>({...x,buyer:x.buyer_unit,seller:x.seller_unit}));
 state.payments=payD.map(x=>({...x,requester:x.requested_by||'',approved_by:x.approved_by||''}));
 state.workers=workersD.map(x=>({...x,skill:x.primary_skill,level:x.skill_level}));
 state.materials=matD;
 state.design_signals=designD;
 state.progress=progD;
 state.notifications=notifD.map(x=>({...x,read:x.is_read}));
 state.audit=auditD.map(x=>({...x,at:x.created_at,user:x.user_id,unit:x.unit_code}));
 state.position_catalog=posD||[];
 state.position_kpis=posKpiD||[];
 state.user_positions=userPosD||[];
 state.kpi_monthly=kpiMonthD||[];
 state.work_items=workD||[];
 state.my_assignment=(state.user_positions||[]).find(x=>x.user_id===profile.user_id&&x.active!==false)||null;
 state.my_position=state.my_assignment?(state.position_catalog||[]).find(x=>x.code===state.my_assignment.position_code)||null:null;
 state.my_kpis=(state.kpi_monthly||[]).filter(x=>x.user_id===profile.user_id);
 state.my_tasks=(state.work_items||[]).filter(x=>x.assigned_to===profile.user_id);
 if(profile.role==='system_admin'){
   const {data:profilesD,error}=await sb.from('profiles').select('*').order('created_at',{ascending:false});
   if(!error){state.profiles=profilesD||[];state.access_requests=(profilesD||[]).filter(x=>x.status==='PENDING').map(x=>({id:x.user_id,name:x.full_name,email:x.email,claimed_unit:x.claimed_unit,position:x.position,department:x.department,supervisor:x.direct_supervisor,status:x.status,created_at:x.created_at}));}
 }
}

async function refreshAccessState(){
 if(!CLOUD || profile.role!=='system_admin') return true;
 const {data,error}=await sb.from('profiles').select('*').order('created_at',{ascending:false});
 if(error){
   console.error('profiles',error);
   toast('Gagal memuat Users & Access: '+error.message);
   return false;
 }
 state.profiles=data||[];
 state.access_requests=(data||[]).filter(x=>x.status==='PENDING').map(x=>({
   id:x.user_id,name:x.full_name,email:x.email,claimed_unit:x.claimed_unit,
   position:x.position,department:x.department,supervisor:x.direct_supervisor,
   status:x.status,created_at:x.created_at
 }));
 return true;
}

async function bootCloud(){
 if(!CLOUD)return render();
 if(cloudBusy)return;cloudBusy=true;
 try{
  const {data:{session}}=await sb.auth.getSession();
  cloudSession=session;
  if(!session){renderAuth();return}
  const p=await fetchMyProfile();
  if(!p){renderPending({full_name:session.user.email,email:session.user.email,status:'PENDING'},await getAdminCount());return}
  if(p.status!=='APPROVED'){
    renderPending(p,await getAdminCount());return;
  }
  profile={full_name:p.full_name,email:p.email,unit_code:p.unit_code,role:p.role,status:p.status,user_id:p.user_id};
  workspace=(profile.role==='system_admin'||(profile.role==='board'&&profile.unit_code==='HOLDING'))?(workspace||'HOLDING'):profile.unit_code;
  await loadCloudState();
  cloudReady=true;
  document.getElementById('app').innerHTML=shell();renderNav();renderPage();
 }catch(e){console.error(e);renderAuth('Gagal memuat akun: '+e.message)}finally{cloudBusy=false}
}

shell=function(){
 const canSwitch=profile.role==='system_admin'||(profile.role==='board'&&profile.unit_code==='HOLDING');
 return `<div class="appShell"><aside class="sidebar"><div class="brandBox">${logo('HOLDING','')}<div class="brandCopy"><b>MAW Group OS</b><small>Board & Ecosystem Operating System</small></div></div><div class="modeBadge"><b>${CLOUD?'CONNECTED REALTIME · v1.7':'LOCAL PILOT · v1.7'}</b><br>${CLOUD?'Data tersinkron pada database pusat.':'Data hanya tersimpan di browser ini.'}</div><div id="nav"></div><div class="sideFoot"><b>Source & Initiator — Eng</b><br>Allah makes the way. Eng just drives.</div></aside><main class="main"><header class="topbar"><div class="crumb"><b id="crumbTitle">Executive Command Center</b><small id="crumbSub">Ringkasan untuk Board/Holding</small></div><div class="topActions">${canSwitch?`<select class="select workspaceSelect" id="workspace" onchange="changeWorkspace(this.value)">${Object.entries(units).map(([k,u])=>`<option value="${k}" ${workspace===k?'selected':''}>${esc(u.name)}</option>`).join('')}</select>`:`<div class="tag">${esc(units[profile.unit_code]?.name||profile.unit_code)}</div>`}<button class="iconBtn" onclick="toggleNotifications()">🔔<span class="notifBadge">${countUnread()}</span></button><div class="tag">${esc(units[profile.unit_code]?.name||profile.unit_code)} · ${esc(roles[profile.role]||profile.role)}</div><div class="avatar" title="${esc(profile.full_name)} · ${esc(roles[profile.role]||profile.role)}">${esc((profile.full_name||'U').slice(0,2).toUpperCase())}</div>${CLOUD?`<button class="btn ghost" onclick="doCloudLogout()">Sign Out</button>`:''}</div></header><div class="content" id="content"></div><div class="footerMain"><b>Source & Initiator — Eng</b> · Allah makes the way. Eng just drives.</div></main></div><div id="notifyHost"></div><div id="modalHost"></div>`;
}
renderNav=function(){
 const isBoard=profile.role==='system_admin'||(profile.role==='board'&&profile.unit_code==='HOLDING');
 const unit=profile.unit_code;
 const role=profile.role;
 const positionModules=(state?.my_position?.default_modules||[]);

 const fallbackModules=(()=>{
   if(['head_bu','manager'].includes(role)) return ['dashboard','opportunities','projects','requests','finance','intercompany','payments','notifications'];
   if(role==='finance') return ['dashboard','finance','intercompany','payments','notifications'];
   if(role==='admin') return ['dashboard','opportunities','projects','requests','notifications'];
   if(role==='operational') return ['dashboard','projects','requests','notifications'];
   return ['dashboard','notifications'];
 })();

 const allowed = new Set((positionModules.length?positionModules:fallbackModules).concat(['dashboard','notifications']));

 const canSee=(id)=>{
   if(isBoard) return true;
   if(id==='access'||id==='units'||id==='ecosystem') return false;
   if(id==='workforce') return unit==='ATI' && allowed.has(id);
   return allowed.has(id);
 };

 const groups=nav.map(([label,items])=>[
   label,
   items.filter(([id])=>canSee(id)).map(([id,ic,en,idn])=>{
     if(id==='dashboard'&&!isBoard) return [id,ic,'My Workspace','Pekerjaan, KPI, tugas dan akses sesuai posisi Anda'];
     return [id,ic,en,idn];
   })
 ]);

 $('#nav').innerHTML=groups.map(([label,items])=>items.length
   ? `<div class="navLabel">${label}</div>${items.map(([id,ic,en,idn])=>`<button class="navBtn ${current===id?'active':''}" onclick="go('${id}')"><span class="navI">${ic}</span><span class="navT"><b>${en}</b><small>${idn}</small></span></button>`).join('')}`
   : ''
 ).join('');
}
window.go=async function(p){
 current=p;
 if(p==='access' && CLOUD && profile.role==='system_admin'){
   const c=document.querySelector('#content');
   if(c) c.innerHTML=pageHead('Users & Access','Memuat permintaan akses terbaru...')+'<div class="card section"><div class="empty"><b>Loading Access Requests...</b><div>Mengambil data pengguna dari database.</div></div></div>';
   await refreshAccessState();
 }
 renderPage();
 window.scrollTo({top:0,behavior:'smooth'});
};
changeWorkspace=function(v){if(!['system_admin','board'].includes(profile.role))return;workspace=v;current='dashboard';renderPage()}

function scoreKpiRow(k){
 const target=Number(k.target_value||0), actual=(k.actual_value===null||k.actual_value===undefined)?null:Number(k.actual_value);
 if(actual===null||Number.isNaN(actual)) return null;
 const dir=String(k.direction||'HIGHER_BETTER');
 if(dir==='LOWER_BETTER'){
   if(actual<=target) return 100;
   return target>0?Math.max(0,Math.min(100,(target/actual)*100)):0;
 }
 if(dir==='ZERO_BETTER') return actual===0?100:0;
 return target>0?Math.max(0,Math.min(100,(actual/target)*100)):0;
}
function myKpiScore(){
 const rows=state?.my_kpis||[];
 let weighted=0,totalW=0;
 rows.forEach(k=>{const s=scoreKpiRow(k);if(s!==null){const w=Number(k.weight||0);weighted+=s*w;totalW+=w}});
 return totalW?weighted/totalW:null;
}
function positionPurpose(){
 const p=state?.my_position;
 if(!p)return '';
 return p.purpose_id||'';
}
function myResponsibilities(){
 const p=state?.my_position;
 const responsibilities=Array.isArray(p?.responsibilities)?p.responsibilities:[];
 if(!p){
   return `<div class="card section"><div class="sectionTitle"><h3>Position Not Assigned</h3>${helper('','Akun sudah aktif, tetapi System Admin belum menetapkan Position Template.')}</div><div class="alert"><div class="alertIcon">!</div><div><b>Hubungi System Admin</b><p>Posisi menentukan jobdesk, KPI dan menu yang boleh Anda gunakan.</p></div></div></div>`;
 }
 return `<div class="card section"><div class="sectionTitle"><h3>My Responsibilities</h3>${helper('','Tanggung jawab utama berdasarkan Position Template.')}</div><div class="grid two">${responsibilities.map(x=>`<div class="alert"><div class="alertIcon">✓</div><div><b>${esc(x)}</b></div></div>`).join('')}</div></div>`;
}
function myKpiTable(){
 const rows=(state?.my_kpis||[]).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
 if(!rows.length)return empty('KPI belum tersedia','System Admin perlu menetapkan Position Template atau KPI bulan ini belum dibuat.');
 return `<div class="tableWrap"><table class="table"><thead><tr><th>KPI</th><th>WEIGHT</th><th>TARGET</th><th>ACTUAL</th><th>SCORE</th><th>ACTION</th></tr></thead><tbody>${rows.map(k=>{
   const s=scoreKpiRow(k);
   return `<tr><td><b>${esc(k.name_en)}</b>${helper('',k.name_id||'')}</td><td>${Number(k.weight||0)}%</td><td>${esc(k.target_value)} ${esc(k.target_unit||'')}</td><td>${k.actual_value===null||k.actual_value===undefined?'—':esc(k.actual_value)} ${esc(k.target_unit||'')}</td><td>${s===null?'—':s.toFixed(1)+'%'}</td><td><button class="btn ghost" onclick="updateMyKpi('${k.id}')">Update Actual</button></td></tr>`;
 }).join('')}</tbody></table></div>`;
}
function myTaskList(){
 const rows=(state?.my_tasks||[]).filter(x=>x.status!=='DONE').sort((a,b)=>String(a.due_date||'9999').localeCompare(String(b.due_date||'9999')));
 if(!rows.length)return empty('No Active Task','Belum ada tugas aktif.',`<button class="btn primary" onclick="openMyTaskForm()">+ New Task</button>`);
 return `<div class="alertList">${rows.slice(0,8).map(t=>`<div class="alert"><div class="alertIcon">${t.priority==='CRITICAL'?'🔴':t.priority==='HIGH'?'🟠':'✓'}</div><div style="flex:1"><b>${esc(t.title)}</b><p>${esc(t.description||'')} ${t.due_date?'· Due '+fmtDate(t.due_date):''}</p></div><button class="btn success" onclick="completeMyTask('${t.id}')">Done</button></div>`).join('')}</div>`;
}
function quickActionsForPosition(){
 const mods=new Set(state?.my_position?.default_modules||[]);
 const arr=[];
 if(mods.has('opportunities'))arr.push(`<button class="btn primary" onclick="openOpportunityForm()">+ Opportunity</button>`);
 if(mods.has('projects'))arr.push(`<button class="btn ghost" onclick="openProjectForm()">+ Project</button>`);
 if(mods.has('requests'))arr.push(`<button class="btn ghost" onclick="openRequestForm()">+ Request</button>`);
 if(mods.has('finance'))arr.push(`<button class="btn ghost" onclick="openFinanceForm()">+ Finance Entry</button>`);
 arr.push(`<button class="btn ghost" onclick="openMyTaskForm()">+ My Task</button>`);
 return arr.join('');
}
function personalWorkspace(){
 const p=state?.my_position;
 const score=myKpiScore();
 const openTasks=(state?.my_tasks||[]).filter(x=>x.status!=='DONE').length;
 const unread=countUnread();
 const posTitle=p?(p.title_en||p.title_id||p.code):'Position belum ditetapkan';
 const dept=p?.department||profile.department||'—';
 return pageHead(
   'My Workspace',
   'Ruang kerja pribadi berdasarkan jobdesk, KPI dan akses yang diberikan.',
   quickActionsForPosition()
 )+
 `<div class="card section"><div style="display:flex;justify-content:space-between;gap:18px;align-items:flex-start;flex-wrap:wrap"><div><div class="eyebrow">${esc(units[profile.unit_code]?.name||profile.unit_code)} · ${esc(dept)}</div><h2 style="margin:6px 0">${esc(posTitle)}</h2><div class="desc">${esc(positionPurpose()||'Position Template belum lengkap.')}</div></div><div class="tag">${esc(roles[profile.role]||profile.role)}</div></div></div>`+
 `<div class="grid kpis">${kpi('Monthly KPI Score','Nilai KPI bulan berjalan',score===null?'—':score.toFixed(1)+'%','Auto + Verified')}${kpi('Open Tasks','Tugas yang belum selesai',String(openTasks),'My Work')}${kpi('Unread Notification','Notifikasi yang belum dibaca',String(unread),'Action & Info')}${kpi('Position Stage','Status posisi dalam struktur',esc(p?.seat_stage||'UNASSIGNED'),'Structure')}</div>`+
 myResponsibilities()+
 `<div class="grid two section"><div class="card"><div class="sectionTitle"><h3>My Tasks</h3>${helper('','Tugas yang menjadi tanggung jawab Anda.')}</div>${myTaskList()}</div><div class="card"><div class="sectionTitle"><h3>My Access</h3>${helper('','Modul yang boleh Anda akses berdasarkan Position Template.')}</div><div class="alertList">${(p?.default_modules||[]).map(m=>`<div class="alert"><div class="alertIcon">✓</div><div><b>${esc(m)}</b></div></div>`).join('')||'<div class="helper">Belum ada Position Template.</div>'}</div></div></div>`+
 `<div class="card section"><div class="sectionTitle"><h3>My KPI — Current Month</h3>${helper('','KPI personal. Pada fase awal Actual dapat diperbarui manual; berikutnya akan ditarik otomatis dari aktivitas operasional.')}</div>${myKpiTable()}</div>`;
}

dashboard=function(){
 const globalBoard=profile.role==='system_admin'||(profile.role==='board'&&profile.unit_code==='HOLDING');
 if(CLOUD&&!globalBoard)return personalWorkspace();
 return _localDashboard();
}

accessPage=function(){
 if(!CLOUD)return _localAccessPage();
 if(profile.role!=='system_admin')return pageHead('Access Denied','Menu ini hanya untuk System Admin.')+empty('No Permission','Anda tidak memiliki kewenangan mengelola user.');

 const pending=state.access_requests||[];
 const active=(state.profiles||[]).filter(x=>x.status==='APPROVED');

 const editableRoleOptions=(selected='')=>Object.entries(roles)
   .filter(([k])=>k!=='system_admin')
   .map(([k,v])=>`<option value="${k}" ${selected===k?'selected':''}>${esc(v)}${k==='board'?' (HOLDING only)':''}</option>`)
   .join('');

 const pendingHtml=pending.length?pending.map(a=>`
   <div class="alert" style="align-items:flex-end">
     <div class="alertIcon">👤</div>
     <div style="flex:1">
       <b>${esc(a.name)}</b>
       <p>${esc(a.email)} · Claims ${esc(a.claimed_unit||'—')} · ${esc(a.position||'—')}</p>
       <div class="formGrid" style="margin-top:10px">
         <div class="field">
           <label>FINAL BUSINESS UNIT</label>
           <select id="unit_${a.id}">${selectOptions(units,a.claimed_unit||'TAJAMA')}</select>
         </div>
         <div class="field">
           <label>FINAL ROLE</label>
           <select id="role_${a.id}">${editableRoleOptions('admin')}</select>
         </div>
       </div>
     </div>
     <div>
       <button class="btn success" onclick="approveAccess('${a.id}')">Approve</button>
       <button class="btn danger" onclick="rejectAccess('${a.id}')">Reject</button>
     </div>
   </div>`).join(''):empty('No Pending User','Belum ada akun yang menunggu approval.');

 const activeHtml=active.length?`
   <div class="tableWrap">
     <table class="table">
       <thead><tr><th>USER</th><th>BUSINESS UNIT</th><th>ROLE</th><th>POSITION TEMPLATE</th><th>STATUS</th><th>ACTION</th></tr></thead>
       <tbody>
       ${active.map(u=>{
         const locked=u.role==='system_admin';
         return `<tr>
           <td><b>${esc(u.full_name)}</b><div class="helper">${esc(u.email)}</div></td>
           <td>${locked?esc(u.unit_code||'—'):`<select class="select" id="edit_unit_${u.user_id}" onchange="syncActivePosition('${u.user_id}')">${selectOptions(units,u.unit_code||'TAJAMA')}</select>`}</td>
           <td>${locked?esc(roles[u.role]||u.role):`<select class="select" id="edit_role_${u.user_id}">${editableRoleOptions(u.role||'admin')}</select>`}</td>
           <td>${locked?'System Admin':`<select class="select" id="edit_position_${u.user_id}">${positionOptions(u.unit_code||'TAJAMA',(state.user_positions||[]).find(x=>x.user_id===u.user_id&&x.active!==false)?.position_code||'')}</select>`}</td>
           <td>${status(u.status)}</td>
           <td>${locked?'<span class="tag">Locked</span>':`<button class="btn primary" onclick="updateActiveUser('${u.user_id}')">Save Access</button> <button class="btn danger" onclick="suspendActiveUser('${u.user_id}')">Suspend</button>`}</td>
         </tr>`;
       }).join('')}
       </tbody>
     </table>
   </div>`:empty('No Active User','Belum ada pengguna aktif selain akun pertama.');

 return pageHead(
   'Users & Access',
   'System Admin memeriksa pendaftaran, menetapkan Business Unit dan Role, serta dapat memperbaiki akses pengguna yang sudah terlanjur di-approve.',
   `<button class="btn primary" onclick="refreshUsersAccess()">Refresh Requests</button>`
 )+
 `<div class="card section">
   <div class="sectionTitle"><h3>Pending Access Requests</h3>${helper('','Permintaan akun yang menunggu keputusan Admin.')}</div>
   ${pendingHtml}
 </div>
 <div class="card section">
   <div class="sectionTitle"><h3>Active Users & Access Control</h3>${helper('','Ubah Business Unit atau Role jika sebelumnya salah memilih. Perubahan berlaku setelah user refresh/login ulang.')}</div>
   ${activeHtml}
 </div>
 <div class="card section">
   <div class="sectionTitle"><h3>TAJAMA Position Catalogue</h3>${helper('','Struktur target tetap ada walaupun seat belum terisi. INITIAL_7 = formasi awal; TARGET/FUTURE = struktur tujuan.')}</div>
   <div class="tableWrap"><table class="table"><thead><tr><th>POSITION</th><th>DEPARTMENT</th><th>STAGE</th><th>DEFAULT ROLE</th><th>SEAT</th></tr></thead><tbody>${(state.position_catalog||[]).filter(p=>p.unit_code==='TAJAMA').sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)).map(p=>{const n=(state.user_positions||[]).filter(x=>x.position_code===p.code&&x.active!==false).length;return `<tr><td><b>${esc(p.title_en)}</b>${helper('',p.title_id||'')}</td><td>${esc(p.department||'')}</td><td>${status(p.seat_stage)}</td><td>${esc(roles[p.default_role]||p.default_role||'—')}</td><td>${n?'<span class="tag green">FILLED '+n+'</span>':'<span class="tag amber">VACANT</span>'}</td></tr>`}).join('')}</tbody></table></div>
 </div>
 <div class="card section">
   <div class="sectionTitle"><h3>Access Rule</h3>${helper('','Board hanya boleh digunakan untuk akun HOLDING. Business Unit memakai Head BU / Manager / Finance / Admin / Operational / Read Only.')}</div>
   <div class="alertList">
     <div class="alert"><div class="alertIcon">1</div><div><b>System Admin</b><p>Akses tertinggi untuk pengaturan user dan sistem. Tidak dapat diubah lewat tabel ini.</p></div></div>
     <div class="alert"><div class="alertIcon">2</div><div><b>Board</b><p>Khusus MAW Group / HOLDING. Tidak digunakan untuk TAJAMA, Natara, DAARP, AZETTA, dan BU lainnya.</p></div></div>
     <div class="alert"><div class="alertIcon">3</div><div><b>Business Unit Roles</b><p>Gunakan Head BU, Manager, Finance, Admin, Operational Staff, atau Read Only sesuai tanggung jawab.</p></div></div>
   </div>
 </div>`;
}

window.refreshUsersAccess=async function(){
 await refreshAccessState();
 renderPage();
 toast('Users & Access diperbarui');
};

approveAccess=async function(id){
 if(!CLOUD)return _localApproveAccess?.(id);
 const unit=document.getElementById(`unit_${id}`)?.value||'TAJAMA',role=document.getElementById(`role_${id}`)?.value||'read_only';
 const {error}=await sb.rpc('approve_user_access',{target_user:id,final_unit:unit,final_role:role});
 if(error)return toast(error.message);
 await loadCloudState();renderPage();toast('User approved');
}
rejectAccess=async function(id){
 if(!CLOUD)return _localRejectAccess?.(id);
 const {error}=await sb.rpc('reject_user_access',{target_user:id});
 if(error)return toast(error.message);
 await loadCloudState();renderPage();toast('User rejected');
}

window.updateActiveUser=async function(id){
 if(!CLOUD || profile.role!=='system_admin') return toast('System Admin only');
 const unit=document.getElementById(`edit_unit_${id}`)?.value;
 const role=document.getElementById(`edit_role_${id}`)?.value;
 const positionCode=document.getElementById(`edit_position_${id}`)?.value||'';
 if(!unit||!role) return toast('Unit dan Role wajib dipilih');
 const {error}=await sb.rpc('update_user_access',{target_user:id,final_unit:unit,final_role:role});
 if(error) return toast(error.message);
 if(positionCode){
   const {error:posErr}=await sb.rpc('assign_user_position',{target_user:id,target_position:positionCode});
   if(posErr) return toast('Access tersimpan, tetapi Position gagal: '+posErr.message);
 }
 await loadCloudState();
 renderPage();
 toast('Access + Position updated · user perlu refresh/login ulang');
};

window.suspendActiveUser=async function(id){
 if(!CLOUD || profile.role!=='system_admin') return toast('System Admin only');
 if(!confirm('Suspend akses user ini? User tidak dapat mengakses data sampai diaktifkan kembali.')) return;
 const {error}=await sb.rpc('suspend_user_access',{target_user:id});
 if(error) return toast(error.message);
 await loadCloudState();
 renderPage();
 toast('User access suspended');
};


function openMyTaskForm(){
 modal('New Task','Buat tugas pribadi yang dapat dipantau dari My Workspace.',
 `<div class="formGrid">
   <div class="field" style="grid-column:1/-1"><label>TASK TITLE${helper('','Nama pekerjaan')}</label><input id="mt_title"></div>
   <div class="field" style="grid-column:1/-1"><label>DESCRIPTION${helper('','Penjelasan singkat')}</label><input id="mt_desc"></div>
   <div class="field"><label>PRIORITY</label><select id="mt_priority"><option>NORMAL</option><option>HIGH</option><option>CRITICAL</option></select></div>
   <div class="field"><label>DUE DATE</label><input id="mt_due" type="date"></div>
 </div>`,
 `<button class="btn ghost" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveMyTask()">Save Task</button>`);
}
window.saveMyTask=async function(){
 if(!CLOUD)return toast('Task membutuhkan Connected Mode');
 const title=formVal('mt_title'); if(!title)return toast('Task title wajib diisi');
 try{
   const x=await cloudInsert('work_items',{
     unit_code:profile.unit_code,
     department:state?.my_position?.department||null,
     assigned_to:profile.user_id,
     title,
     description:formVal('mt_desc'),
     priority:formVal('mt_priority')||'NORMAL',
     status:'OPEN',
     due_date:formVal('mt_due')||null,
     source_type:'SELF',
     created_by:profile.user_id
   });
   await cloudAudit('CREATE','WORK_ITEM',x.id,title);
   await refreshAfterCloud('Task saved');
 }catch(e){toast(e.message)}
};
window.completeMyTask=async function(id){
 if(!CLOUD)return;
 const {error}=await sb.from('work_items').update({status:'DONE',completed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',id);
 if(error)return toast(error.message);
 await loadCloudState();renderPage();toast('Task completed');
};
window.updateMyKpi=async function(id){
 if(!CLOUD)return;
 const row=(state?.my_kpis||[]).find(x=>x.id===id); if(!row)return;
 const v=prompt(`${row.name_en}\nTarget: ${row.target_value} ${row.target_unit||''}\nMasukkan Actual:`,row.actual_value??'');
 if(v===null)return;
 const actual=Number(v); if(Number.isNaN(actual))return toast('Actual harus berupa angka');
 const notes=prompt('Catatan singkat (opsional):',row.notes||'')||'';
 const {error}=await sb.from('kpi_monthly').update({actual_value:actual,notes,updated_at:new Date().toISOString(),status:'SUBMITTED'}).eq('id',id);
 if(error)return toast(error.message);
 await loadCloudState();renderPage();toast('KPI actual updated');
};

function positionOptions(unit,selected=''){
 const rows=(state?.position_catalog||[]).filter(p=>p.unit_code===unit&&p.active!==false).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
 return `<option value="">— No Position Assigned —</option>`+rows.map(p=>`<option value="${esc(p.code)}" ${selected===p.code?'selected':''}>${esc(p.title_en)} · ${esc(p.seat_stage)}</option>`).join('');
}
window.syncActivePosition=async function(userId){
 const unit=document.getElementById(`edit_unit_${userId}`)?.value||'TAJAMA';
 const sel=document.getElementById(`edit_position_${userId}`);
 if(sel) sel.innerHTML=positionOptions(unit,sel.value);
};

async function cloudInsert(table,payload){const {data,error}=await sb.from(table).insert(payload).select().single();if(error)throw error;return data}
async function refreshAfterCloud(msg){await loadCloudState();closeModal();renderPage();toast(msg)}
async function cloudNotify(to_unit,title,body,priority='INFO',object_type='',object_id=null){const {error}=await sb.from('notifications').insert({to_unit,title,body,priority,object_type,object_id,email_status:'QUEUED'});if(error)console.warn('notification',error.message)}
async function cloudAudit(action,object_type,object_id,detail){const {error}=await sb.from('audit_logs').insert({user_id:cloudSession.user.id,unit_code:profile.unit_code,action,object_type,object_id:String(object_id||''),detail});if(error)console.warn('audit',error.message)}

saveProject=async function(){if(!CLOUD)return _localSaveProject();const code=formVal('p_code'),name=formVal('p_name');if(!code||!name)return toast('Project code dan name wajib diisi');try{const x=await cloudInsert('projects',{code,name,owner_unit:formVal('p_owner'),origin:formVal('p_origin'),location:formVal('p_location'),value:Number(formVal('p_value')||0),status:'ACTIVE',created_by:cloudSession.user.id});await cloudAudit('CREATE','PROJECT',x.id,`${code} · ${name}`);await refreshAfterCloud('Project saved')}catch(e){toast(e.message)}}
saveOpportunity=async function(){if(!CLOUD)return _localSaveOpportunity();const title=formVal('o_title');if(!title)return toast('Opportunity title wajib diisi');try{const x=await cloudInsert('opportunities',{source_unit:formVal('o_source'),owner_unit:formVal('o_owner'),title,project_id:formVal('o_project')||null,value:Number(formVal('o_value')||0),confidence:formVal('o_conf'),status:'SIGNAL',created_by:cloudSession.user.id});await cloudNotify(x.owner_unit,'New Opportunity',`${x.source_unit} mengirim peluang: ${title}`,'ACTION REQUIRED','OPPORTUNITY',x.id);await cloudAudit('CREATE','OPPORTUNITY',x.id,`${title} · ${x.source_unit} → ${x.owner_unit}`);await refreshAfterCloud('Opportunity created')}catch(e){toast(e.message)}}
saveRequest=async function(){if(!CLOUD)return _localSaveRequest();const title=formVal('r_title');if(!title)return toast('Request title wajib diisi');try{const x=await cloudInsert('requests',{from_unit:formVal('r_from'),to_unit:formVal('r_to'),request_type:formVal('r_type'),title,project_id:formVal('r_project')||null,due_date:formVal('r_due')||null,priority:'NORMAL',status:'NEW',created_by:cloudSession.user.id});await cloudNotify(x.to_unit,'New Request',`${x.from_unit} mengirim ${x.request_type}: ${title}`,'ACTION REQUIRED','REQUEST',x.id);await cloudAudit('CREATE','REQUEST',x.id,`${x.from_unit} → ${x.to_unit}: ${title}`);await refreshAfterCloud('Request sent')}catch(e){toast(e.message)}}
saveFinance=async function(){if(!CLOUD)return _localSaveFinance();const amount=Number(formVal('f_amount')||0),desc=formVal('f_desc');if(!amount||!desc)return toast('Amount dan description wajib diisi');try{const x=await cloudInsert('finance_entries',{unit_code:formVal('f_unit'),entry_type:formVal('f_type'),source_type:formVal('f_source'),amount,description:desc,transaction_date:formVal('f_date'),created_by:cloudSession.user.id});await cloudAudit('CREATE','FINANCE',x.id,`${x.unit_code} ${x.entry_type} ${money(amount)}`);await refreshAfterCloud('Finance entry saved')}catch(e){toast(e.message)}}
saveObligation=async function(){if(!CLOUD)return _localSaveObligation();const original=Number(formVal('ob_original')||0),paid=Number(formVal('ob_paid')||0);if(!original)return toast('Original value wajib diisi');try{const x=await cloudInsert('obligations',{unit_code:formVal('ob_unit'),obligation_type:formVal('ob_type'),counterparty:formVal('ob_counter'),original_value:original,paid_value:paid,monthly_installment:Number(formVal('ob_monthly')||0),created_by:cloudSession.user.id});await cloudAudit('CREATE','OBLIGATION',x.id,`${x.unit_code} ${x.obligation_type} ${money(x.outstanding)}`);await refreshAfterCloud('Obligation saved')}catch(e){toast(e.message)}}
saveIntercompany=async function(){if(!CLOUD)return _localSaveIntercompany();const v=Number(formVal('ic_value')||0),d=formVal('ic_desc');if(!v||!d)return toast('Value dan description wajib diisi');try{const x=await cloudInsert('intercompany_transactions',{buyer_unit:formVal('ic_buyer'),seller_unit:formVal('ic_seller'),description:d,value:v,status:'OPEN',created_by:cloudSession.user.id});await cloudNotify(x.seller_unit,'New Intercompany Transaction',`${x.buyer_unit} membuat transaksi: ${d}`,'IMPORTANT','INTERCOMPANY',x.id);await cloudAudit('CREATE','INTERCOMPANY',x.id,`${x.buyer_unit} → ${x.seller_unit} ${money(v)}`);await refreshAfterCloud('Transaction saved')}catch(e){toast(e.message)}}
savePayment=async function(){if(!CLOUD)return _localSavePayment();const v=Number(formVal('pay_amount')||0),d=formVal('pay_desc'),u=formVal('pay_unit');if(!v||!d)return toast('Amount dan description wajib diisi');try{const x=await cloudInsert('payment_requests',{unit_code:u,amount:v,description:d,status:'PENDING',requested_by:cloudSession.user.id});await cloudNotify(u,'Payment Approval Required',`${d} · ${money(v)} menunggu Finance ${u}`,'ACTION REQUIRED','PAYMENT',x.id);await cloudAudit('CREATE','PAYMENT',x.id,`${u} payment request ${money(v)}`);await refreshAfterCloud('Payment request submitted')}catch(e){toast(e.message)}}
saveWorker=async function(){if(!CLOUD)return _localSaveWorker();const n=formVal('w_name'),s=formVal('w_skill');if(!n||!s)return toast('Name dan skill wajib diisi');try{const x=await cloudInsert('workers',{name:n,primary_skill:s,skill_level:formVal('w_level'),status:formVal('w_status'),created_by:cloudSession.user.id});await cloudAudit('CREATE','WORKER',x.id,`${n} · ${s}`);await refreshAfterCloud('Worker saved')}catch(e){toast(e.message)}}
approvePayment=async function(id){if(!CLOUD)return _localApprovePayment(id);try{const {error}=await sb.from('payment_requests').update({status:'APPROVED',approved_by:cloudSession.user.id,approved_at:new Date().toISOString()}).eq('id',id);if(error)throw error;await cloudAudit('APPROVE','PAYMENT',id,'Payment approved');await loadCloudState();renderPage();toast('Payment approved')}catch(e){toast(e.message)}}
markRead=async function(id){if(!CLOUD)return _localMarkRead(id);await sb.from('notifications').update({is_read:true}).eq('id',id);notifOpen=false;await loadCloudState();render()}

render=async function(){
 if(CLOUD){await bootCloud();return}
 loadLocal();if(!state){document.getElementById('app').innerHTML=startScreen();return}document.getElementById('app').innerHTML=shell();renderNav();renderPage();
}

if(CLOUD){sb.auth.onAuthStateChange(()=>{setTimeout(()=>bootCloud(),0)});bootCloud();}else{render();}
