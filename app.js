'use strict';
{
/* ---------- الحقول. req = نسك بيطلبه حسب الأدلة المنشورة ---------- */
const FIELDS = [
  {id:'nameAr', label:'الاسم الكامل بالعربي', req:1, max:80},
  {id:'nameEn', label:'الاسم بالإنجليزي زي الجواز', req:1, ltr:1, max:80, up:1, hint:'حرف بحرف زي ما هو مكتوب بالجواز', bad:v=>/^[A-Z][A-Z '\-]+$/.test(v)?'':'اكتبيه بحروف إنجليزية زي الجواز'},
  {id:'sex', label:'الجنس', req:1, opts:['أنثى','ذكر'], hint:'مواعيد الروضة للنساء غير مواعيد الرجال'},
  {id:'dob', label:'تاريخ الميلاد', req:1, date:1},
  {id:'nat', label:'الجنسية', req:1, max:40, hint:'زي ما هي بالجواز'},
  {id:'pass', label:'رقم الجواز', req:1, ltr:1, up:1, max:20, bad:v=>/^[A-Z0-9]{5,20}$/.test(v)?'':'رقم الجواز حروف إنجليزية وأرقام بس، بدون فراغات'},
  {id:'visa', label:'رقم التأشيرة', req:1, ltr:1, up:1, max:20, bad:v=>/^[A-Z0-9]{5,20}$/.test(v)?'':'رقم التأشيرة أرقام بس، بدون فراغات'},
  {id:'phone', label:'رقم الجوال مع مقدمة الدولة', req:1, ltr:1, max:20, type:'tel', ph:'+970…', hint:'رمز نسك بيوصل SMS على هالرقم، فلازم يكون مع المعتمر أو ابنه', bad:v=>/^\+\d{9,15}$/.test(v)?'':'ابدأ الرقم بـ + ومقدمة الدولة'},
  {id:'email', label:'الإيميل', req:1, ltr:1, max:100, type:'email', hint:'لحساب نسك، إيميل لكل حساب', bad:v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)?'':'الإيميل ناقص، تأكد من @ والنقطة'},
  {id:'passExp', label:'تاريخ انتهاء الجواز', date:1, hint:'مش لنسك، بس عشان ننتبه إذا قرّب ينتهي'},
  {id:'hotel', label:'الفندق بمكة أو المدينة', max:120},
  {id:'arrive', label:'تاريخ الوصول', date:1},
  {id:'with', label:'مسافر مع مين؟', max:80, hint:'اسم صاحب الحساب إذا رح ينضاف كمرافق'}
];
const REQ = FIELDS.filter(f=>f.req);
const PERMITS = [['umra','تصريح العمرة'],['rawda','حجز الروضة']];
const TAGS = {miss:'ناقصه بيانات',ready:'جاهز للحجز',ok:'انحجز',stuck:'علّق'};

/* ---------- تخزين على هالجهاز بس ---------- */
const KEY='umrah-office.v1';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(36).padStart(2,'0')).join('');
const person=d=>({id:uid(),d,umra:'no',rawda:'no',note:''});
let S, canStore=true;
try{S=JSON.parse(localStorage.getItem(KEY))}catch{}
if(!S||!Array.isArray(S.people)) S={office:'',wa:'',people:[person({nameAr:'مروة محمود غمري'})]};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));canStore=true}catch{canStore=false}};
const framed=(()=>{try{return self!==top}catch{return true}})();
const online=/^https?:$/.test(location.protocol)&&!framed&&!!crypto.subtle; // الرابط بيشتغل بس على موقع منشور

/* ---------- أدوات ---------- */
const latin=s=>s.replace(/[٠-٩]/g,c=>c.charCodeAt(0)-0x660).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-0x6f0);
const clean=(f,v)=>{v=latin(String(v??'')).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim().slice(0,f.max||40);
  if(f.up)v=v.toUpperCase(); if(f.type==='tel')v=v.replace(/[^\d+]/g,'').replace(/^00/,'+'); return v};
