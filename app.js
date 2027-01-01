'use strict';
{
/* ---------- الحقول. req = نسك بيطلبه حسب الأدلة المنشورة ---------- */
const FIELDS = [
  {id:'email', label:'الإيميل', req:1, acct:1, ltr:1, max:100, type:'email', bad:v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)?'':'الإيميل ناقص، تأكدي من @ والنقطة'},
  {id:'pw', label:'كلمة السر', req:1, acct:1, ltr:1, max:64, secret:1, bad:v=>v.length>=8&&/[A-Za-z]/.test(v)&&/\d/.test(v)&&/[^A-Za-z0-9]/.test(v)?'':'لازم 8 خانات أو أكثر، فيها حروف وأرقام ورموز'},
  {id:'nameAr', label:'الاسم الكامل بالعربي', req:1, max:80},
  {id:'nameEn', label:'الاسم بالإنجليزي زي الجواز', req:1, ltr:1, max:80, up:1, hint:'حرف بحرف زي ما هو مكتوب بالجواز', bad:v=>/^[A-Z][A-Z '\-]+$/.test(v)?'':'اكتبيه بحروف إنجليزية زي الجواز'},
  {id:'sex', label:'الجنس', req:1, opts:['أنثى','ذكر'], hint:'مواعيد الروضة للنساء غير مواعيد الرجال'},
  {id:'dob', label:'تاريخ الميلاد', req:1, date:1},
  {id:'nat', label:'الجنسية', req:1, max:40, hint:'زي ما هي بالجواز'},
  {id:'pass', label:'رقم الجواز', req:1, ltr:1, up:1, max:20, bad:v=>/^[A-Z0-9]{5,20}$/.test(v)?'':'رقم الجواز حروف إنجليزية وأرقام بس، بدون فراغات'},
  {id:'visa', label:'رقم التأشيرة', req:1, ltr:1, up:1, max:20, bad:v=>/^[A-Z0-9]{5,20}$/.test(v)?'':'رقم التأشيرة أرقام بس، بدون فراغات'},
  {id:'phone', label:'رقم الجوال مع مقدمة الدولة', req:1, ltr:1, max:20, type:'tel', ph:'+970…', hint:'رمز نسك بيوصل SMS على هالرقم، فلازم يكون مع المعتمر أو ابنه', bad:v=>/^\+\d{9,15}$/.test(v)?'':'ابدأ الرقم بـ + ومقدمة الدولة'},
  {id:'passExp', label:'تاريخ انتهاء الجواز', date:1, hint:'مش لنسك، بس عشان ننتبه إذا قرّب ينتهي'},
  {id:'wa', label:'واتساب المعتمر أو ابنه', ltr:1, max:20, type:'tel', ph:'+970…', hint:'إذا غير رقم الجوال اللي فوق', bad:v=>/^\+\d{9,15}$/.test(v)?'':'ابدأ الرقم بـ + ومقدمة الدولة'},
  {id:'hotel', label:'الفندق بمكة أو المدينة', max:120},
  {id:'arrive', label:'تاريخ الوصول', date:1},
  {id:'with', label:'مسافر مع مين؟', max:80, hint:'اسم صاحب الحساب إذا رح ينضاف كمرافق'}
];
const REQ = FIELDS.filter(f=>f.req), GUEST = FIELDS.filter(f=>!f.acct), GREQ = GUEST.filter(f=>f.req);
const BOOK = [['no','ما صار حجز'],['ok','تم الحجز'],['stuck','علّق'],['cancel','ملغي']];
const TAGS = {miss:'ناقصه بيانات',ready:'جاهز للحجز',stuck:'علّق',ok:'تم الحجز',cancel:'ملغي'};
const CUR = ['₪','$','د.أ'];

/* ---------- تخزين على هالجهاز بس ---------- */
const KEY='umrah-office.v1';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(36).padStart(2,'0')).join('');
const person=d=>({id:uid(),d,x:[],book:'no',at:'',ud:'',ut:'',rd:'',rt:'',due:'',fee:'',paid:'',cur:'₪',note:''});
const fixed=s=>({...s,people:(Array.isArray(s?.people)?s.people:[]).map(p=>({...person({}),...p,book:p.book||(p.umra==='ok'&&p.rawda==='ok'?'ok':p.umra==='stuck'||p.rawda==='stuck'?'stuck':'no')}))});
const first=()=>({office:'',wa:'',people:[person({nameAr:'مروة محمود غمري'})]});
const stored=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch{return null}};
let S=null, canStore=true, K=null, salt='', until=0; // K = مفتاح القفل، بالذاكرة وبـ IndexedDB لمدة IDLE
const IDLE=30*60e3, ITER=600000;
const framed=(()=>{try{return self!==top}catch{return true}})();
const online=/^https?:$/.test(location.protocol)&&!framed&&!!crypto.subtle; // الرابط بيشتغل بس على موقع منشور

/* ---------- القفل: البيانات مشفّرة على الجهاز بكلمة سر المكتب ---------- */
const put=v=>{try{localStorage.setItem(KEY,JSON.stringify(v));canStore=true}catch{canStore=false}};
const keyOf=async(pw,sl,iter=ITER)=>crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:un64(sl),iterations:iter},await crypto.subtle.importKey('raw',new TextEncoder().encode(pw.normalize('NFKC')),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const wrap=async()=>{const iv=crypto.getRandomValues(new Uint8Array(12)),sl=salt;return {v:2,salt:sl,iter:ITER,iv:b64(iv),ct:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},K,new TextEncoder().encode(JSON.stringify(S))))}};
const unwrap=async(e,k)=>fixed(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(e.iv)},k,un64(e.ct)))));
let dirty=false,busy=Promise.resolve();
const save=()=>{if(!online)return put(S);dirty=true;return busy=busy.then(async()=>{if(!dirty||!K||!S)return;dirty=false;put(await wrap())}).catch(()=>{canStore=false})};
const idb=(mode,fn)=>new Promise(ok=>{try{const o=indexedDB.open('umrah-office',1);o.onupgradeneeded=()=>o.result.createObjectStore('k');o.onerror=()=>ok(null);
  o.onsuccess=()=>{const db=o.result,t=db.transaction('k',mode),q=fn(t.objectStore('k'));t.oncomplete=()=>{db.close();ok(q.result)};t.onerror=()=>{db.close();ok(null)}}}catch{ok(null)}});
const touch=()=>{until=Date.now()+IDLE;return idb('readwrite',o=>o.put({K,salt,until},'s'))};
const lock=async()=>{await busy;S=K=null;until=0;await idb('readwrite',o=>o.delete('s'));route()};
const resume=async()=>{const e=stored(),c=await idb('readonly',o=>o.get('s'));if(e?.v!==2||!c)return;
  if(c.until<Date.now()||c.salt!==e.salt)return void await idb('readwrite',o=>o.delete('s'));
  try{S=await unwrap(e,c.K);K=c.K;salt=c.salt;await touch()}catch{}};
const setPass=async pw=>{await busy;const sl=b64(crypto.getRandomValues(new Uint8Array(16))),k=await keyOf(pw,sl);K=k;salt=sl;await save();await touch()};

/* ---------- أدوات ---------- */
const latin=s=>s.replace(/[٠-٩]/g,c=>c.charCodeAt(0)-0x660).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-0x6f0);
const clean=(f,v)=>{if(f.secret)return String(v??'').trim().slice(0,f.max);v=latin(String(v??'')).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim().slice(0,f.max||40);
  if(f.up)v=v.toUpperCase(); if(f.type==='tel')v=v.replace(/[^\d+]/g,'').replace(/^00/,'+'); return v};
const cleanAll=o=>Object.fromEntries(GUEST.map(f=>[f.id,clean(f,o?.[f.id])]).filter(x=>x[1]));
const toDate=v=>{const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v||'');if(!m)return null;const d=new Date(+m[3],m[2]-1,+m[1]);return d.getMonth()===m[2]-1&&d.getDate()===+m[1]&&+m[3]>1900?d:null};
const problem=(f,v)=>{if(!v)return f.req?'هاي المعلومة لازمة':'';
  if(f.date){const d=toDate(v);if(!d)return 'اكتبه يوم/شهر/سنة، مثل 05/09/1950';if(f.id==='dob'&&d>new Date())return 'تاريخ الميلاد لازم يكون بالماضي'}
  if(f.opts&&!f.opts.includes(v))return 'اختار من القائمة';
  return f.bad?f.bad(v):''};
const missing=p=>REQ.filter(f=>problem(f,p.d[f.id]));
const state=p=>p.book!=='no'?p.book:missing(p).length?'miss':'ready';
const money=v=>{const n=parseFloat(latin(String(v??'')).replace(/٫/g,'.').replace(/[^\d.]/g,''));return n>0?Math.round(n*100)/100:0};
const when=(d,t)=>{const [y,m,a]=d.split('-').map(Number),x=new Date(y,m-1,a);let o=`يوم ${x.toLocaleDateString('ar',{weekday:'long'})} ${a}/${m}/${y}`;if(t){const [h,n]=t.split(':');o+=` الساعة ${h%12||12}:${n} ${h<12?'صباحاً':'مساءً'}`}return o};
const bookMsg=p=>['السلام عليكم ورحمة الله','تم الحجز على نسك باسم '+name(p)+':',p.ud&&'العمرة: '+when(p.ud,p.ut),p.rd&&'الروضة: '+when(p.rd,p.rt),p.at.trim()&&'رقم الحجز: '+p.at.trim(),'الرجاء الالتزام بالموعد. تقبّل الله.'].filter(Boolean).join('\n');
const left=p=>Math.max(0,Math.round((money(p.due)-money(p.paid))*100)/100);
const passWarn=p=>{const d=toDate(p.d.passExp);if(!d)return '';const now=new Date(),six=new Date();six.setMonth(six.getMonth()+6);
  return d<now?'الجواز منتهي.':d<six?'الجواز بينتهي خلال أقل من 6 شهور.':''};
const name=p=>p.d.nameAr||p.d.nameEn||'بدون اسم';
let tt;
const toast=(msg,act,fn)=>{const t=$('#toast');t.textContent=msg;if(act){const b=document.createElement('button');b.textContent=act;b.onclick=()=>{t.hidden=true;fn()};t.append(b)}t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,act?8000:2500)};
const copy=async(v,ok)=>{try{await navigator.clipboard.writeText(v);toast(ok)}catch{toast('ما زبط النسخ. اضغطي مطوّل على النص وانسخيه')}};

/* ---------- تشفير رابط التعبئة: بيفتحه بس الجهاز اللي عمل الرابط ---------- */
const b64=b=>{let s='';for(const x of new Uint8Array(b))s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const EC={name:'ECDH',namedCurve:'P-256'};
const aes=(pub,priv,use)=>crypto.subtle.deriveKey({name:'ECDH',public:pub},priv,{name:'AES-GCM',length:256},false,[use]);
const ensureKey=async()=>{if(S.priv)return;const k=await crypto.subtle.generateKey(EC,true,['deriveKey']);
  const priv=await crypto.subtle.exportKey('jwk',k.privateKey),pub=b64(await crypto.subtle.exportKey('raw',k.publicKey));
  if(!S.priv){S.priv=priv;S.pub=pub;save()}};
const seal=async(pub,obj)=>{const e=await crypto.subtle.generateKey(EC,true,['deriveKey']),iv=crypto.getRandomValues(new Uint8Array(12));
  const k=await aes(await crypto.subtle.importKey('raw',un64(pub),EC,false,[]),e.privateKey,'encrypt');
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(obj)));
  return [b64(await crypto.subtle.exportKey('raw',e.publicKey)),b64(iv),b64(ct)].join('.')};