const cleanAll=o=>Object.fromEntries(FIELDS.map(f=>[f.id,clean(f,o?.[f.id])]).filter(x=>x[1]));
const toDate=v=>{const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v||'');if(!m)return null;const d=new Date(+m[3],m[2]-1,+m[1]);return d.getMonth()===m[2]-1&&d.getDate()===+m[1]&&+m[3]>1900?d:null};
const problem=(f,v)=>{if(!v)return f.req?'هاي المعلومة لازمة':'';
  if(f.date){const d=toDate(v);if(!d)return 'اكتبه يوم/شهر/سنة، مثل 05/09/1950';if(f.id==='dob'&&d>new Date())return 'تاريخ الميلاد لازم يكون بالماضي'}
  if(f.opts&&!f.opts.includes(v))return 'اختار من القائمة';
  return f.bad?f.bad(v):''};
const missing=p=>REQ.filter(f=>problem(f,p.d[f.id]));
const state=p=>p.umra==='stuck'||p.rawda==='stuck'?'stuck':p.umra==='ok'&&p.rawda==='ok'?'ok':missing(p).length?'miss':'ready';
const tagText=p=>{const s=state(p);return s==='ready'&&p.umra==='ok'?'باقي الروضة':s==='ready'&&p.rawda==='ok'?'باقي العمرة':TAGS[s]};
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
const formHTML=(d,btn,all)=>`<form id="pf" novalidate autocomplete="off">${FIELDS.map((f,i)=>{
  const v=esc(d[f.id]),a=`id="f-${f.id}" name="${f.id}" aria-describedby="h-${f.id} e-${f.id}"`;
  return `${i===REQ.length?'<h2>إذا معروف</h2>':''}<label for="f-${f.id}">${f.label}</label>${f.hint?`<span class="hint" id="h-${f.id}">${f.hint}</span>`:''}${
  f.opts?`<select ${a}><option value="">اختار</option>${f.opts.map(o=>`<option${o===d[f.id]?' selected':''}>${o}</option>`).join('')}</select>`
  :`<input ${a} value="${v}" maxlength="${f.max||10}" ${f.ltr||f.date?'class="ltr"':''} ${f.date?'inputmode="numeric" placeholder="يوم/شهر/سنة" data-date':f.type?`type="${f.type}"`:''} ${f.ph?`placeholder="${f.ph}"`:''} ${f.up?'autocapitalize="characters" spellcheck="false"':''}>`}<div class="err" id="e-${f.id}"></div>`}).join('')}
  <div class="row"><button class="main">${btn}</button></div></form>`;
const bindForm=(strict,done)=>{const fm=$('#pf');
  const show=(f,msg)=>{$('#e-'+f.id).textContent=msg;$('#f-'+f.id).setAttribute('aria-invalid',!!msg)};
  fm.addEventListener('input',e=>{if('date' in e.target.dataset&&e.inputType!=='deleteContentBackward'){const n=latin(e.target.value).replace(/\/{2,}/g,'/');if(n!==e.target.value)e.target.value=n;if(/^\d{2}$|^\d{2}\/\d{2}$/.test(n))e.target.value=n+'/';else if(/^\d{8}$/.test(n))e.target.value=n.replace(/(..)(..)(....)/,'$1/$2/$3')}});
  fm.addEventListener('submit',e=>{e.preventDefault();const d=cleanAll(Object.fromEntries(new FormData(fm)));let first;
    for(const f of FIELDS){const v=d[f.id]||'';const msg=(v||strict)?problem(f,v):'';show(f,msg);if(msg&&!first)first=f}
    if(!strict&&!d.nameAr&&!d.nameEn){first=FIELDS[0];show(first,'اكتبي الاسم على الأقل')}
    if(first){$('#f-'+first.id).focus();return} done(d)})};

/* ---------- الشاشات ---------- */
const head=(h,p,back)=>{$('#top').innerHTML=`${back?`<a class="back" href="#${back}">رجوع</a>`:''}<h1 tabindex="-1">${esc(h)}</h1>${p?`<p>${esc(p)}</p>`:''}`};
const M=h=>{$('#main').innerHTML=h};
const on=(s,fn)=>document.querySelectorAll(s).forEach(x=>x.addEventListener('click',()=>fn(x)));
let filter='all',q='';
const dots=p=>{const m=missing(p);return `<div class="dots" aria-label="${REQ.length-m.length} من ${REQ.length} معلومات جاهزة">${REQ.map(f=>`<i class="${m.includes(f)?'':'on'}"></i>`).join('')}<span>${m.length?`باقي ${m.length}`:'كامل'}</span></div>`};