const open=async s=>{const [e,iv,ct]=s.split('.').map(un64);
  const k=await aes(await crypto.subtle.importKey('raw',e,EC,false,[]),await crypto.subtle.importKey('jwk',S.priv,EC,false,['deriveKey']),'decrypt');
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},k,ct)))};
const base=()=>location.href.split('#')[0];

/* ---------- النموذج ---------- */
const formHTML=(d,btn)=>`<form id="pf" novalidate autocomplete="off">${GUEST.map((f,i)=>{
  const v=esc(d[f.id]),a=`id="f-${f.id}" name="${f.id}" aria-describedby="h-${f.id} e-${f.id}"`;
  return `${i===GREQ.length?'<h2>إذا معروف</h2>':''}<label for="f-${f.id}">${f.label}</label>${f.hint?`<span class="hint" id="h-${f.id}">${f.hint}</span>`:''}${
  f.opts?`<select ${a}><option value="">اختار</option>${f.opts.map(o=>`<option${o===d[f.id]?' selected':''}>${o}</option>`).join('')}</select>`
  :`<input ${a} value="${v}" maxlength="${f.max||10}" ${f.ltr||f.date?'class="ltr"':''} ${f.date?'inputmode="numeric" placeholder="يوم/شهر/سنة" data-date':f.type?`type="${f.type}"`:''} ${f.ph?`placeholder="${f.ph}"`:''} ${f.up?'autocapitalize="characters" spellcheck="false"':''}>`}<div class="err" id="e-${f.id}"></div>`}).join('')}
  <div class="row"><button class="main">${btn}</button></div></form>`;
const slashes=e=>{const n=latin(e.target.value).replace(/\/{2,}/g,'/');if(n!==e.target.value)e.target.value=n;if(e.inputType==='deleteContentBackward')return;
  if(/^\d{2}$|^\d{2}\/\d{2}$/.test(n))e.target.value=n+'/';else if(/^\d{8}$/.test(n))e.target.value=n.replace(/(..)(..)(....)/,'$1/$2/$3')};
const showErr=(f,msg)=>{$('#e-'+f.id).textContent=msg;$('#f-'+f.id).setAttribute('aria-invalid',!!msg)};
const bindForm=done=>{const fm=$('#pf');
  fm.addEventListener('input',e=>{if('date' in e.target.dataset)slashes(e)});
  fm.addEventListener('submit',e=>{e.preventDefault();const d=cleanAll(Object.fromEntries(new FormData(fm)));let first;
    for(const f of GUEST){const msg=problem(f,d[f.id]||'');showErr(f,msg);if(msg&&!first)first=f}
    if(first)return $('#f-'+first.id).focus();done(d)})};

/* ---------- الشاشات ---------- */
const head=(h,p,back)=>{$('#top').innerHTML=`${back?`<a class="back" href="#${back}">رجوع</a>`:''}<h1 tabindex="-1">${esc(h)}</h1>${p?`<p>${esc(p)}</p>`:''}`};
const M=h=>{$('#main').innerHTML=h};
const on=(s,fn)=>document.querySelectorAll(s).forEach(x=>x.addEventListener('click',()=>fn(x)));
let filter='all',q='';
const payTag=p=>!money(p.due)?'':left(p)?`<small>باقي ${left(p)} ${esc(p.cur)}</small>`:'<small class="paidt">مدفوع</small>';
const dots=p=>{const m=missing(p);return `<div class="dots" aria-label="${REQ.length-m.length} من ${REQ.length} معلومات جاهزة">${REQ.map(f=>`<i class="${m.includes(f)?'':'on'}"></i>`).join('')}<span>${m.length?`باقي ${m.length}`:'كامل'}</span></div>`};

function list(){
  const n=s=>S.people.filter(p=>state(p)===s).length;if(filter!=='all'&&!n(filter))filter='all';
  const owe=CUR.map(c=>[S.people.filter(p=>p.cur===c&&p.book!=='cancel').reduce((a,p)=>a+left(p),0),c]).filter(x=>x[0]).map(([v,c])=>`${Math.round(v*100)/100} ${c}`).join(' و ');
  head('المعتمرين',S.people.length?`تم الحجز لـ ${n('ok')} من ${S.people.length}${owe?`. باقي تحصيله ${owe}`:''}`:'');
  M(`${canStore?'':'<p class="note stuck">المتصفح مانع الحفظ. اللي بتكتبيه رح يروح لما تسكّري الصفحة.</p>'}
  ${online?'':'<p class="note miss">نسخة تجربة بدون قفل. لا تحطي فيها بيانات حقيقية، واستعملي الموقع النهائي للشغل.</p>'}
  <div class="row"><a class="btn main" href="#new">بطاقة جديدة</a>${S.people.length?'<a class="btn" href="#sheet">ورقة الحجز</a>':''}</div>
  ${S.people.length?`<input id="q" type="search" aria-label="بحث" placeholder="ابحثي بالاسم أو الجواز أو الجوال" value="${esc(q)}">
  <div class="chips">${['all',...Object.keys(TAGS)].filter(s=>s==='all'||n(s)).map(s=>`<button data-s="${s}" aria-pressed="${filter===s}">${s==='all'?'الكل':TAGS[s]} ${s==='all'?S.people.length:n(s)}</button>`).join('')}</div><ul class="list" id="ls"></ul>`
  :'<p>ما في حدا لسا. أضيفي أول معتمر، أو ابعتي رابط التعبئة لأهله.</p>'}${online?`<div class="row"><a class="btn" href="#safe">القفل والنسخة الاحتياطية</a></div><p class="dim">${S.bk?`آخر نسخة احتياطية: ${new Date(S.bk).toLocaleDateString('en-GB')}`:'ما في نسخة احتياطية لسا. إذا ضاع الجوال بتضيع البيانات.'}</p>`:''}`);
  const draw=()=>{const k=latin(q.trim()).toLowerCase(),r=S.people.filter(p=>(filter==='all'||state(p)===filter)&&(!k||[p.d.nameAr,p.d.nameEn,p.d.pass,p.d.phone,p.d.with].join(' ').toLowerCase().includes(k)));
    $('#ls').innerHTML=r.map(p=>`<li><a href="#p-${esc(p.id)}"><b>${esc(name(p))}</b><span class="tag ${state(p)}">${TAGS[state(p)]}</span>${dots(p)}${payTag(p)}${p.note||passWarn(p)?`<small style="grid-column:1/-1">${esc([passWarn(p),p.note].filter(Boolean).join(' '))}</small>`:''}</a></li>`).join('')||'<li><p style="padding-top:16px">ما في حدا هون.</p></li>'};
  if($('#ls')){draw();$('#q').oninput=e=>{q=e.target.value;draw()};on('.chips button',b=>{filter=b.dataset.s;document.querySelectorAll('.chips button').forEach(x=>x.setAttribute('aria-pressed',x===b));draw()})}
}
const cp='<button type="button" class="cp">نسخ</button>';
function card(p){ // بطاقة وحدة: كل إشي بينحفظ وإنتِ بتكتبي، وزر «حفظ» بيراجع وبيرجّعك للقائمة
  const fresh=!p;if(fresh)p=person({});
  const keep=()=>{if(fresh&&!S.people.includes(p))S.people.push(p);save()};
  head(fresh?'بطاقة جديدة':name(p),'','list');
  $('#top').insertAdjacentHTML('beforeend','<div id="bar"><span id="dt"></span><button id="sv">حفظ</button></div>');
  const fld=f=>{const v=esc(p.d[f.id]),a=`id="f-${f.id}" data-f="${f.id}" aria-describedby="e-${f.id}"`;
    return `<div class="f"><label for="f-${f.id}">${f.req?'<i class="dot"></i>':''}${f.label}</label><div class="in">${f.opts?`<select ${a}><option value="">اختاري</option>${f.opts.map(o=>`<option${o===p.d[f.id]?' selected':''}>${o}</option>`).join('')}</select>`
    :`<input ${a} value="${v}" maxlength="${f.max||10}" autocomplete="off" class="${f.ltr||f.date?'ltr':''} ${f.secret?'sec':''}" ${f.date?'inputmode="numeric" placeholder="يوم/شهر/سنة" data-date':f.type?`type="${f.type}"`:''} ${f.ph?`placeholder="${f.ph}"`:''} ${f.ltr?'spellcheck="false" autocapitalize="off"':''}>`}${cp}</div>${f.secret?'<div class="mini"><button type="button" id="eye">إظهار</button><button type="button" id="gen">اعمليلي كلمة سر</button></div>':''}<div class="err" id="e-${f.id}"></div></div>`};
  M(`<p id="pw6" class="note stuck" hidden></p>
  <h2>حساب نسك</h2><p class="dim">الإيميل وكلمة السر اللي عملتيهم لهالمعتمر.</p>${FIELDS.filter(f=>f.acct).map(fld).join('')}
  <h2>البيانات الضرورية</h2>${GREQ.map(fld).join('')}
  <h2>خانات إضافية</h2>${GUEST.filter(f=>!f.req).map(fld).join('')}<div id="xs"></div><button type="button" class="wide" id="ax">إضافة خانة</button>
  <h2>حالة الحجز</h2><div class="seg" id="bk">${BOOK.map(([v,t])=>`<button type="button" data-v="${v}" aria-pressed="${p.book===v}">${t}</button>`).join('')}</div>
  ${[['u','العمرة'],['r','الروضة']].map(([k,l])=>`<div class="pay"><div><label for="${k}d">يوم ${l}</label><input type="date" id="${k}d" value="${esc(p[k+'d'])}"></div><div><label for="${k}t">الساعة</label><input type="time" id="${k}t" value="${esc(p[k+'t'])}"></div></div>`).join('')}
  <label for="at">رقم الحجز</label><div class="in"><input id="at" maxlength="80" value="${esc(p.at)}">${cp}</div>
  <div id="tell"></div>
  <h2>الدفع</h2><div class="pay"><div><label for="due">المبلغ اللي عليه</label><input id="due" class="ltr" inputmode="decimal" maxlength="10" value="${esc(p.due)}"></div><div><label for="cur">العملة</label><select id="cur">${CUR.map(c=>`<option${c===p.cur?' selected':''}>${c}</option>`).join('')}</select></div>
  <div><label for="paid">دفع لهلأ</label><input id="paid" class="ltr" inputmode="decimal" maxlength="10" value="${esc(p.paid)}"></div><div><label for="fee">عمولتك منه</label><input id="fee" class="ltr" inputmode="decimal" maxlength="10" value="${esc(p.fee)}"></div></div>
  <p id="lf" role="status"></p><button type="button" class="wide" id="full"></button>
  <label for="note">ملاحظة</label><textarea id="note" rows="2" maxlength="300" placeholder="مثلاً: الرمز ما وصل، نجرّب بكرا">${esc(p.note)}</textarea>
  <div class="row"><button class="danger" id="del">حذف البطاقة</button></div>`);
  const main=$('#main');
  const sync=()=>{const m=missing(p),w=passWarn(p);$('#dt').innerHTML=dots(p);REQ.forEach(f=>$(`label[for=f-${f.id}] .dot`).classList.toggle('on',!m.includes(f)));$('#pw6').textContent=w;$('#pw6').hidden=!w};
  const pay=()=>{const d=money(p.due),l=left(p),b=$('#full');$('#lf').textContent=d?(l?`باقي عليه ${l} ${p.cur} من ${d} ${p.cur}`:`دفع ${d} ${p.cur} كاملين`):'اكتبي المبلغ أول.';b.disabled=!d;b.className='wide '+(d&&!l?'done':'green');b.textContent=d&&!l?'مدفوع كامل. اضغطي للتراجع':'تم الدفع كامل'};
  const tell=()=>{const ph=p.d.wa||p.d.phone||'',ok=/^\+\d{9,15}$/.test(ph),day=p.ud||p.rd;
    $('#tell').innerHTML=p.book!=='ok'?'':!day?'<p class="dim">حطي يوم العمرة أو الروضة، وبتطلعلك رسالة واتساب جاهزة للمعتمر.</p>':`<p class="note ok msg">${esc(bookMsg(p))}</p><div class="row">${ok?`<a class="btn green" id="send" target="_blank" rel="noopener" href="https://wa.me/${ph.slice(1)}?text=${encodeURIComponent(bookMsg(p))}">ابعتيها للمعتمر على واتساب</a>`:'<p class="err">رقم الجوال ناقص أو مش صحيح.</p>'}<button type="button" id="cm">نسخ الرسالة</button></div>`};
  const xs=()=>{$('#xs').innerHTML=p.x.map((x,i)=>`<div class="f"><label for="x-${i}">${esc(x.l)}</label><div class="in"><input id="x-${i}" data-x="${i}" maxlength="200" value="${esc(x.v)}">${cp}</div><div class="mini"><button type="button" data-rm="${i}">حذف الخانة</button></div></div>`).join('')};
  sync();pay();xs();tell();
  main.oninput=e=>{const t=e.target,k=t.dataset;
    if('date' in k)slashes(e);
    if(k.f){const f=FIELDS.find(x=>x.id===k.f),v=clean(f,t.value);if(v)p.d[f.id]=v;else delete p.d[f.id];if($('#e-'+f.id).textContent)showErr(f,v?problem(f,v):'');sync()}
    else if(k.x)p.x[k.x].v=t.value;
    else if(['due','paid','fee','cur','note','at','ud','ut','rd','rt'].includes(t.id)){p[t.id]=t.value;if(t.id==='paid'||t.id==='due')p.was='';pay()}
    else return;
    keep();tell()};
  main.onclick=e=>{const b=e.target.closest('button');if(!b)return;
    if(b.className==='cp'){const i=b.parentNode.querySelector('input,select'),f=i.dataset.f&&FIELDS.find(x=>x.id===i.dataset.f),v=f?clean(f,i.value):i.value.trim();v?copy(v,'انتسخ. الصقيها بنسك'):toast('الخانة فاضية')}
    else if(b.dataset.v){p.book=b.dataset.v;keep();tell();document.querySelectorAll('#bk button').forEach(x=>x.setAttribute('aria-pressed',x===b))}
    else if(b.dataset.rm){const i=+b.dataset.rm,[o]=p.x.splice(i,1);keep();xs();toast(`انحذفت خانة ${o.l}`,'تراجع',()=>{p.x.splice(i,0,o);save();if($('#xs'))xs()})}
    else if(b.id==='cm')copy(bookMsg(p),'انتسخت الرسالة')
    else if(b.id==='eye'){const on=$('#f-pw').classList.toggle('sec');b.textContent=on?'إظهار':'إخفاء'}
    else if(b.id==='gen'){const mk=()=>{const c='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789',r=crypto.getRandomValues(new Uint32Array(10));return Array.from(r,n=>c[n%c.length]).join('')+'@'+r[0]%10};
      const old=p.d.pw;let v;do v=mk();while(problem(FIELDS.find(f=>f.secret),v));const put=x=>{if(x)p.d.pw=x;else delete p.d.pw;keep();if($('#f-pw')){$('#f-pw').value=x||'';sync()}};
      put(v);showErr(FIELDS.find(f=>f.secret),'');$('#f-pw').classList.remove('sec');$('#eye').textContent='إخفاء';if(old)toast('تغيّرت كلمة السر','تراجع',()=>put(old))}
    else if(b.id==='ax'&&!$('#nl')){b.insertAdjacentHTML('beforebegin','<form id="nx"><label for="nl">اسم الخانة</label><div class="in"><input id="nl" maxlength="40" placeholder="مثلاً: رقم الغرفة"><button class="main">إضافة</button></div></form>');$('#nl').focus();
      $('#nx').onsubmit=ev=>{ev.preventDefault();const l=$('#nl').value.trim();if(!l)return;p.x.push({l,v:''});keep();$('#nx').remove();xs();$('#x-'+(p.x.length-1)).focus()}}
    else if(b.id==='full'){if(left(p)){p.was=p.paid||'0';p.paid=String(money(p.due))}else{p.paid=p.was&&p.was!=='0'?p.was:'';p.was=''}$('#paid').value=p.paid;keep();pay()}
    else if(b.id==='del'){const i=S.people.indexOf(p);if(i<0)return go('list');S.people.splice(i,1);save();go('list');toast(`انحذفت بطاقة ${name(p)}`,'تراجع',()=>{S.people.splice(i,0,p);save();route()})}};
  $('#sv').onclick=()=>{let first;for(const f of FIELDS){const v=p.d[f.id]||'',m=v?problem(f,v):'';showErr(f,m);if(m&&!first)first=f}
    if(!p.d.nameAr&&!p.d.nameEn){first=FIELDS.find(f=>f.id==='nameAr');showErr(first,'اكتبي الاسم على الأقل')}
    if(first){$('#f-'+first.id).focus();return toast('في خانة بدها تصليح')}
    keep();const m=missing(p).length;go('list');toast(canStore?(m?`انحفظت. باقي ${m} خانات فاضية`:'انحفظت، وكل البيانات كاملة'):'المتصفح مانع الحفظ')};
}
const pwBox=(id,l,h='')=>`<label for="${id}">${l}</label>${h?`<span class="hint">${h}</span>`:''}<input id="${id}" type="password" class="ltr" maxlength="100" autocomplete="${id==='p1'||id==='p2'?'new':'current'}-password">`;
const newPass=btn=>`<form id="np">${pwBox('p1','كلمة سر للتطبيق','8 خانات أو أكثر. مش كلمة سر نسك، هاي للتطبيق نفسه.')}${pwBox('p2','اكتبيها مرة تانية')}<div class="err" id="pe" role="alert"></div><div class="row"><button class="main">${btn}</button></div></form>`;
const bindPass=done=>{$('#np').onsubmit=async e=>{e.preventDefault();const a=$('#p1').value,m=a.length<8?'لازم 8 خانات أو أكثر':a!==$('#p2').value?'الكلمتين مش زي بعض':'';$('#pe').textContent=m;if(m)return;
  const b=e.submitter||$('#np button');b.disabled=true;await done(a)}};