function list(){
  const n=s=>S.people.filter(p=>state(p)===s).length;
  head('المعتمرين',S.people.length?`${n('ok')} انحجزوا من ${S.people.length}`:'');
  M(`${canStore?'':'<p class="note stuck">المتصفح مانع الحفظ. اللي بتكتبيه رح يروح لما تسكّري الصفحة.</p>'}
  <div class="row"><a class="btn main" href="#new">إضافة معتمر</a>${S.people.length?'<a class="btn" href="#sheet">ورقة الحجز</a>':''}</div>
  ${S.people.length?`<input id="q" type="search" aria-label="بحث" placeholder="ابحثي بالاسم أو الجواز أو الجوال" value="${esc(q)}">
  <div class="chips">${['all','miss','ready','stuck','ok'].map(s=>`<button data-s="${s}" aria-pressed="${filter===s}">${s==='all'?'الكل':TAGS[s]} ${s==='all'?S.people.length:n(s)}</button>`).join('')}</div><ul class="list" id="ls"></ul>`
  :'<p>ما في حدا لسا. أضيفي أول معتمر، أو ابعتي رابط التعبئة لأهله.</p>'}`);
  const draw=()=>{const k=latin(q.trim()).toLowerCase(),r=S.people.filter(p=>(filter==='all'||state(p)===filter)&&(!k||[p.d.nameAr,p.d.nameEn,p.d.pass,p.d.phone,p.d.with].join(' ').toLowerCase().includes(k)));
    $('#ls').innerHTML=r.map(p=>`<li><a href="#p-${esc(p.id)}"><b>${esc(name(p))}</b><span class="tag ${state(p)}">${tagText(p)}</span>${dots(p)}${p.note||passWarn(p)?`<small style="grid-column:1/-1">${esc([passWarn(p),p.note].filter(Boolean).join(' '))}</small>`:''}</a></li>`).join('')||'<li><p style="padding-top:16px">ما في حدا هون.</p></li>'};
  if($('#ls')){draw();$('#q').oninput=e=>{q=e.target.value;draw()};on('.chips button',b=>{filter=b.dataset.s;document.querySelectorAll('.chips button').forEach(x=>x.setAttribute('aria-pressed',x===b));draw()})}
}
function card(p){
  const m=missing(p),w=passWarn(p);head(name(p),p.d.with?`مع ${p.d.with}`:'','list');
  M(`${w?`<p class="note stuck">${w}</p>`:''}
  ${m.length?`<div class="note miss"><b>نسك رح يطلب منك كمان ${m.length}:</b><ul>${m.map(f=>`<li>${f.label}</li>`).join('')}</ul></div>`:'<p class="note ok">كل اللي بيطلبه نسك جاهز.</p>'}
  <div class="row"><a class="btn main" href="#e-${esc(p.id)}">${m.length?'تعبئة الناقص':'تعديل البيانات'}</a></div>
  <h2>البيانات</h2><div class="data">${FIELDS.filter(f=>p.d[f.id]).map(f=>`<button data-f="${f.id}"><span>${f.label}</span><b><bdi${f.ltr||f.date?'':' style="direction:rtl"'}>${esc(p.d[f.id])}</bdi></b><em>نسخ</em></button>`).join('')}</div>
  <h2>الحجز على نسك</h2>${PERMITS.map(([k,l])=>`<fieldset><legend>${l}</legend><div class="seg" data-k="${k}">${[['no','لسا'],['ok','انحجز'],['stuck','علّق']].map(([v,t])=>`<button data-v="${v}" aria-pressed="${p[k]===v}">${t}</button>`).join('')}</div>
  <label for="w-${k}"><span class="hint">الموعد، إذا انحجز</span></label><input id="w-${k}" maxlength="60" placeholder="اليوم والساعة" value="${esc(p[k+'At'])}"></fieldset>`).join('')}
  <label for="note">ملاحظة</label><textarea id="note" rows="2" maxlength="300" placeholder="مثلاً: الرمز ما وصل، نجرّب بكرا">${esc(p.note)}</textarea>
  <div class="row"><button class="danger" id="del">حذف المعتمر</button></div>`);
  on('.data button',b=>copy(p.d[b.dataset.f],'انتسخ'));
  on('.seg button',b=>{const k=b.parentNode.dataset.k;p[k]=b.dataset.v;save();b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));toast('انحفظت الحالة')});
  for(const [k] of PERMITS)$('#w-'+k).oninput=e=>{p[k+'At']=e.target.value;save()};
  $('#note').oninput=e=>{p.note=e.target.value;save()};
  $('#del').onclick=()=>{const i=S.people.indexOf(p);S.people.splice(i,1);save();go('list');toast(`انحذف ${name(p)}`,'تراجع',()=>{S.people.splice(i,0,p);save();route()})};
}
function edit(p){
  head(p?'تعديل البيانات':'معتمر جديد',p?name(p):'اكتبي اللي معك، والباقي بتكمّليه بعدين',p?'p-'+p.id:'list');
  M(formHTML(p?.d||{},'حفظ'));
  bindForm(false,d=>{if(p)p.d=d;else{p=person(d);S.people.push(p)}save();go('p-'+p.id);toast('انحفظ')});
}
function sheet(){
  const r=S.people.filter(p=>state(p)!=='ok');
  head('ورقة الحجز','افتحيها على الكمبيوتر أو اطبعيها، وخلّي نسك لحاله على الجوال','list');
  M(`${framed?'':'<div class="row noprint"><button class="main" id="pr">طباعة</button></div>'}${r.map(p=>`<section class="sheet"><h2>${esc(name(p))}</h2><dl>${REQ.filter(f=>f.id!=='nameAr').concat(FIELDS.filter(f=>['hotel','arrive','with'].includes(f.id)&&p.d[f.id])).map(f=>`<div><dt>${f.label}</dt><dd>${p.d[f.id]?`<bdi${f.ltr||f.date?'':' style="direction:rtl"'}>${esc(p.d[f.id])}</bdi>`:'<span class="blank">ناقص</span>'}</dd></div>`).join('')}</dl></section>`).join('')||'<p>الكل انحجزلهم. ما ضل حدا بالورقة.</p>'}<p class="dim">الورقة فيها أرقام جوازات. مزّقيها بعد ما تخلصوا.</p>`);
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
  bindForm(true,async d=>{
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
    M(`<div class="data">${FIELDS.filter(f=>d[f.id]).map(f=>`<p><span class="dim">${f.label}</span><br><b><bdi${f.ltr||f.date?'':' style="direction:rtl"'}>${esc(d[f.id])}</bdi></b></p>`).join('')}</div><div class="row"><button class="main" id="ad">${old?'تحديث بياناته':'إضافة للقائمة'}</button><a class="btn" href="#list">تجاهل</a></div>`);
    $('#ad').onclick=()=>add(d)}
  catch{M('<p class="note stuck">ما قدرنا نفتح هالبيانات على هالجهاز.</p><p>افتحي الرسالة من نفس الجوال ونفس المتصفح اللي عملتِ فيه رابط التعبئة. إذا مسحتِ بيانات المتصفح، اعملي رابط جديد واطلبي يعبّوه مرة تانية.</p>')}
}
const A=(u,t)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
function needs(){
  head('شو بيطلب نسك','جهّزي هدول قبل ما تفتحي التطبيق');
  M(`<h2>لازم يكون معك لكل معتمر</h2><ul class="plain">${REQ.map(f=>`<li>${f.label}</li>`).join('')}</ul>
  <h2>بيعطيها المعتمر وقت التسجيل</h2><ul class="plain"><li>الرمز اللي بيوصل SMS على جواله. لازم الجوال يكون جنبه ومفتوح.</li><li>كلمة سر جديدة: 8 خانات أو أكثر، فيها حروف وأرقام ورموز. بيختارها هو وبتضل معه.</li></ul>
  <h2>ممكن يطلبها، مش أكيد</h2><ul class="plain"><li>صورة الجواز</li><li>اسم الفندق أو رقم حجزه</li><li>تذكرة الطيران ذهاب وإياب</li><li>إثبات تطعيم السحايا</li></ul><p class="dim">هدول انذكروا بدليل واحد من الأدلة، مش بكلها. إذا طلع إشي تاني على الشاشة، صوّريه وبنضيفه هون.</p>
  <h2>خطوات فتح الحساب</h2><ol class="steps"><li>اختاري «زائر»، مش «مقيم».</li><li>عبّي بيانات المعتمر من بطاقته.</li><li>المعتمر بيعطي الرمز اللي وصله.</li><li>لما تطلع «فعّل البصمة ورمز الدخول»، <b>اكبسي «تخطي»</b>. هيك ما بتنربط بصمتك بحساب غيرك.</li><li>من الرئيسية: «العمرة» للتصريح، و«الروضة» لحجز الروضة.</li><li>سجّلي خروج قبل ما تبلّشي باللي بعده.</li></ol>
  <h2>إذا عيلة مع بعض</h2><p>واحد بيفتح حساب، والباقي بينضافوا «مرافقين». لكل مرافق بيطلب: رقم الجواز، الجنسية، تاريخ الميلاد، ومدينة الوصول. جرّبيها على عيلة وحدة أول، لأن الأدلة مش متفقة إذا كل مرافق لازمه حساب.</p>
  <h2>انتبهي</h2><p>${A('https://umrah.nusuk.sa/TermsOfUse','شروط نسك عمرة')} بتمنع حدا يستعمل حساب غيره. فالأأمن المعتمر يكون معك وقت الحجز.</p>
  <p class="dim">المصادر: ${A('https://gulfnews.com/living-in-uae/ask-us/how-to-get-an-umrah-permit-via-the-nusuk-app-1.500029500','Gulf News')}، ${A('https://halalbooking.com/en/umrah/plan/nusuk','HalalBooking')}، ${A('https://blog.wego.com/nusuk-app/','Wego')}. هاي أدلة منشورة، مش من نسك نفسه. آخر مراجعة 1/1/2027.</p>`);
}

/* ---------- التنقل ---------- */
const go=h=>{if(location.hash==='#'+h)route();else location.hash=h};
function route(){
  const h=decodeURIComponent(location.hash.slice(1)),by=id=>S.people.find(p=>p.id===id);let tab='list',p;
  document.body.dataset.guest='';$('#tabs').hidden=false;
  if(h.startsWith('f=')){$('#tabs').hidden=true;try{const c=JSON.parse(new TextDecoder().decode(un64(h.slice(2))));if(!/^\+\d{9,15}$/.test(c.w)||!c.k||!crypto.subtle)throw 0;intake({o:String(c.o||'').slice(0,60),w:c.w,k:String(c.k)})}catch{head('الرابط ناقص');M('<p>اطلب من المكتب يبعتلك الرابط مرة تانية، وافتحه كامل.</p>')}return}
  if(h.startsWith('r=')){history.replaceState(null,'',base()+'#in');receive(h.slice(2))}
  else if(h==='new')edit();
  else if(h==='link'){tab='link';link()}
  else if(h==='try'){tab='link';intake(null)}
  else if(h==='needs'){tab='needs';needs()}
  else if(h==='sheet')sheet();
  else if(h.startsWith('p-')&&(p=by(h.slice(2))))card(p);
  else if(h.startsWith('e-')&&(p=by(h.slice(2))))edit(p);
  else list();
  $('#tabs').innerHTML=[['list','المعتمرين'],['link','رابط التعبئة'],['needs','شو بيطلب نسك']].map(([k,t])=>`<a href="#${k}"${k===tab?' aria-current="page"':''}>${t}</a>`).join('');
  scrollTo(0,0);
}
addEventListener('hashchange',()=>{route();$('#top h1')?.focus({preventScroll:true})});
if(!location.hash.startsWith('#f='))save();
route();
}