function gate(){ // أول مرة: اختيار كلمة سر. بعدها: فتح القفل
  $('#tabs').hidden=true;const e=stored();
  if(e?.v!==2){head('اختاري كلمة سر','بتقفل كل بيانات المعتمرين على هالجهاز');
    M(`<p class="note miss">احفظيها بمكان آمن. إذا نسيتيها ما حدا بيقدر يرجّع البيانات، ولا حتى إحنا.</p>${newPass('قفل وابدئي')}`);
    bindPass(async a=>{S=e&&Array.isArray(e.people)?fixed(e):first();await setPass(a);route()});return}
  head('مقفول','اكتبي كلمة سر التطبيق');
  M(`<form id="un">${pwBox('pw0','كلمة السر')}<div class="err" id="pe" role="alert"></div><div class="row"><button class="main">فتح</button></div></form><details><summary>نسيت كلمة السر</summary><p>ما في طريقة نرجّعها. بتقدري تمسحي كل إشي على هالجهاز وتبلّشي من جديد.</p><button class="danger" id="wipe">مسح كل البيانات</button></details>`);
  $('#pw0').focus();
  $('#un').onsubmit=async ev=>{ev.preventDefault();const b=$('#un button');b.disabled=true;try{const k=await keyOf($('#pw0').value,e.salt,e.iter);S=await unwrap(e,k);K=k;salt=e.salt;await touch();route()}catch{$('#pe').textContent='كلمة السر غلط';b.disabled=false;$('#pw0').select()}};
  $('#wipe').onclick=ev=>{const b=ev.target;if(!b.dataset.y){b.dataset.y=1;b.textContent='أكيد؟ اضغطي مرة تانية للمسح النهائي';return}localStorage.removeItem(KEY);route()};
}
function safe(){
  head('القفل والنسخة الاحتياطية','','list');
  M(`<h2>القفل</h2><p>بيقفل لحاله بعد نص ساعة بدون استعمال. إذا بدك تعطي الجوال لحدا، اقفليه بإيدك.</p><div class="row"><button class="main" id="lk0">قفل هلأ</button></div>
  <h2>نسخة احتياطية</h2><p>ملف مشفّر بنفس كلمة السر. نزّليه كل كم يوم واحفظيه برّا الجوال. وبتقدري تفتحيه على اللابتوب.</p><div class="row"><button id="dl">تنزيل نسخة</button></div>
  <h2>استرجاع نسخة</h2><p>بيضيف المعتمرين اللي بالملف ومش عندك. ما بيمسح ولا بيغيّر الموجود.</p><form id="rs"><label for="rf">ملف النسخة</label><input id="rf" type="file" accept=".json,application/json">${pwBox('rp','كلمة السر وقت عمل النسخة')}<div class="err" id="re" role="alert"></div><div class="row"><button>استرجاع</button></div></form>
  <h2>تغيير كلمة السر</h2>${newPass('تغيير')}`);
  $('#lk0').onclick=lock;
  $('#dl').onclick=async()=>{S.bk=Date.now();await save();const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(await wrap())],{type:'application/json'})),d=new Date();a.href=u;a.download=`umrah-backup-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(u),60e3);toast('نزلت النسخة على الجهاز')};
  $('#rs').onsubmit=async e=>{e.preventDefault();const f=$('#rf').files[0];if(!f)return $('#re').textContent='اختاري الملف أول';
    try{const x=JSON.parse(await f.text());if(x.v!==2||!(x.iter>0&&x.iter<=5e6))throw 0;const o=await unwrap(x,await keyOf($('#rp').value,x.salt,x.iter));
      if(S.people.length===1&&Object.keys(S.people[0].d).length===1)S.people=[];
      const have=new Set(S.people.map(p=>p.id)),n=o.people.filter(p=>!have.has(p.id));S.people.push(...n);if(!S.priv&&o.priv){S.priv=o.priv;S.pub=o.pub}S.office||=o.office;S.wa||=o.wa;
      await save();go('list');toast(`انضاف ${n.length} من النسخة`)}catch{$('#re').textContent='الملف مش صحيح أو كلمة السر غلط'}};
  bindPass(async a=>{await setPass(a);go('list');toast('تغيّرت كلمة السر')});
}
function sheet(){
  const r=S.people.filter(p=>p.book!=='ok'&&p.book!=='cancel');
  head('ورقة الحجز','افتحيها على الكمبيوتر أو اطبعيها، وخلّي نسك لحاله على الجوال','list');
  M(`${framed?'':'<div class="row noprint"><button class="main" id="pr">طباعة</button></div>'}${r.map(p=>`<section class="sheet"><h2>${esc(name(p))}</h2><dl>${REQ.filter(f=>f.id!=='nameAr'&&!f.secret).concat(FIELDS.filter(f=>['hotel','arrive','with'].includes(f.id)&&p.d[f.id])).map(f=>`<div><dt>${f.label}</dt><dd>${p.d[f.id]?`<bdi${f.ltr||f.date?'':' style="direction:rtl"'}>${esc(p.d[f.id])}</bdi>`:'<span class="blank">ناقص</span>'}</dd></div>`).join('')}${p.x.filter(x=>x.v).map(x=>`<div><dt>${esc(x.l)}</dt><dd>${esc(x.v)}</dd></div>`).join('')}</dl></section>`).join('')||'<p>ما ضل حدا ناطر حجز.</p>'}<p class="dim">الورقة فيها أرقام جوازات، وكلمات السر مش فيها. مزّقيها بعد ما تخلصوا.</p>`);
  if($('#pr'))$('#pr').onclick=()=>print();
}
function link(){
  head('رابط التعبئة','المعتمر أو ابنه بيعبّي، وإنتِ بتوصلك جاهزة');
  M(`${online?`<form id="lf" novalidate><label for="o">اسم المكتب</label><span class="hint">بيظهر للمعتمر فوق النموذج</span><input id="o" maxlength="60" value="${esc(S.office)}">
  <label for="wa">رقم الواتساب تبعك مع مقدمة الدولة</label><span class="hint">عليه بتوصلك البيانات</span><input id="wa" class="ltr" type="tel" maxlength="20" placeholder="+970…" value="${esc(S.wa)}"><div class="err" id="we"></div>
  <div class="row"><button class="main">اعملي الرابط</button></div></form><div id="out"></div>`
  :'<p class="note ready">هاي نسخة للتجربة. الرابط اللي بينبعت للناس بيشتغل بعد ما ننشر الموقع. لهلأ، جرّبي النموذج من هون.</p>'}
  <div class="row"><a class="btn${online?'':' main'}" href="#try">شوفي النموذج زي ما بيشوفه المعتمر</a></div>
  <h2>كيف بيمشي</h2><ol class="steps"><li>بتبعتي الرابط للمعتمر أو ابنه.</li><li>بيعبّي البيانات، وإذا في غلط أو نقص النموذج بيحكيله.</li><li>بيكبس «ابعتها على واتساب»، فبتوصلك رسالة فيها رابط.</li><li>بتكبسي على الرابط، وبينضاف المعتمر عندك.</li></ol>
  <p class="dim">افتحي الرابط اللي بيوصلك من نفس الجوال ونفس المتصفح اللي عملتِ فيه رابط التعبئة. البيانات مشفّرة وما بتفتح على جهاز تاني.</p>`);
  const out=async()=>{await ensureKey();const u=`${base()}#f=${b64(new TextEncoder().encode(JSON.stringify({o:S.office,w:S.wa,k:S.pub})))}`;
    const msg=`السلام عليكم، عبّوا بيانات المعتمر من هالرابط. جهّزوا الجواز والتأشيرة جنبكم:\n${u}`;
    $('#out').innerHTML=`<div class="link" id="lk">${esc(u)}</div><div class="row"><a class="btn main" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">ابعتيه على واتساب</a><button id="cp">نسخ الرابط</button></div>`;
    $('#cp').onclick=()=>copy(u,'انتسخ الرابط')};
  if(online){$('#lf').onsubmit=e=>{e.preventDefault();const f=FIELDS.find(x=>x.id==='phone'),w=clean(f,$('#wa').value),b=w?f.bad(w):'لازم رقمك عشان توصلك البيانات';$('#we').textContent=b;if(b)return $('#wa').focus();S.wa=w;S.office=$('#o').value.trim();save();out()};if(S.wa)out()}
}
function intake(cfg){ // cfg=null: تجربة من داخل التطبيق
  document.body.dataset.guest=cfg?'1':'';
  head(cfg?.o||S.office||'بيانات المعتمر','عبّي البيانات من الجواز والتأشيرة. بتاخد كم دقيقة.',cfg?'':'link');
  M(`<p class="note ready">ما رح نطلب منك كلمة سر ولا رمز نسك. الرمز بيضل معك.</p>${formHTML({},cfg?'جاهز، كمّل':'جرّبي الإرسال')}`);
  bindForm(async d=>{
    if(!cfg){add(d);return}
    try{const u=`${base()}#r=${await seal(cfg.k,d)}`;
    head('باقي خطوة وحدة','كبسة وحدة وبتوصل البيانات للمكتب');
    M(`<div class="row"><a class="btn main" target="_blank" rel="noopener" href="https://wa.me/${cfg.w.slice(1)}?text=${encodeURIComponent(`بيانات ${d.nameAr} جاهزة:\n${u}`)}">ابعتها على واتساب</a></div>
    <p>رح يفتح واتساب والرسالة مكتوبة. اكبس إرسال. البيانات جواها مشفّرة، وما بيفتحها غير المكتب.</p>
    <div class="row"><button id="again">تعبئة شخص تاني</button></div>`);scrollTo(0,0);
    $('#again').onclick=()=>{intake(cfg);scrollTo(0,0)}}
    catch{toast('الرابط ناقص. اطلب من المكتب يبعته مرة تانية')}
  });
}
function add(d){ // نفس الجواز = تحديث، مش شخص مكرر
  const old=d.pass&&S.people.find(p=>p.d.pass===d.pass)||S.people.find(p=>!p.d.pass&&p.d.nameAr===d.nameAr);
  let p=old;if(old)old.d={...old.d,...d};else{p=person(d);S.people.push(p)}
  save();go('p-'+p.id);toast(old?'تحدّثت بياناته':'انضاف للقائمة');
}
async function receive(s){
  head('وصلتك بيانات','','list');
  try{const d=cleanAll(await open(s));if(!d.nameAr)throw 0;
    const old=S.people.some(p=>p.d.pass===d.pass);
    M(`<div class="data">${GUEST.filter(f=>d[f.id]).map(f=>`<p><span class="dim">${f.label}</span><br><b><bdi${f.ltr||f.date?'':' style="direction:rtl"'}>${esc(d[f.id])}</bdi></b></p>`).join('')}</div><div class="row"><button class="main" id="ad">${old?'تحديث بياناته':'إضافة للقائمة'}</button><a class="btn" href="#list">تجاهل</a></div>`);
    $('#ad').onclick=()=>add(d)}
  catch{M('<p class="note stuck">ما قدرنا نفتح هالبيانات على هالجهاز.</p><p>افتحي الرسالة من نفس الجوال ونفس المتصفح اللي عملتِ فيه رابط التعبئة. إذا مسحتِ بيانات المتصفح، اعملي رابط جديد واطلبي يعبّوه مرة تانية.</p>')}
}
const A=(u,t)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
function needs(){
  head('شو بيطلب نسك','جهّزي هدول قبل ما تفتحي التطبيق');
  M(`<h2>لازم يكون معك لكل معتمر</h2><ul class="plain">${REQ.filter(f=>!f.secret).map(f=>`<li>${f.label}</li>`).join('')}<li>كلمة سر لحساب نسك: 8 خانات أو أكثر، فيها حروف وأرقام ورموز</li></ul>
  <h2>بيعطيها المعتمر وقت التسجيل</h2><ul class="plain"><li>الرمز اللي بيوصل SMS على جواله. لازم الجوال يكون جنبه ومفتوح.</li></ul>
  <h2>ممكن يطلبها، مش أكيد</h2><ul class="plain"><li>صورة الجواز</li><li>اسم الفندق أو رقم حجزه</li><li>تذكرة الطيران ذهاب وإياب</li><li>إثبات تطعيم السحايا</li></ul><p class="dim">هدول انذكروا بدليل واحد من الأدلة، مش بكلها. إذا طلع إشي تاني على الشاشة، صوّريه وبنضيفه هون.</p>
  <h2>خطوات فتح الحساب</h2><ol class="steps"><li>اختاري «زائر»، مش «مقيم».</li><li>عبّي بيانات المعتمر من بطاقته، بزر «نسخ» جنب كل خانة.</li><li>المعتمر بيعطي الرمز اللي وصله.</li><li>لما تطلع «فعّل البصمة ورمز الدخول»، <b>اكبسي «تخطي»</b>. هيك ما بتنربط بصمتك بحساب غيرك.</li><li>من الرئيسية: «العمرة» للتصريح، و«الروضة» لحجز الروضة.</li><li>سجّلي خروج قبل ما تبلّشي باللي بعده.</li></ol>
  <h2>إذا عيلة مع بعض</h2><p>واحد بيفتح حساب، والباقي بينضافوا «مرافقين». لكل مرافق بيطلب: رقم الجواز، الجنسية، تاريخ الميلاد، ومدينة الوصول. جرّبيها على عيلة وحدة أول، لأن الأدلة مش متفقة إذا كل مرافق لازمه حساب.</p>
  <h2>انتبهي</h2><p>${A('https://umrah.nusuk.sa/TermsOfUse','شروط نسك عمرة')} بتمنع مشاركة الحساب مع حدا تاني. قبل ما تشتغلوا على عدد كبير، خلّوا وكيلكم السعودي يأكدلكم كتابياً إنه مسموح المكتب يدير حسابات المعتمرين.</p>
  <p class="dim">المصادر: ${A('https://gulfnews.com/living-in-uae/ask-us/how-to-get-an-umrah-permit-via-the-nusuk-app-1.500029500','Gulf News')}، ${A('https://halalbooking.com/en/umrah/plan/nusuk','HalalBooking')}، ${A('https://blog.wego.com/nusuk-app/','Wego')}. هاي أدلة منشورة، مش من نسك نفسه. آخر مراجعة 1/1/2027.</p>`);
}

/* ---------- التنقل ---------- */
const go=h=>{if(location.hash==='#'+h)route();else location.hash=h};
function route(){
  const h=decodeURIComponent(location.hash.slice(1)),by=id=>S.people.find(p=>p.id===id);let tab='list',p;
  document.body.dataset.guest='';$('#tabs').hidden=false;$('#main').oninput=$('#main').onclick=null;
  if(h.startsWith('f=')){$('#tabs').hidden=true;try{const c=JSON.parse(new TextDecoder().decode(un64(h.slice(2))));if(!/^\+\d{9,15}$/.test(c.w)||!c.k||!crypto.subtle)throw 0;intake({o:String(c.o||'').slice(0,60),w:c.w,k:String(c.k)})}catch{head('الرابط ناقص');M('<p>اطلب من المكتب يبعتلك الرابط مرة تانية، وافتحه كامل.</p>')}return}
  if(!S)return gate();
  if(h.startsWith('r=')){history.replaceState(null,'',base()+'#in');receive(h.slice(2))}
  else if(h==='new')card();
  else if(h==='link'){tab='link';link()}
  else if(h==='try'){tab='link';intake(null)}
  else if(h==='safe'&&online){safe()}
  else if(h==='needs'){tab='needs';needs()}
  else if(h==='sheet')sheet();
  else if(h.startsWith('p-')&&(p=by(h.slice(2))))card(p);
  else list();
  $('#tabs').innerHTML=[['list','المعتمرين'],['link','رابط التعبئة'],['needs','شو بيطلب نسك']].map(([k,t])=>`<a href="#${k}"${k===tab?' aria-current="page"':''}>${t}</a>`).join('');
  scrollTo(0,0);
}
addEventListener('hashchange',()=>{route();$('#top h1')?.focus({preventScroll:true})});
if(online){
  // تبويب تاني حفظ: منقرا آخر نسخة عشان ما نمسح شغله
  addEventListener('storage',async e=>{if(e.key!==KEY||!S)return;const x=stored();if(x?.v!==2||x.salt!==salt){S=K=null;return route()}try{S=await unwrap(x,K);route()}catch{}});
  let seen=0;for(const ev of ['pointerdown','keydown'])addEventListener(ev,()=>{if(S&&Date.now()-seen>6e4){seen=Date.now();if(Date.now()<until)touch()}},true);
  const late=()=>{if(S&&Date.now()>until)lock()};setInterval(late,3e4);document.addEventListener('visibilitychange',late);
  (location.hash.startsWith('#f=')?Promise.resolve():resume()).then(route);
}else{const e=stored();S=e&&Array.isArray(e.people)?fixed(e):first();save();route()}
}
