{
const KEY='mh-prod-state-v1',BASEKEY='mh-prod-base-v1',SYNCKEY='mh-prod-lastsync',WEIGHKEY='mh-prod-weigh';
const DEFAULT=window.MH_DEFAULT_STATE;
let S;
try{const d=JSON.parse(localStorage.getItem(KEY)||'null');S=d&&d.v===1?d:structuredClone(DEFAULT)}catch(e){S=structuredClone(DEFAULT)}
function fixState(){
  S.formats.forEach(f=>{const e=DEFAULT.formats.find(x=>x.id===f.id);if(e)for(const k of['palJar','palLid','palShip'])if(f[k]===undefined&&e[k]!==undefined)f[k]=e[k]});
  if(!S.cost)S.cost=structuredClone(DEFAULT.cost);
  for(const k of['plan','prices','packQty','stock','suppliers'])if(!S[k]||typeof S[k]!=='object'||Array.isArray(S[k]))S[k]={};
  if(!Array.isArray(S.lots))S.lots=[];
  if(!Array.isArray(S.reminders)||!S.reminders.length)S.reminders=[{id:'rp',t:'Commander les piments',d:7},{id:'rb',t:'Commander bocaux et couvercles',d:21},{id:'re',t:'Commander les étiquettes',d:14},{id:'ri',t:'Commander les autres ingrédients',d:5}];
  if(typeof S.prodDate!=='string')S.prodDate='';
  if(!Array.isArray(S.shipments))S.shipments=[];
  if(!S.qcLim||typeof S.qcLim!=='object')S.qcLim={ph:4.2,temp:'',time:''};
  if(!S.labelCfg||typeof S.labelCfg!=='object')S.labelCfg={w:50,h:20};
  if(!Array.isArray(S.channels)||!S.channels.length){const sl=(S.cost&&S.cost.sale)||{};S.channels=[{id:'dist',name:'Revendeurs',p:{...sl}},{id:'export',name:'Export',p:{}},{id:'direct',name:'Vente directe',p:{}}]}
  S.channels.forEach(c=>{if(!c.p||typeof c.p!=='object')c.p={}});
  if(!Array.isArray(S.fixedCosts))S.fixedCosts=[{id:'f1',n:'Loyer / atelier',v:0},{id:'f2',n:'Salaires',v:0},{id:'f3',n:'Assurances',v:0},{id:'f4',n:'Marketing',v:0}];
}
fixState();
const nf=(x,d=0)=>Number(x||0).toLocaleString('fr-BE',{maximumFractionDigits:d,minimumFractionDigits:d});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const kg=g=>g/1000;
const fmtKg=g=>{const k=kg(g);return k>=1000?nf(k/1000,2)+' t':k>=10?nf(k,0)+' kg':nf(k,2)+' kg'};
const fmtW=g=>g<1000?nf(g,0)+' g':nf(g/1000,g<10000?2:1)+' kg';
const lotG=r=>{const f=S.formats.find(x=>x.id===r.yieldFmt);return r.yieldPots>0&&f?r.yieldPots*(+f.g||0):(+r.yieldG||0)};
const eur=x=>nf(x,2)+' €';
const price=n=>{const v=(S.prices||{})[norm(n)];return v===undefined||v===''?null:+v};
const col=c=>/^#[0-9a-f]{6}$/i.test(c)?c:'#999999';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const frDate=s=>{if(!s)return'';const[y,m,d]=s.split('-');return d+'/'+m+'/'+y};
const addMonths=(s,n)=>{const[y,m,d]=s.split('-').map(Number);const t=new Date(y,m-1+n,d);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')};
const addDays=(s,n)=>{const[y,m,d]=s.split('-').map(Number);const t=new Date(y,m-1,d+n);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')};
const PK={jar:'pJar',lid:'pLid',lab:'pLab',labLid:'pLabLid',carton:'pCarton',ship:'palShip',fixed:'fixed'};
const PACKT={jar:'Bocaux',lid:'Couvercles',lab:'Étiquettes pot',labLid:'Étiquettes couvercle',carton:'Cartons',ship:'Livraison palette',fixed:'Port et livraison'};

/* ---------- Fournisseurs ---------- */
function defSupplier(key){
  if(key.includes(':')){const[fid,t]=key.split(':');if(t==='lab'||t==='labLid')return'Labelexpress';if(t==='carton')return'RajaPack';return fid==='f30'?'Espírito Rebelde':'Vetroelite'}
  if(/habanero|jalapeno|piment/.test(key))return'Westland';if(/vegeta/.test(key))return'Bol';if(/citron/.test(key))return'Meilleur du Chef';if(/mirin/.test(key))return'Delhaize';return'Solucious'}
const supplierOf=key=>(S.suppliers[key]||'').trim()||defSupplier(key);

/* ---------- Calculs ---------- */
function calc(){
  const L=1+(+S.loss||0)/100,per=[],buy=new Map(),fmt={},ST=S.stock||{};
  S.formats.forEach(f=>fmt[f.id]={pots:0,g:0});
  let finG=0,chiliG=0,pots=0;
  for(const r of S.recipes){
    const pl=S.plan[r.id]||{};let fg=0,rp=0;
    for(const f of S.formats){const n=Math.max(0,+pl[f.id]||0);fg+=n*(+f.g||0);rp+=n;fmt[f.id].pots+=n;fmt[f.id].g+=n*(+f.g||0)}
    const lg=lotG(r),k=lg>0?fg/lg*L:0;
    const rows=r.ings.map(i=>({n:i.n,p:!!i.p,g:(+i.g||0)*k}));
    let rawG=0,cost=0;
    for(const i of rows){rawG+=i.g;const pr=price(i.n);i.c=pr==null?null:pr*i.g/1000;if(i.c)cost+=i.c;if(i.p)chiliG+=i.g;const key=norm(i.n);if(!key)continue;
      const b=buy.get(key)||{n:i.n.trim(),k:key,g:0,p:i.p,from:[]};b.g+=i.g;b.p=b.p||i.p;if(i.g>0&&!b.from.includes(r.name))b.from.push(r.name);buy.set(key,b)}
    per.push({r,fg,rp,rows,rawG,cost});finG+=fg;pots+=rp;
  }
  const list=[...buy.values()].filter(b=>b.g>0).sort((a,b)=>b.g-a.g);
  let ingBuy=0;list.forEach(b=>{b.stock=Math.max(0,+ST[b.k]||0);b.order=Math.max(0,kg(b.g)-b.stock);const pr=price(b.n);b.oc=pr==null?null:pr*b.order;if(b.oc)ingBuy+=b.oc;b.sup=supplierOf(b.k)});
  let cartons=0,pallets=0,packCost=0,packBuy=0,palJ=0;const OV=S.packQty||{},packList=[];
  const pack=S.formats.map(f=>{const n=fmt[f.id].pots,c=f.perCarton>0?Math.ceil(n/f.perCarton):0,p=f.perPallet>0?Math.ceil(c/f.perPallet):0;let pc=0,pb=0,pal=0;
    if(n>0){const fn=f.name.toLowerCase(),pj=+f.palJar||0,pl=+f.palLid||0,s=t=>Math.max(0,+ST[f.id+':'+t]||0);
      const netJ=Math.max(0,n-s('jar')),netL=Math.max(0,n-s('lid'));let pJ=0,pL=0,jq=netJ,lq=netL;
      if(pj>0){pJ=Math.ceil(netJ/pj);jq=pJ*pj}if(pl>0&&pj>0){pL=Math.ceil(netL/pl);lq=pL*pl}pal=Math.max(pJ,pL);
      const labs=per.map(q=>[q.r,Math.max(0,+((S.plan[q.r.id]||{})[f.id])||0)]).filter(x=>x[1]>0);
      const items=[['jar',n,jq,f.pJar,pJ?nf(pJ)+' palette'+(pJ>1?'s':'')+' de '+nf(pj):''],['lid',n,lq,f.pLid,pL?nf(pL)+' palette'+(pL>1?'s':'')+' de '+nf(pl):''],...labs.map(([r,m])=>['lab:'+r.id,m,null,f.pLab,'étiquette '+r.name]),['labLid',n,null,f.pLabLid,''],['carton',c,null,f.pCarton,(+f.perCarton||0)+' pots par carton']];
      if(pal&&+f.palShip)items.push(['ship',0,pal,f.palShip,'par palette fournisseur']);
      items.forEach(([t,use,autoQ,pu,note])=>{const base=t.split(':')[0],rn=base==='lab'?(S.recipes.find(r=>r.id===t.slice(4))||{}).name:'',key=f.id+':'+t,st=t==='ship'?0:s(t),auto=autoQ==null?Math.max(0,use-st):autoQ,o=OV[key],q=o===undefined||o===''?auto:Math.max(0,+o),u=+pu||0;
        const it={key,fi:S.formats.indexOf(f),pk:PK[base],t,n:(rn?'Étiquettes '+rn:PACKT[t])+', '+fn,q,auto,man:o!==undefined&&o!=='',stock:st,used:Math.min(st,use),pu:u,c:q*u,note,sup:supplierOf(f.id+':'+base)};it.rc=(t==='ship'?q:Math.min(q,Math.max(0,use-it.used))+it.used)*u;packList.push(it);pc+=it.rc;pb+=it.c});
      if(+f.fixed){const key=f.id+':fixed';packList.push({key:null,skey:key,fi:S.formats.indexOf(f),pk:'fixed',t:'fixed',n:PACKT.fixed+', '+fn,q:1,pu:+f.fixed,c:+f.fixed,rc:+f.fixed,note:'compté une fois',sup:supplierOf(key)});pc+=+f.fixed;pb+=+f.fixed}}
    packCost+=pc;packBuy+=pb;cartons+=c;pallets+=p;palJ+=pal;return{f,n,c,p,pc,pal}});
  const CO=S.cost||{},perKg=+CO.perKgChili||0,fixedO=+CO.fixed||0,sale=CO.sale||{};
  const perPot={};pack.forEach(x=>{perPot[x.f.id]=x.n?x.pc/x.n:0});
  const revRows=per.map(q=>{const pl=S.plan[q.r.id]||{};let pk=0,sv=0;S.formats.forEach(f=>{const n=Math.max(0,+pl[f.id]||0);pk+=n*(perPot[f.id]||0);sv+=n*(+sale[f.id]||0)});
    const ch=q.rows.filter(i=>i.p).reduce((a,i)=>a+i.g,0)/1000,sub=ch*perKg+(pots?fixedO*q.rp/pots:0);return{r:q.r,pots:q.rp,ing:q.cost,pack:pk,sub,tot:q.cost+pk+sub,sale:sv}});
  const rev={rows:revRows,sub:revRows.reduce((a,x)=>a+x.sub,0),total:revRows.reduce((a,x)=>a+x.tot,0),sale:revRows.reduce((a,x)=>a+x.sale,0)};
  const ingCost=per.reduce((s,p)=>s+p.cost,0),missing=list.filter(b=>price(b.n)==null).map(b=>b.n);
  return{palJ,per,list,packList,rev,finG,chiliG,pots,pack,cartons,pallets,packCost,packBuy,ingCost,ingBuy,missing,rawG:list.reduce((s,b)=>s+b.g,0)};
}

/* ---------- Navigation ---------- */
const TABS=['plan','atelier','stock','achats','revient','rentab','recettes','reglages','plus'];
const MORE=['revient','rentab','recettes','reglages','plus'];
function tab(){const h=location.hash.slice(1);return TABS.includes(h)?h:'plan'}
const CHEV='<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const FMTK=[['g','Poids net (g)','0.1'],['perCarton','Pots par carton','1'],['perPallet','Cartons par palette','1'],['pJar','Bocal €','0.001'],['pLid','Couvercle €','0.001'],['pLab','Étiquette pot €','0.001'],['pLabLid','Étiquette couvercle €','0.001'],['pCarton','Carton €','0.001'],['palJar','Bocaux par palette fourn.','1'],['palLid','Couvercles par palette fourn.','1'],['palShip','Livraison palette €','0.01'],['fixed','Port fixe €','0.01']];
function recipeHead(r){return `<span class="dot" style="--c:${col(r.color)}"></span><span class="t"><b>${esc(r.name)}</b><small>${esc(r.desc)}</small></span>${CHEV}`}
let buyMode='article';

function renderAll(){
  const t=tab();
  document.querySelectorAll('.tabs a').forEach(a=>{const h=a.getAttribute('href').slice(1);a.setAttribute('aria-current',(h===t||(h==='plus'&&MORE.includes(t)&&!matchMedia('(min-width:900px)').matches))?'page':'false')});
  document.querySelectorAll('[data-view]').forEach(v=>v.hidden=v.dataset.view!==t);
  document.getElementById('planTable').innerHTML=S.recipes.map(r=>`<div class="card rc" style="--c:${col(r.color)}"><div class="rh"><div><b>${esc(r.name)}</b><small>${esc(r.desc)}</small></div><div class="fin" data-fin="${esc(r.id)}"></div></div>
    <div class="fgrid">${S.formats.map(f=>`<label class="fld">${esc(f.name)}<input type="number" min="0" step="1" inputmode="numeric" data-plan="${esc(r.id)}" data-f="${esc(f.id)}" value="${+((S.plan[r.id]||{})[f.id])||0}"></label>`).join('')}</div></div>`).join('')
    +`<div class="tot"><div>Total <span id="ftots"></span></div><div class="tn" id="finTot"></div></div>`;
  document.getElementById('loss').value=+S.loss||0;
  renderReminders();
  document.getElementById('costCtl').innerHTML=`<label class="fld">Sous-traitance €/kg piment<input type="number" min="0" step="0.01" inputmode="decimal" data-cost="perKgChili" value="${+(S.cost||{}).perKgChili||0}"></label>
    <label class="fld">Autres frais fixes €<input type="number" min="0" step="1" inputmode="decimal" data-cost="fixed" value="${+(S.cost||{}).fixed||0}"></label>
    ${S.formats.map(f=>`<label class="fld">Prix de vente, ${esc(f.name.toLowerCase())}<input type="number" min="0" step="0.01" inputmode="decimal" data-sale="${esc(f.id)}" value="${esc(((S.cost||{}).sale||{})[f.id]??'')}" placeholder="facultatif"></label>`).join('')}`;
  document.getElementById('recipes').innerHTML=S.recipes.map(recipeEditor).join('');
  document.getElementById('formats').innerHTML=S.formats.map((f,i)=>`<div class="card"><label class="fld" style="margin-bottom:12px">Nom du format<input data-fmt="${i}" data-k="name" value="${esc(f.name)}" style="font-weight:700"></label>
    <div class="fgrid">${FMTK.map(([k,l,s])=>`<label class="fld">${l}<input type="number" min="0" step="${s}" inputmode="decimal" data-fmt="${i}" data-k="${k}" value="${+f[k]||0}"></label>`).join('')}</div></div>`).join('');
  document.querySelectorAll('[data-buymode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.buymode===buyMode));
  renderAtelier();renderResults();renderSuppliers();renderStock();renderQcLim();renderRentab();applyRO();
  if(t==='reglages'){renderTeam();renderHistory()}
  wakeCheck();
}

function recipeEditor(r,ri){
  const y=yieldStats(r);
  return `<details class="card" data-ri="${ri}"><summary>${recipeHead(r)}</summary>
  ${y?`<div class="yl"><div><b>Rendement réel : ${nf(y.avg,1)} pots par lot</b><small>Moyenne de ${y.n} lot${y.n>1?'s':''} enregistré${y.n>1?'s':''}, la recette dit ${nf(r.yieldPots)}.</small></div>${Math.round(y.avg)!==+r.yieldPots?`<button data-useyield="${ri}" data-v="${Math.round(y.avg)}">Utiliser ${Math.round(y.avg)}</button>`:''}</div>`:''}
  <div class="fgrid"><label class="fld full">Nom<input data-r="${ri}" data-k="name" value="${esc(r.name)}"></label>
  <label class="fld full">Description<input data-r="${ri}" data-k="desc" value="${esc(r.desc)}"></label>
  <label class="fld">Pots par lot<input type="number" min="1" inputmode="numeric" data-r="${ri}" data-k="yieldPots" value="${+r.yieldPots||0}"></label>
  <label class="fld">Format<select data-r="${ri}" data-k="yieldFmt">${S.formats.map(f=>`<option value="${esc(f.id)}" ${f.id===r.yieldFmt?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label>
  <label class="fld">Couleur<input type="color" data-r="${ri}" data-k="color" value="${col(r.color)}"></label></div>
  <div class="ings"><div class="ingh"><span>Ingrédient</span><span style="text-align:right">g / lot</span><span>Type</span><span></span></div>
  ${r.ings.map((i,ii)=>`<div class="ingr"><input data-r="${ri}" data-i="${ii}" data-k="n" value="${esc(i.n)}" aria-label="Ingrédient" placeholder="Ingrédient"><input type="number" min="0" step="any" inputmode="decimal" data-r="${ri}" data-i="${ii}" data-k="g" value="${+i.g||0}" aria-label="Grammes par lot"><label class="tg"><input type="checkbox" data-r="${ri}" data-i="${ii}" data-k="p" ${i.p?'checked':''}>Piment</label><button class="x" data-del-ing="${ri}:${ii}" aria-label="Retirer ${esc(i.n)}">×</button></div>`).join('')}</div>
  <div class="row" style="margin-top:12px;justify-content:space-between"><button data-add-ing="${ri}">+ Ingrédient</button><button class="ghost" data-del-r="${ri}">Supprimer la recette</button></div></details>`;
}

/* ---------- Rappels (calendrier) ---------- */
function renderReminders(){
  const el=document.getElementById('reminders');if(!el)return;const pd=S.prodDate;
  el.innerHTML=`<label class="fld" style="grid-template-columns:1fr 160px;align-items:center;color:var(--ink);font-size:15px">Date de production<input type="date" id="prodDate" value="${esc(pd)}"></label>
  <div class="rem">${S.reminders.map((r,i)=>`<div class="remr"><span class="m">${esc(r.t)}</span><label class="dd"><input type="number" min="0" step="1" inputmode="numeric" data-rem="${i}" value="${+r.d||0}" aria-label="Jours avant">j avant</label><span class="note tn">${pd?frDate(addDays(pd,-(+r.d||0))):''}</span></div>`).join('')}</div>
  <button class="wide" id="icsBtn" data-ro-ok ${pd?'':'disabled'}>Ajouter les rappels à mon calendrier</button>
  <p class="note" style="margin:8px 0 0">${pd?'L’iPhone te préviendra le matin de chaque date, à 9 h.':'Choisis d’abord la date de production.'}</p>`;
}
function icsFile(){
  const pd=S.prodDate;if(!pd)return null;const C=window.__last||calc();const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Maison Habanero//Production//FR','CALSCALE:GREGORIAN'];
  const ev=(id,date,title,desc)=>{const d=date.replace(/-/g,'');lines.push('BEGIN:VEVENT','UID:'+id+'-'+d+'@maison-habanero','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+d,'SUMMARY:'+title.replace(/[,;]/g,'\\$&'),'DESCRIPTION:'+desc.replace(/[,;]/g,'\\$&').replace(/\n/g,'\\n'),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+title.replace(/[,;]/g,'\\$&'),'TRIGGER:PT9H','END:VALARM','END:VEVENT')};
  const chili=C.list.filter(b=>b.p).map(b=>b.n+' '+nf(b.order,1)+' kg').join('\n');
  S.reminders.forEach(r=>ev(r.id,addDays(pd,-(+r.d||0)),'MH · '+r.t,r.id==='rp'&&chili?chili:'Maison Habanero Production'));
  ev('prod',pd,'MH · Production '+nf(C.pots)+' pots','Maison Habanero Production');
  lines.push('END:VCALENDAR');return lines.join('\r\n');
}

/* ---------- Atelier : pesée et lots ---------- */
let W;try{W=JSON.parse(localStorage.getItem(WEIGHKEY)||'null')}catch(e){}
if(!W||typeof W!=='object')W={rid:'',n:1,done:[]};
const saveW=()=>{try{localStorage.setItem(WEIGHKEY,JSON.stringify(W))}catch(e){}};
function yieldStats(r){const L=S.lots.filter(l=>l.rid===r.id&&l.fmt===r.yieldFmt&&+l.batches>0&&+l.pots>0);if(!L.length)return null;const b=L.reduce((a,l)=>a+ +l.batches,0),p=L.reduce((a,l)=>a+ +l.pots,0);return{n:L.length,avg:p/b}}
function lotNo(rid,date){const r=S.recipes.find(x=>x.id===rid);const code=norm(r?r.name:'LOT').replace(/[^a-z]/g,'').slice(0,3).toUpperCase()||'LOT';const d=date.slice(2).replace(/-/g,'');const base=code+'-'+d;let k=1;while(S.lots.some(l=>l.no===base+'-'+k))k++;return base+'-'+k}
function renderAtelier(){
  const el=document.getElementById('weigh');if(!el)return;
  if(!S.recipes.find(r=>r.id===W.rid))W.rid=S.recipes[0]?.id||'';
  const r=S.recipes.find(x=>x.id===W.rid);
  if(!r){el.innerHTML='<div class="card note">Ajoute d’abord une recette.</div>';document.getElementById('lotForm').innerHTML='';renderLots();return}
  const chiliLot=r.ings.filter(i=>i.p).reduce((a,i)=>a+(+i.g||0),0);
  const n=Math.max(0.05,+W.n||1),rows=r.ings.map((i,ii)=>({ii,n:i.n,g:(+i.g||0)*n,p:i.p})).filter(i=>i.n);
  const done=rows.filter(i=>W.done.includes(i.ii)).length;
  el.innerHTML=`<div class="seg rsel" role="group" aria-label="Recette">${S.recipes.map(x=>`<button data-wr="${esc(x.id)}" aria-pressed="${x.id===r.id}" style="--c:${col(x.color)}"><span class="dot"></span>${esc(x.name)}</button>`).join('')}</div>
  <div class="card wk"><label class="fld kgin">J’ai combien de kg de piment ?<span class="row" style="flex-wrap:nowrap;gap:8px"><input type="number" min="0" step="0.1" inputmode="decimal" id="wKg" data-ro-ok value="${chiliLot?+(n*chiliLot/1000).toFixed(2):''}" placeholder="${nf(chiliLot/1000,1)}"><span style="color:var(--ink);font-weight:700">kg</span></span></label>
  <div class="wkh"><div><small>Nombre de lots</small><div class="stp"><button data-wn="-0.5" aria-label="Moins">−</button><b class="tn">${nf(n,Number.isInteger(n*2)?1:2).replace(/,0$/,'')}</b><button data-wn="0.5" aria-label="Plus">+</button></div></div>
  <div class="pp"><b class="tn" style="color:var(--ink)">${done}/${rows.length}</b><small>pesés</small></div></div><div class="potsres">≈ <b>${nf(Math.floor(n*(+r.yieldPots||0)))} pots</b> de ${esc((S.formats.find(f=>f.id===r.yieldFmt)||{}).name||'')}<span class="note"> · ${nf(r.yieldPots)} pots par lot de ${nf(chiliLot/1000,1)} kg de piment</span></div><div style="display:none"><div></div></div>
  <div class="prog"><span style="width:${rows.length?done/rows.length*100:0}%;background:${col(r.color)}"></span></div>
  <div class="wl">${rows.map(i=>`<button class="wi${W.done.includes(i.ii)?' ok':''}" data-wi="${i.ii}" aria-pressed="${W.done.includes(i.ii)}"><span class="ck" aria-hidden="true"></span><span class="m">${esc(i.n)}${i.p?'<small>piment</small>':''}</span><span class="w tn">${esc(fmtW(i.g))}</span></button>`).join('')}</div>
  <div class="row" style="margin-top:14px"><button class="ghost" data-wreset>Recommencer</button><button class="pri" style="margin-left:auto" data-wfinish>Lot terminé</button></div>
  <p class="note" style="margin:8px 0 0" id="wakeNote"></p></div>`;
  const lf=document.getElementById('lotForm');const keep=lf.dataset.open==='1';
  lf.innerHTML=`<details class="card" ${keep?'open':''} id="lotDet"><summary><span class="t"><b>Enregistrer un lot</b><small>N° de lot et DDM créés automatiquement</small></span>${CHEV}</summary>
  <div class="fgrid"><label class="fld full">Recette<select id="lfR">${S.recipes.map(x=>`<option value="${esc(x.id)}" ${x.id===r.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
  <label class="fld">Date<input type="date" id="lfD" value="${today()}"></label>
  <label class="fld">Lots pesés<input type="number" min="0.5" step="0.5" inputmode="decimal" id="lfB" value="${n}"></label>
  <label class="fld">Pots obtenus<input type="number" min="0" step="1" inputmode="numeric" id="lfP" placeholder="${nf(n*(+r.yieldPots||0))}"></label>
  <label class="fld">Format<select id="lfF">${S.formats.map(f=>`<option value="${esc(f.id)}" ${f.id===r.yieldFmt?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label>
  <label class="fld full" style="grid-template-columns:auto 1fr;align-items:center;color:var(--ink);font-weight:500"><input type="checkbox" id="lfS" checked style="width:22px;min-height:22px;accent-color:var(--red)">Déduire les ingrédients et emballages du stock</label></div>
  <button class="pri wide" id="lfSave" style="margin-top:12px">Enregistrer le lot</button></details>`;
  renderLots();
}
function renderLots(){
  const el=document.getElementById('lots');if(!el)return;const L=[...S.lots].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.at||0)-(a.at||0));
  el.innerHTML=L.length?`<div class="list">${L.slice(0,60).map(l=>{const r=S.recipes.find(x=>x.id===l.rid);return `<details class="li-d" data-lotd="${esc(l.id)}"><summary class="li"><span class="dot" style="--c:${col(r?.color)}"></span><div class="m"><b class="tn">${esc(l.no)} ${badge(l)}</b><small>${esc(r?r.name:l.name||'')} · ${frDate(l.date)} · ${nf(l.pots)} pots · reste ${nf(lotRem(l))}</small></div><div class="q"><small>DDM</small><b class="tn" style="font-size:14px">${frDate(l.ddm)}</b></div>${CHEV}</summary>${lotBody(l)}</details>`}).join('')}</div>`:'<div class="card note">Aucun lot enregistré pour l’instant.</div>';
}
function renderQcLim(){const el=document.getElementById('qcLim');if(!el)return;const L=S.qcLim;
  el.innerHTML=`<label class="fld">pH maximum<input type="number" step="0.01" inputmode="decimal" data-qclim="ph" value="${esc(L.ph??'')}"></label><label class="fld">Pasteurisation min. °C<input type="number" step="0.1" inputmode="decimal" data-qclim="temp" value="${esc(L.temp??'')}" placeholder="à définir"></label><label class="fld">Durée min. (min)<input type="number" step="1" inputmode="decimal" data-qclim="time" value="${esc(L.time??'')}" placeholder="à définir"></label><p class="note full" style="margin:0">Le poids net moyen doit atteindre le poids du format. Mets ici les valeurs de ton plan HACCP.</p>`}
let wakeLock=null;
async function wakeCheck(){const want=tab()==='atelier'&&document.visibilityState==='visible';const note=document.getElementById('wakeNote');
  if(want&&!wakeLock&&'wakeLock' in navigator){try{wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}catch(e){}}
  else if(!want&&wakeLock){try{await wakeLock.release()}catch(e){}wakeLock=null}
  if(note)note.textContent=wakeLock?'L’écran reste allumé pendant la pesée.':''}

/* ---------- Résultats ---------- */
function renderResults(){
  const C=calc(),tot=C.finG||1;
  document.getElementById('hero').innerHTML=`<div class="hero"><div class="k">Piments frais à commander</div>
    <div class="big tn">${esc(fmtKg(C.chiliG).replace(/ (kg|t)$/,''))}<small>${/t$/.test(fmtKg(C.chiliG))?'t':'kg'}</small></div>
    <div class="sbar">${C.per.filter(p=>p.fg>0).map(p=>`<span style="width:${p.fg/tot*100}%;background:${col(p.r.color)}"></span>`).join('')}</div>
    <div class="lg">${C.per.map(p=>`<span><i style="background:${col(p.r.color)}"></i>${esc(p.r.name)} ${nf(p.fg/tot*100,0)} %</span>`).join('')}</div></div>
    <div class="tiles"><div class="tile"><b>${nf(C.pots)}</b><span>pots au total</span></div><div class="tile"><b>${esc(fmtKg(C.finG))}</b><span>de produit fini</span></div>
    <div class="tile"><b>${esc(eur(C.rev.total))}</b><span>coût de revient HT, ${esc(eur(C.pots?C.rev.total/C.pots:0))} / pot</span></div><div class="tile"><b>${nf(C.palJ)} pal. · ${nf(C.cartons)} ct.</b><span>palette${C.palJ>1?'s':''} de bocaux, cartons</span></div></div>`;
  C.per.forEach(p=>{const el=document.querySelector(`[data-fin="${CSS.escape(p.r.id)}"]`);if(el)el.innerHTML=`${esc(fmtKg(p.fg))}<small class="note" style="display:block">${nf(p.rp)} pots</small>`});
  const ft=document.getElementById('ftots');if(ft)ft.textContent=C.pack.filter(x=>x.n).map(x=>nf(x.n)+' × '+x.f.name.replace(/^Pot /,'').replace(/ \(.*\)/,'')).join(' · ');
  const fT=document.getElementById('finTot');if(fT)fT.textContent=nf(C.pots)+' pots · '+fmtKg(C.finG);
  document.getElementById('buySum').innerHTML=C.pots?`<div class="tiles" style="margin-top:0"><div class="tile"><b>${esc(eur(C.ingBuy))}</b><span>ingrédients</span></div><div class="tile"><b>${esc(eur(C.packBuy))}</b><span>emballages</span></div></div>
    <div class="tot" style="margin-top:10px"><div>Total à commander <span>HT</span></div><div class="tn">${esc(eur(C.packBuy+C.ingBuy))}</div></div>`:'';
  const art=document.getElementById('buyArticle'),sup=document.getElementById('buySupplier');art.hidden=buyMode!=='article';sup.hidden=buyMode!=='fournisseur';
  if(buyMode==='article'){
  document.getElementById('buy').innerHTML=C.list.length?`<div class="list">${C.list.map(b=>{const pr=price(b.n);return `<div class="li${b.p?' chili':''}"><div class="m"><b>${esc(b.n)}</b><small>${b.stock?`Besoin ${nf(kg(b.g),1)} kg · stock ${nf(b.stock,1)} kg`:esc(b.from.join(', '))}</small></div><div class="q"><b>${nf(b.order,1)} kg</b><small>${pr==null?'prix ?':esc(eur(b.oc))}</small></div><label class="price"><input type="number" min="0" step="0.01" inputmode="decimal" data-price="${esc(b.k)}" value="${pr==null?'':pr}" placeholder="?" aria-label="Prix ${esc(b.n)} en euros par kilo"><span>€/kg</span></label></div>`}).join('')}
    <div class="li sum"><div class="m"><b>Total ingrédients</b><small>${nf(C.list.reduce((a,b)=>a+b.order,0),1)} kg à commander</small></div><div class="q"><b>${esc(eur(C.ingBuy))}</b></div></div></div>${C.missing.length?`<p class="note" style="margin:8px 4px">Prix manquant : ${esc(C.missing.join(', '))}.</p>`:''}`:`<div class="card note">Aucun pot prévu : remplis le plan de production.</div>`;
  document.getElementById('buyPack').innerHTML=C.packList.length?`<div class="list">${C.packList.map(x=>`<div class="li pk"><div class="m"><b>${esc(x.n.charAt(0).toUpperCase()+x.n.slice(1))}</b><small>Coût <b style="display:inline;font-size:inherit;color:var(--ink)">${esc(eur(x.c))}</b>${x.stock?' · stock '+nf(x.stock):''}${x.note?' · '+esc(x.note):''}</small>${x.key&&x.man?`<small>Calculé : ${nf(x.auto)} · <button class="ghost" data-packreset="${esc(x.key)}" style="min-height:0;padding:0;font-size:13px">remettre</button></small>`:''}</div>
    <div class="pin">${x.key?`<label class="price"><input type="number" min="0" step="1" inputmode="numeric" data-packq="${esc(x.key)}" value="${x.q}" aria-label="Quantité ${esc(x.n)}"${x.man?' style="border-color:var(--yel);background:#fff8e6"':''}><span>pc</span></label>`:`<span class="note" style="text-align:right;padding-right:22px">1 fois</span>`}<label class="price"><input type="number" min="0" step="0.001" inputmode="decimal" data-pprice="${x.fi}:${x.pk}" value="${x.pu}" aria-label="Prix ${esc(x.n)}"><span>€/pc</span></label></div></div>`).join('')}
    <div class="li sum"><div class="m"><b>Total emballages</b></div><div class="q"><b>${esc(eur(C.packBuy))}</b></div></div></div><p class="note" style="margin:8px 4px">Quantités et prix HT modifiables. Une quantité changée à la main passe en jaune. Le prix modifié ici l'est aussi dans Réglages.</p>`:'';
  }else{
    const G=new Map();const add=(s,it)=>{if(!G.has(s))G.set(s,[]);G.get(s).push(it)};
    C.list.forEach(b=>{if(b.order>0)add(b.sup,{n:b.n,q:nf(b.order,b.order<10?2:1)+' kg',c:b.oc})});
    C.packList.forEach(x=>{if(x.q>0)add(x.sup,{n:x.n.charAt(0).toUpperCase()+x.n.slice(1),q:x.t==='fixed'?'':nf(x.q),c:x.c})});
    document.getElementById('buySup').innerHTML=G.size?[...G].map(([s,its])=>`<div class="card sup"><div class="rh" style="margin-bottom:8px"><div><b style="letter-spacing:0">${esc(s)}</b><small>${its.length} article${its.length>1?'s':''} · ${esc(eur(its.reduce((a,i)=>a+(i.c||0),0)))} HT</small></div><button class="pri" data-share="${esc(s)}" data-ro-ok style="margin-left:auto;min-height:40px;padding:8px 14px">Partager</button></div>
      ${its.map(i=>`<div class="sr"><span>${esc(i.n)}</span><b class="tn">${esc(i.q)}</b></div>`).join('')}</div>`).join(''):'<div class="card note">Rien à commander.</div>';
    window.__sup=G;
  }
  document.getElementById('stockList').innerHTML=(C.list.length||C.packList.length)?`<div class="list">${C.list.map(b=>`<div class="li"><div class="m"><b>${esc(b.n)}</b><small>Besoin ${nf(kg(b.g),1)} kg</small></div><label class="price" style="width:110px"><input type="number" min="0" step="0.1" inputmode="decimal" data-stock="${esc(b.k)}" value="${b.stock||''}" placeholder="0" aria-label="Stock ${esc(b.n)} en kg"><span>kg</span></label></div>`).join('')}
    ${C.packList.filter(x=>x.key&&x.t!=='ship').map(x=>`<div class="li"><div class="m"><b>${esc(x.n.charAt(0).toUpperCase()+x.n.slice(1))}</b></div><label class="price" style="width:110px"><input type="number" min="0" step="1" inputmode="numeric" data-stock="${esc(x.key)}" value="${x.stock||''}" placeholder="0" aria-label="Stock ${esc(x.n)}"><span>pc</span></label></div>`).join('')}</div>`:'<div class="card note">Le stock apparaît dès qu’un plan de production est rempli.</div>';
  document.getElementById('detail').innerHTML=C.per.map(p=>`<details class="li-d"><summary class="li"><span class="dot" style="--c:${col(p.r.color)}"></span><div class="m"><b>${esc(p.r.name)}</b><small>${nf(p.r.yieldPots>0&&lotG(p.r)?p.fg/lotG(p.r):0,1)} lots · ${esc(fmtKg(p.rawG))} au total</small></div><div class="q"><b>${esc(eur(p.cost))}</b></div>${CHEV}</summary>
    <div class="sub-list">${p.rows.map(i=>`<div class="r"><span>${esc(i.n)}</span><span><b>${esc(fmtKg(i.g))}</b></span></div>`).join('')}</div></details>`).join('<div style="border-top:1px solid var(--line)"></div>');
  const R=C.rev,sale=((S.cost||{}).sale)||{},hasSale=S.formats.some(f=>+sale[f.id]>0);
  const CC=['#c1121f','#ffb703','#7a6a63'];
  const block=(name,color,x,pots,isTot)=>{const t=x.tot||1;const parts=[['Ingrédients',x.ing],['Emballages',x.pack],['Sous-traitance',x.sub]];const m=x.sale&&pots?(x.sale-x.tot):null;
    return `<div class="card${isTot?'':' rc'}" style="--c:${color}"><div class="rh" style="margin:0"><div><b>${esc(name)}</b><small>${nf(pots)} pots · ${esc(eur(x.tot))}</small></div><div class="pp" style="margin-left:auto"><b>${esc(eur(pots?x.tot/pots:0))}</b><small>par pot</small></div></div>
    <div class="cb">${parts.map((q,i)=>`<span style="width:${q[1]/t*100}%;background:${CC[i]}"></span>`).join('')}</div>
    <div class="leg">${parts.map((q,i)=>`<div><span><i style="background:${CC[i]}"></i>${q[0]}</span><b>${esc(eur(q[1]))}</b></div>`).join('')}</div>
    ${hasSale&&m!=null?`<span class="mg${m<0?' neg':''}">Marge ${esc(eur(m/pots))} / pot · ${nf(m/x.sale*100,0)} %</span>`:''}</div>`};
  document.getElementById('revList').innerHTML=C.pots?block('Total production','#2a1c18',{ing:C.ingCost,pack:C.packCost,sub:R.sub,tot:R.total,sale:R.sale},C.pots,true)+R.rows.filter(x=>x.pots).map(x=>block(x.r.name,col(x.r.color),x,x.pots)).join(''):'<div class="card note">Aucun pot prévu.</div>';
  window.__last=C;
  if(document.getElementById('rentView')&&tab()==='rentab')renderRentab();
}
function renderSuppliers(){
  const el=document.getElementById('suppliers');if(!el)return;const C=window.__last||calc();
  const keys=new Map();S.recipes.forEach(r=>r.ings.forEach(i=>{const k=norm(i.n);if(k&&!keys.has(k))keys.set(k,i.n.trim())}));
  S.formats.forEach(f=>['jar','lid','lab','labLid','carton','ship','fixed'].forEach(t=>keys.set(f.id+':'+t,PACKT[t]+', '+f.name.toLowerCase())));
  const names=[...new Set([...keys.keys()].map(supplierOf).concat(Object.values(S.suppliers).filter(Boolean)))].sort();
  el.innerHTML=`<datalist id="supNames">${names.map(n=>`<option value="${esc(n)}">`).join('')}</datalist><div class="list">${[...keys].map(([k,n])=>`<div class="li"><div class="m"><b style="font-size:14.5px">${esc(n)}</b></div><input list="supNames" data-sup="${esc(k)}" value="${esc(S.suppliers[k]||'')}" placeholder="${esc(defSupplier(k))}" style="width:46%;min-height:40px;padding:6px 10px;font-size:15px" aria-label="Fournisseur ${esc(n)}"></div>`).join('')}</div>`;
}

/* ---------- Traçabilité, qualité, stock produits finis ---------- */
const QCF=[['ph','pH','0.01','decimal'],['temp','Pasteurisation °C','0.1','decimal'],['time','Durée (min)','1','decimal'],['w','Poids net moyen (g)','0.1','decimal']];
const lotRem=l=>Math.max(0,(+l.pots||0)-S.shipments.filter(s=>s.lotId===l.id).reduce((a,s)=>a+(+s.pots||0),0));
const daysTo=d=>{if(!d)return 1e9;const[y,m,dd]=d.split('-').map(Number);return Math.round((new Date(y,m-1,dd)-new Date(new Date().toDateString()))/864e5)};
function qcStatus(l){const q=l.qc||{},lim=S.qcLim||{},f=S.formats.find(x=>x.id===l.fmt),bad=[],miss=[];
  const has=v=>v!==undefined&&v!==null&&v!=='';
  if(!has(q.ph))miss.push('pH');else if(has(lim.ph)&&+q.ph>+lim.ph)bad.push('pH '+nf(q.ph,2)+' > '+nf(lim.ph,2));
  if(!has(q.temp))miss.push('température');else if(has(lim.temp)&&+q.temp<+lim.temp)bad.push('température '+nf(q.temp,1)+' °C < '+nf(lim.temp,1));
  if(!has(q.time))miss.push('durée');else if(has(lim.time)&&+q.time<+lim.time)bad.push('durée '+nf(q.time)+' min < '+nf(lim.time));
  if(!has(q.w))miss.push('poids');else if(f&&+q.w<+f.g)bad.push('poids '+nf(q.w,1)+' g < '+nf(f.g)+' g');
  if(!q.seal)miss.push('fermeture');else if(q.seal==='nok')bad.push('fermeture non conforme');
  return bad.length?{s:'nok',t:'Non conforme',m:bad.join(', ')}:miss.length?{s:'todo',t:'À compléter',m:'Manque : '+miss.join(', ')}:{s:'ok',t:'Conforme',m:'Tous les contrôles sont bons'}}
const badge=l=>{const q=qcStatus(l);return `<span class="bdg ${q.s}" data-badge="${esc(l.id)}">${q.t}</span>`};
function lotBody(l){const r=S.recipes.find(x=>x.id===l.rid),f=S.formats.find(x=>x.id===l.fmt),q=l.qc||{},IN=l.inLots||{},sh=S.shipments.filter(s=>s.lotId===l.id),st=qcStatus(l);
  const ings=(r?r.ings:[]).filter(i=>i.n&&norm(i.n));
  return `<div class="sub-list lotb">
  <div class="r"><span>Format</span><span>${esc(f?f.name:'')}</span></div><div class="r"><span>Lots pesés</span><span>${nf(l.batches,1)} · ${l.batches?nf(l.pots/l.batches,1):'–'} pots par lot</span></div>${l.by?`<div class="r"><span>Par</span><span>${esc(l.by)}</span></div>`:''}
  <h4>Contrôles qualité</h4><p class="note qcm" data-qcm="${esc(l.id)}">${esc(st.m)}</p>
  <div class="fgrid">${QCF.map(([k,lb,stp,im])=>`<label class="fld">${lb}<input type="number" step="${stp}" inputmode="${im}" data-lqc="${esc(l.id)}|${k}" value="${esc(q[k]??'')}"></label>`).join('')}
  <label class="fld full">Fermeture des couvercles<select data-lqc="${esc(l.id)}|seal"><option value="">Pas encore vérifiée</option><option value="ok" ${q.seal==='ok'?'selected':''}>Conforme</option><option value="nok" ${q.seal==='nok'?'selected':''}>Non conforme</option></select></label></div>
  <h4>Lots fournisseurs (traçabilité amont)</h4>
  ${ings.map(i=>{const k=norm(i.n),v=IN[k]||{};return `<div class="trr"><b>${esc(i.n)}</b><input data-lin="${esc(l.id)}|${esc(k)}|lot" value="${esc(v.lot||'')}" placeholder="N° de lot fournisseur" aria-label="Lot fournisseur ${esc(i.n)}"><input type="date" data-lin="${esc(l.id)}|${esc(k)}|rec" value="${esc(v.rec||'')}" aria-label="Date de réception ${esc(i.n)}"></div>`}).join('')}
  <h4>Sorties (traçabilité aval)</h4>
  ${sh.length?sh.map(s=>`<div class="r"><span>${frDate(s.date)} · ${esc(s.client)}</span><span>${nf(s.pots)} pots</span></div>`).join(''):'<p class="note" style="margin:0">Aucune sortie pour ce lot.</p>'}
  <div class="r t"><span>Reste en stock</span><span>${nf(lotRem(l))} pots</span></div>
  <div class="row" style="margin-top:10px;justify-content:space-between"><button data-print="${esc(l.id)}" data-ro-ok>Imprimer les étiquettes</button><button class="ghost" data-dellot="${esc(l.id)}">Supprimer</button></div></div>`}
function refreshBadge(id){const l=S.lots.find(x=>x.id===id);if(!l)return;const q=qcStatus(l);document.querySelectorAll(`[data-badge="${CSS.escape(id)}"]`).forEach(b=>{b.className='bdg '+q.s;b.textContent=q.t});document.querySelectorAll(`[data-qcm="${CSS.escape(id)}"]`).forEach(m=>m.textContent=q.m)}

let traceQ='';
function renderStock(){
  const el=document.getElementById('stockView');if(!el)return;
  const live=S.lots.filter(l=>lotRem(l)>0).sort((a,b)=>(a.ddm||'').localeCompare(b.ddm||''));
  const warn=live.filter(l=>daysTo(l.ddm)<=90);
  const byR=S.recipes.map(r=>{const L=live.filter(l=>l.rid===r.id);return{r,L,tot:S.formats.map(f=>[f,L.filter(l=>l.fmt===f.id).reduce((a,l)=>a+lotRem(l),0)]).filter(x=>x[1]>0)}});
  document.getElementById('stockWarn').innerHTML=warn.length?`<div class="card warn"><b>${warn.length} lot${warn.length>1?'s':''} à écouler en priorité</b>${warn.map(l=>{const d=daysTo(l.ddm);return `<div class="r"><span>${esc(l.no)} · ${nf(lotRem(l))} pots</span><span>${d<0?'DDM dépassée':'DDM dans '+d+' j'}</span></div>`}).join('')}</div>`:'';
  el.innerHTML=byR.map(x=>`<div class="card rc" style="--c:${col(x.r.color)}"><div class="rh" style="margin-bottom:${x.L.length?8:0}px"><div><b>${esc(x.r.name)}</b><small>${x.L.length} lot${x.L.length>1?'s':''} en stock</small></div><div class="fin">${x.tot.length?x.tot.map(([f,n])=>`${nf(n)}<small class="note" style="display:block">${esc(f.name.replace(/ \(.*\)/,''))}</small>`).join(''):'<small class="note">vide</small>'}</div></div>
    ${x.L.map(l=>`<div class="r sl"><span class="tn">${esc(l.no)} ${badge(l)}</span><span class="tn">${nf(lotRem(l))} · DDM ${frDate(l.ddm)}</span></div>`).join('')}</div>`).join('');
  const clients=[...new Set(S.shipments.map(s=>s.client).filter(Boolean))].sort();
  const sf=document.getElementById('shipForm');const lastCh=(S.shipments.slice().sort((a,b)=>(b.at||0)-(a.at||0))[0]||{}).ch;
  sf.innerHTML=live.length?`<datalist id="clientNames">${clients.map(c=>`<option value="${esc(c)}">`).join('')}</datalist><div class="fgrid">
    <label class="fld full">Client<input id="shC" list="clientNames" placeholder="Ex. Via Luna, Delhaize Uccle…"></label>
    <label class="fld full">Lot (le plus ancien en premier)<select id="shL">${live.map(l=>`<option value="${esc(l.id)}">${esc(l.no)} · ${esc((S.recipes.find(r=>r.id===l.rid)||{}).name||'')} · reste ${nf(lotRem(l))} · DDM ${frDate(l.ddm)}</option>`).join('')}</select></label>
    <label class="fld full">Canal de vente<select id="shK">${S.channels.map(c=>`<option value="${esc(c.id)}" ${c.id===lastCh?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><label class="fld">Date<input type="date" id="shD" value="${today()}"></label><label class="fld">Pots<input type="number" min="1" step="1" inputmode="numeric" id="shP"></label></div>
    <button class="pri wide" id="shSave" style="margin-top:12px">Enregistrer la sortie</button>`:'<p class="note" style="margin:0">Aucun produit fini en stock. Enregistre d’abord un lot dans Atelier.</p>';
  const SH=[...S.shipments].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.at||0)-(a.at||0));
  document.getElementById('shipList').innerHTML=SH.length?`<div class="list">${SH.slice(0,80).map(s=>{const l=S.lots.find(x=>x.id===s.lotId);return `<div class="li"><div class="m"><b>${esc(s.client)}</b><small>${frDate(s.date)} · lot ${esc(l?l.no:'?')}${s.ch?' · '+esc((S.channels.find(c=>c.id===s.ch)||{}).name||''):''}</small></div><div class="q"><b>${nf(s.pots)}</b><small>pots</small></div><button class="x" data-delship="${esc(s.id)}" aria-label="Supprimer cette sortie">×</button></div>`}).join('')}</div>`:'<div class="card note">Aucune sortie enregistrée.</div>';
  document.getElementById('traceQ').value=traceQ;renderTrace();
}
function renderTrace(){
  const el=document.getElementById('traceRes');const q=norm(traceQ);if(!q){el.innerHTML='';return}
  const hits=S.lots.filter(l=>{const r=S.recipes.find(x=>x.id===l.rid);return norm(l.no).includes(q)||norm(r&&r.name).includes(q)||Object.values(l.inLots||{}).some(v=>norm(v.lot).includes(q))||S.shipments.some(s=>s.lotId===l.id&&norm(s.client).includes(q))});
  el.innerHTML=hits.length?hits.slice(0,20).map(l=>{const r=S.recipes.find(x=>x.id===l.rid),sh=S.shipments.filter(s=>s.lotId===l.id);
    return `<div class="card" style="margin-top:10px"><div class="rh" style="margin-bottom:6px"><div><b class="tn">${esc(l.no)}</b><small>${esc(r?r.name:'')} · produit le ${frDate(l.date)} · DDM ${frDate(l.ddm)}</small></div>${badge(l)}</div>
    <div class="sub-list" style="padding:0"><div class="r t"><span>Produit</span><span>${nf(l.pots)} pots</span></div>
    ${Object.entries(l.inLots||{}).filter(([k,v])=>v.lot).map(([k,v])=>`<div class="r"><span>${esc(k)}</span><span>lot ${esc(v.lot)}${v.rec?' · reçu '+frDate(v.rec):''}</span></div>`).join('')||'<div class="r"><span class="note">Lots fournisseurs non renseignés</span><span></span></div>'}
    ${sh.map(s=>`<div class="r"><span>→ ${esc(s.client)} (${frDate(s.date)})</span><span>${nf(s.pots)} pots</span></div>`).join('')}
    <div class="r t"><span>Encore en stock</span><span>${nf(lotRem(l))} pots</span></div></div></div>`}).join(''):'<p class="note" style="margin:10px 4px 0">Aucun lot trouvé.</p>';
}
function printLabels(id){const l=S.lots.find(x=>x.id===id);if(!l)return;const r=S.recipes.find(x=>x.id===l.rid);const C=S.labelCfg;
  const pv=document.getElementById('printView');pv.hidden=false;pv.dataset.lot=id;
  document.getElementById('plW').value=C.w;document.getElementById('plH').value=C.h;document.getElementById('plN').value=lotRem(l)||l.pots;
  document.getElementById('plTitle').textContent='Étiquettes '+l.no+(r?' · '+r.name:'');layoutLabels()}
function layoutLabels(){const pv=document.getElementById('printView');const l=S.lots.find(x=>x.id===pv.dataset.lot);if(!l)return;
  const w=Math.max(15,+document.getElementById('plW').value||50),h=Math.max(8,+document.getElementById('plH').value||20),n=Math.min(3000,Math.max(1,Math.round(+document.getElementById('plN').value||1)));
  S.labelCfg={w,h};try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}
  const fs=Math.min(h/5.2,w/16);
  document.getElementById('plSheet').innerHTML=`<style>.lb{width:${w}mm;height:${h}mm;font-size:${fs}mm}</style>`+Array.from({length:n},()=>`<div class="lb"><b>LOT ${esc(l.no)}</b><span>À consommer de préférence avant le / Ten minste houdbaar tot :</span><b>${frDate(l.ddm)}</b></div>`).join('');
  document.getElementById('plInfo').textContent=n+' étiquettes de '+w+' × '+h+' mm, sur feuilles A4.'}

/* ---------- Rentabilité ---------- */
let rentCh='';
function packPP(f,C){const x=(C.pack||[]).find(p=>p.f.id===f.id);if(x&&x.n)return x.pc/x.n;return(+f.pJar||0)+(+f.pLid||0)+(+f.pLab||0)+(+f.pLabLid||0)+(f.perCarton>0?(+f.pCarton||0)/f.perCarton:0)}
function unitCost(r,f,C){const L=1+(+S.loss||0)/100,lg=lotG(r);if(!lg||!f)return null;let ing=0,ch=0;r.ings.forEach(i=>{const pr=price(i.n);if(pr!=null)ing+=pr*(+i.g||0)/1000;if(i.p)ch+=(+i.g||0)/1000});
  const perG=(ing+ch*(+(S.cost||{}).perKgChili||0))*L/lg;const fx=C.pots?(+(S.cost||{}).fixed||0)/C.pots:0;return perG*(+f.g||0)+packPP(f,C)+fx}
const chPrice=(ch,fid)=>{const v=ch&&ch.p?ch.p[fid]:'';return v===''||v==null?null:+v};
function renderRentab(){
  const el=document.getElementById('rentView');if(!el)return;const C=window.__last||calc();
  if(!S.channels.find(c=>c.id===rentCh))rentCh=S.channels[0]?.id||'';const ch=S.channels.find(c=>c.id===rentCh);
  document.getElementById('rentSeg').innerHTML=S.channels.map(c=>`<button data-rch="${esc(c.id)}" aria-pressed="${c.id===rentCh}" data-ro-ok>${esc(c.name)}</button>`).join('');
  // prévu
  let ca=0,co=0,miss=0;const rows=S.recipes.map(r=>{const fs=S.formats.map(f=>{const n=Math.max(0,+((S.plan[r.id]||{})[f.id])||0),u=unitCost(r,f,C),p=chPrice(ch,f.id);if(n){co+=n*(u||0);if(p!=null)ca+=n*p;else miss+=n}return{f,n,u,p}});return{r,fs}});
  const mb=ca-co,tx=ca?mb/ca*100:0;
  document.getElementById('rentSum').innerHTML=C.pots?`<div class="hero"><div class="k">Production prévue · ${esc(ch?ch.name:'')}</div><div class="big tn" style="font-size:44px">${esc(eur(mb))}</div><div style="color:#ffe6df;font-size:14px;margin-top:-6px">marge brute${ca?' · '+nf(tx,0)+' % du chiffre d’affaires':''}</div></div>
    <div class="tiles"><div class="tile"><b>${esc(eur(ca))}</b><span>chiffre d’affaires HT</span></div><div class="tile"><b>${esc(eur(co))}</b><span>coût de revient</span></div></div>${miss?`<p class="note" style="margin:8px 4px">${nf(miss)} pots sans prix de vente pour ce canal : complète les prix plus bas.</p>`:''}`:'<div class="card note">Remplis le plan de production pour voir la rentabilité prévue.</div>';
  document.getElementById('rentRec').innerHTML=rows.map(({r,fs})=>`<div class="card rc" style="--c:${col(r.color)}"><div class="rh" style="margin-bottom:6px"><div><b>${esc(r.name)}</b><small>${esc(r.desc)}</small></div></div>
    ${fs.map(({f,u,p})=>{const m=p!=null&&u!=null?p-u:null;return `<div class="rf"><div class="rfh"><span>${esc(f.name)}</span>${m!=null?`<span class="mg${m<0?' neg':''}" style="margin:0">${nf(m/p*100,0)} %</span>`:'<span class="note">prix à définir</span>'}</div>
      <div class="rfg"><div><small>Coût</small><b>${u==null?'–':esc(eur(u))}</b></div><div><small>Prix</small><b>${p==null?'–':esc(eur(p))}</b></div><div><small>Marge / pot</small><b class="${m!=null&&m<0?'neg':''}">${m==null?'–':esc(eur(m))}</b></div><div><small>Coef.</small><b>${m==null||!u?'–':nf(p/u,2)}</b></div></div></div>`}).join('')}</div>`).join('');
  // seuil
  const fixT=S.fixedCosts.reduce((a,x)=>a+(+x.v||0),0);let wm=0,wn=0;
  rows.forEach(({r,fs})=>fs.forEach(({f,n,u,p})=>{if(p!=null&&u!=null){const w=C.pots?n:(f.id===(r.yieldFmt||'f125')?1:0);wm+=w*(p-u);wn+=w}}));
  const avgM=wn?wm/wn:0,need=avgM>0?Math.ceil(fixT/avgM):null;
  document.getElementById('rentBE').innerHTML=`<div class="fcl">${S.fixedCosts.map((x,i)=>`<div class="fcr"><input data-fc="${i}|n" value="${esc(x.n)}" aria-label="Nom du frais"><label class="price" style="width:120px"><input type="number" min="0" step="1" inputmode="decimal" data-fc="${i}|v" value="${x.v||''}" placeholder="0" aria-label="Montant par mois"><span>€/mois</span></label><button class="x" data-delfc="${i}" aria-label="Retirer">×</button></div>`).join('')}</div>
    <button data-addfc style="margin-top:8px">+ Frais fixe</button>
    <div class="beres"><div class="r t"><span>Frais fixes par mois</span><span>${esc(eur(fixT))}</span></div><div class="r"><span>Marge moyenne par pot (${esc(ch?ch.name:'')})</span><span>${avgM?esc(eur(avgM)):'–'}</span></div>
    <div class="bebig">${fixT?(need?`Il faut vendre <b>${nf(need)} pots par mois</b> pour couvrir tes frais fixes.`:'Fixe d’abord des prix de vente supérieurs aux coûts.'):'Ajoute tes frais fixes mensuels (loyer, salaires, assurances…) pour calculer ton seuil.'}</div>
    ${need&&C.pots?`<p class="note" style="margin:6px 0 0">Ton plan actuel prévoit ${nf(C.pots)} pots, soit ${nf(C.pots/need*100,0)} % de ce seuil.</p>`:''}</div>`;
  // réalisé
  const SH=S.shipments.filter(s=>s.ch);const byM=new Map(),byC=new Map();let tCA=0,tM=0;
  SH.forEach(s=>{const l=S.lots.find(x=>x.id===s.lotId),r=l&&S.recipes.find(x=>x.id===l.rid),f=l&&S.formats.find(x=>x.id===l.fmt),c=S.channels.find(x=>x.id===s.ch);if(!l||!r||!f||!c)return;const p=chPrice(c,f.id);if(p==null)return;const u=unitCost(r,f,C)||0,ca=s.pots*p,m=s.pots*(p-u);tCA+=ca;tM+=m;
    const k=(s.date||'').slice(0,7);const a=byM.get(k)||{pots:0,ca:0,m:0};a.pots+=s.pots;a.ca+=ca;a.m+=m;byM.set(k,a);const b=byC.get(s.client)||{pots:0,ca:0};b.pots+=s.pots;b.ca+=ca;byC.set(s.client,b)});
  const MO=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
  document.getElementById('rentReal').innerHTML=byM.size?`<div class="card"><div class="tiles" style="margin:0 0 10px"><div class="tile" style="box-shadow:none;background:var(--soft)"><b>${esc(eur(tCA))}</b><span>chiffre d’affaires</span></div><div class="tile" style="box-shadow:none;background:var(--soft)"><b>${esc(eur(tM))}</b><span>marge brute</span></div></div>
    ${[...byM].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,12).map(([k,a])=>`<div class="r"><span>${MO[+k.slice(5)-1]||''} ${k.slice(0,4)} · ${nf(a.pots)} pots</span><span>${esc(eur(a.ca))} · marge ${esc(eur(a.m))}</span></div>`).join('')}
    <h4 style="margin:14px 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--mut)">Meilleurs clients</h4>${[...byC].sort((a,b)=>b[1].ca-a[1].ca).slice(0,5).map(([c,b])=>`<div class="r"><span>${esc(c)}</span><span>${esc(eur(b.ca))}</span></div>`).join('')}</div>`
    :'<div class="card note">Choisis un canal de vente quand tu enregistres une sortie (onglet Stock) pour suivre ici ton chiffre d’affaires et ta marge réels.</div>';
  // canaux
  document.getElementById('rentCh').innerHTML=S.channels.map((c,i)=>`<div class="card"><div class="row" style="flex-wrap:nowrap"><input data-chn="${i}" value="${esc(c.name)}" style="font-weight:700" aria-label="Nom du canal"><button class="x" data-delch="${i}" aria-label="Supprimer le canal">×</button></div>
    <div class="fgrid" style="margin-top:10px">${S.formats.map(f=>`<label class="fld">Prix HT, ${esc(f.name.toLowerCase())}<input type="number" min="0" step="0.01" inputmode="decimal" data-chp="${i}|${esc(f.id)}" value="${esc(c.p[f.id]??'')}" placeholder="à définir"></label>`).join('')}</div></div>`).join('');
}

/* ---------- Fusion des modifications (équipe) ---------- */
const SEP='\u0001';
function flat(o,p,out){
  if(Array.isArray(o)&&o.every(e=>e&&typeof e==='object'&&!Array.isArray(e)&&'id' in e)){out[p+SEP+'#ids']=JSON.stringify(o.map(e=>String(e.id)));o.forEach(e=>flat(e,p+SEP+'[#'+e.id+']',out))}
  else if(o&&typeof o==='object'&&!Array.isArray(o)){const ks=Object.keys(o);if(!ks.length)out[p]='{}';ks.forEach(k=>flat(o[k],p===''?k:p+SEP+k,out))}
  else out[p]=JSON.stringify(o===undefined?null:o);return out}
function unflat(F){
  const root={};const paths=Object.keys(F).sort((a,b)=>a.split(SEP).length-b.split(SEP).length);
  for(const p of paths){const seg=p.split(SEP);let n=root;for(let i=0;i<seg.length-1;i++){if(!n[seg[i]]||typeof n[seg[i]]!=='object'||Array.isArray(n[seg[i]]))n[seg[i]]={};n=n[seg[i]]}
    const last=seg[seg.length-1],v=JSON.parse(F[p]);if(n[last]&&typeof n[last]==='object'&&!Array.isArray(n[last])&&v&&typeof v==='object'&&!Object.keys(v).length)continue;n[last]=v}
  const conv=x=>{if(!x||typeof x!=='object'||Array.isArray(x))return x;if('#ids' in x){const ids=Array.isArray(x['#ids'])?x['#ids']:[];return ids.map(id=>x['[#'+id+']']).filter(Boolean).map(conv)}const o={};for(const k in x)o[k]=conv(x[k]);return o};
  return conv(root)}
function merge(B,Lo,R){
  const fb=flat(B||{},'',{}),fl=flat(Lo,'',{}),fr=flat(R,'',{}),out={...fr};
  const all=new Set([...Object.keys(fb),...Object.keys(fl)]);
  for(const p of all){if(fl[p]===fb[p])continue;
    if(p.endsWith('#ids')&&fr[p]!==undefined&&fr[p]!==fb[p]){const b=JSON.parse(fb[p]||'[]'),l=JSON.parse(fl[p]||'[]'),r=JSON.parse(fr[p]);const del=b.filter(i=>!l.includes(i)),addL=l.filter(i=>!b.includes(i));out[p]=JSON.stringify(r.filter(i=>!del.includes(i)).concat(addL.filter(i=>!r.includes(i))));continue}
    if(fl[p]===undefined){delete out[p];const pre=p+SEP;for(const k of Object.keys(out))if(k.startsWith(pre))delete out[k]}else out[p]=fl[p]}
  for(const p of Object.keys(out)){if(out[p]==='{}'||out[p]==='[]'){const pre=p+SEP;if(Object.keys(out).some(k=>k.startsWith(pre)))delete out[p]}}
  const m=unflat(out);m.v=1;return m}
function describe(B,Lo){
  if(!B)return'Données complètes envoyées';
  const fb=flat(B||{},'',{}),fl=flat(Lo,'',{}),msgs=[],seen=new Set();
  const rn=id=>(Lo.recipes.find(r=>String(r.id)===id)||(B&&B.recipes||[]).find(r=>String(r.id)===id)||{}).name||id;
  for(const p of new Set([...Object.keys(fb),...Object.keys(fl)])){if(fl[p]===fb[p]||p.startsWith('savedAt'))continue;const s=p.split(SEP);let m;
    const v=x=>x===undefined?'–':String(JSON.parse(x)).replace(/^""$/,'–');
    if(s[0]==='plan')m=`Plan ${rn(s[1])} ${((Lo.formats.find(f=>f.id===s[2])||{}).name||s[2]||'').toLowerCase()} : ${v(fb[p])} → ${v(fl[p])}`;
    else if(s[0]==='prices')m=`Prix ${s[1]} : ${v(fb[p])} → ${v(fl[p])} €/kg`;
    else if(s[0]==='stock')m=`Stock ${s[1]} : ${v(fb[p])} → ${v(fl[p])}`;
    else if(s[0]==='packQty')m=`Quantité ${s[1]} : ${v(fb[p])} → ${v(fl[p])}`;
    else if(s[0]==='suppliers')m=`Fournisseur ${s[1]} : ${v(fl[p])}`;
    else if(s[0]==='shipments'){if(s[1]==='#ids'){const b=JSON.parse(fb[p]||'[]'),l=JSON.parse(fl[p]||'[]');l.filter(i=>!b.includes(i)).forEach(i=>{const x=Lo.shipments.find(q=>q.id===i);if(x)msgs.push(`Sortie ${nf(x.pots)} pots vers ${x.client}`)});b.filter(i=>!l.includes(i)).forEach(()=>msgs.push('Sortie supprimée'))}continue}
    else if(s[0]==='lots'&&s[1]!=='#ids'){const x=Lo.lots.find(q=>'[#'+q.id+']'===s[1]);m=`Lot ${x?x.no:''} complété (${s[2]==='qc'?'contrôles':s[2]==='inLots'?'lots fournisseurs':'infos'})`}
    else if(s[0]==='qcLim')m='Limites qualité modifiées';
    else if(s[0]==='channels')m='Canaux de vente ou prix modifiés';
    else if(s[0]==='fixedCosts')m='Frais fixes modifiés';
    else if(s[0]==='labelCfg')continue;
    else if(s[0]==='lots'){if(s[1]==='#ids'){const b=JSON.parse(fb[p]||'[]'),l=JSON.parse(fl[p]||'[]');l.filter(i=>!b.includes(i)).forEach(i=>{const x=Lo.lots.find(q=>q.id===i);if(x)msgs.push(`Lot ${x.no} enregistré (${nf(x.pots)} pots)`)});b.filter(i=>!l.includes(i)).forEach(i=>{const x=(B.lots||[]).find(q=>q.id===i);msgs.push(`Lot ${x?x.no:''} supprimé`)})}continue}
    else if(s[0]==='recipes'&&s[1]!=='#ids')m=`Recette ${rn(s[1].slice(2,-1))} modifiée`;
    else if(s[0]==='recipes')m='Liste des recettes modifiée';
    else if(s[0]==='formats')m='Formats et emballages modifiés';
    else if(s[0]==='cost')m='Paramètres de coût modifiés';
    else if(s[0]==='loss')m=`Pertes : ${v(fb[p])} → ${v(fl[p])} %`;
    else if(s[0]==='prodDate')m=`Date de production : ${frDate(JSON.parse(fl[p]||'""'))}`;
    else if(s[0]==='reminders')m='Rappels modifiés';
    else m='Données modifiées';
    if(!seen.has(m)){seen.add(m);msgs.push(m)}}
  return msgs.length>6?msgs.slice(0,6).join(' · ')+` · et ${msgs.length-6} autre(s)`:msgs.join(' · ')}

/* ---------- Synchronisation Supabase ---------- */
const CFG=window.MH_SUPABASE||{};let sb=null,user=null,role='editeur',pushT=null,busy=false,histOK=true,members=null;
let BASE;try{BASE=JSON.parse(localStorage.getItem(BASEKEY)||'null')}catch(e){BASE=null}
const setBase=d=>{BASE=structuredClone(d);try{localStorage.setItem(BASEKEY,JSON.stringify(BASE))}catch(e){}};
const lastSync=()=>+localStorage.getItem(SYNCKEY)||0;
const hm=t=>new Date(t).toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit'});
const pending=()=>!!user&&(+S.savedAt||0)>(+(BASE&&BASE.savedAt)||0);
const RO=()=>!!user&&role==='lecteur';
function setPill(){const p=document.getElementById('syncPill');if(!p)return;let ok=false,t;
  if(!sb)t='Sur cet appareil';else if(!user)t='Non connecté';else if(!navigator.onLine)t=pending()?'Hors ligne · en attente':'Hors ligne';else if(pending())t='Envoi…';else{ok=true;t=lastSync()?'Synchro '+hm(lastSync()):'Connecté'}
  p.classList.toggle('ok',ok);p.classList.toggle('off',!!user&&!navigator.onLine);p.querySelector('span').textContent=t;
  const st=document.getElementById('syncState');if(st&&user)st.textContent=(navigator.onLine?'':'Pas de réseau : tes modifications sont gardées et partiront au retour du réseau. ')+(lastSync()?'Dernière synchro : '+new Date(lastSync()).toLocaleString('fr-BE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+'.':'')}
function syncErr(m){const st=document.getElementById('syncState');if(st)st.textContent=m;setPill()}
function renderSync(){const box=document.getElementById('syncBox');if(!box)return;
  if(!sb){box.innerHTML='<p class="note" style="margin:0">Synchronisation pas encore configurée.</p>';setPill();return}
  box.innerHTML=user?`<div class="rh" style="margin-bottom:6px"><div><small>Connecté${role==='admin'?' · administrateur':role==='lecteur'?' · lecture seule':''}</small><b style="font-size:16px;letter-spacing:0">${esc(user.email)}</b></div></div><p class="note" id="syncState" style="margin:0 0 12px"></p><div class="row"><button id="syncNow" data-ro-ok>Synchroniser</button><button class="ghost" id="logoutBtn" data-ro-ok>Se déconnecter</button></div>`
  :`<form id="loginForm" class="stackc" data-ro-ok><label class="fld">E-mail<input type="email" id="lgEmail" autocomplete="username" required></label><label class="fld">Mot de passe<input type="password" id="lgPass" autocomplete="current-password" required minlength="6"></label><button class="pri wide" type="submit">Se connecter</button></form><p class="note" id="syncState" style="margin:10px 0 0">Accès réservé à l’équipe Maison Habanero.</p>`;setPill()}
async function fetchRemote(){const{data,error}=await sb.from('team_state').select('data').eq('id','maison-habanero').maybeSingle();if(error)throw error;return data?data.data:null}
function adopt(d){S=d;fixState();try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}renderKeep()}
async function sync(){
  if(!sb||!user||busy)return;if(!navigator.onLine){setPill();return}busy=true;
  try{const R=await fetchRemote();const rt=+(R&&R.savedAt)||0,bt=+(BASE&&BASE.savedAt)||0,localCh=pending()||!BASE;
    const localEmpty=!(S.recipes||[]).length,remoteEmpty=!R||!(R.recipes||[]).length;
    if(remoteEmpty&&localEmpty){syncErr('Connecté. Importe le fichier de données dans Réglages pour commencer.');busy=false;return}
    if(remoteEmpty){if(!RO())await upload(null)}
    else if(localEmpty||!localCh||RO()){if(rt!==(+S.savedAt||0)){adopt(R);flash('Données mises à jour')}setBase(R)}
    else if(!BASE){if((+S.savedAt||0)>rt)await upload(R,'Mise à jour depuis '+(user.email||'un appareil'));else{adopt(R);setBase(R)}}
    else if(rt===bt){await upload(BASE)}
    else{const m=merge(BASE,S,R);m.savedAt=Math.max(Date.now(),rt+1);const desc=describe(BASE,S);adopt(m);await upload(R,desc);flash('Modifications de l’équipe fusionnées')}
    localStorage.setItem(SYNCKEY,Date.now());
  }catch(e){syncErr(e&&e.code==='42501'?'Ce compte ne peut pas modifier les données.':'Synchronisation impossible pour le moment.')}
  busy=false;setPill()}
async function upload(prev,desc){
  const summary=desc??describe(prev,S);const{error}=await sb.from('team_state').upsert({id:'maison-habanero',data:S,updated_at:new Date().toISOString(),updated_by:user.email});
  if(error)throw error;setBase(S);
  if(histOK&&summary){const r=await sb.from('team_history').insert({email:user.email.toLowerCase(),summary:summary.slice(0,1000)});if(r.error)histOK=false}}
function schedulePush(){if(!user||RO())return;clearTimeout(pushT);setPill();pushT=setTimeout(sync,1500)}
async function loadRole(){role='editeur';try{const{data,error}=await sb.from('team_members').select('role').eq('email',user.email.toLowerCase()).maybeSingle();if(!error&&data&&data.role)role=data.role}catch(e){}}
async function initSync(){
  if(!CFG.url||!CFG.anonKey||!window.supabase){renderSync();return}
  sb=window.supabase.createClient(CFG.url,CFG.anonKey,{auth:{persistSession:true,autoRefreshToken:true}});
  const{data}=await sb.auth.getSession();user=data.session?data.session.user:null;if(user)await loadRole();renderSync();renderAll();if(user)sync();
  sb.auth.onAuthStateChange(async(ev,ses)=>{const was=user;user=ses?ses.user:null;if(!!was!==!!user){if(user)await loadRole();renderSync();renderAll();if(user)sync()}});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync();wakeCheck()});
  setInterval(()=>{if(document.visibilityState==='visible')sync()},60000);
}
addEventListener('online',()=>{setPill();sync()});addEventListener('offline',setPill);

/* ---------- Équipe et historique ---------- */
async function renderTeam(){const el=document.getElementById('teamBox');if(!el)return;
  if(!sb||!user){el.innerHTML='<p class="note" style="margin:0">Connecte-toi pour voir l’équipe.</p>';return}
  const{data,error}=await sb.from('team_members').select('*').order('email');
  if(error||!data){el.innerHTML='<p class="note" style="margin:0">Liste de l’équipe indisponible. Lance la mise à jour SQL « équipe » dans Supabase.</p>';return}
  members=data;const adm=role==='admin',hasRole=data.length&&'role' in data[0];
  const RL={admin:'Administrateur',editeur:'Peut modifier',lecteur:'Lecture seule'};
  el.innerHTML=`<div class="list" style="box-shadow:none;border:1px solid var(--line)">${data.map(m=>`<div class="li"><div class="m"><b style="font-size:14.5px">${esc(m.email)}</b>${!adm?`<small>${RL[m.role]||'Peut modifier'}</small>`:''}</div>${adm&&hasRole?`<select data-mrole="${esc(m.email)}" style="width:auto;min-height:38px;padding:4px 8px;font-size:14px" data-ro-ok ${m.email===user.email.toLowerCase()?'disabled':''}>${Object.entries(RL).map(([k,v])=>`<option value="${k}" ${m.role===k?'selected':''}>${v}</option>`).join('')}</select>${m.email===user.email.toLowerCase()?'':`<button class="x" data-mdel="${esc(m.email)}" data-ro-ok aria-label="Retirer ${esc(m.email)}">×</button>`}`:''}</div>`).join('')}</div>
  ${adm?`<form id="addMember" class="stackc" style="margin-top:12px" data-ro-ok><div class="fgrid"><label class="fld">E-mail<input type="email" id="amE" required></label><label class="fld">Droits<select id="amR"><option value="editeur">Peut modifier</option><option value="lecteur">Lecture seule</option><option value="admin">Administrateur</option></select></label></div><button class="wide" type="submit">Ajouter à l’équipe</button></form><p class="note" style="margin:8px 0 0">Crée aussi son mot de passe dans Supabase : Authentication, Users, Add user.</p>`:''}
  ${!hasRole?'<p class="note" style="margin:8px 0 0">Les droits par personne arrivent après la mise à jour SQL « équipe ».</p>':''}`;}
async function renderHistory(){const el=document.getElementById('histBox');if(!el)return;
  if(!sb||!user){el.innerHTML='<p class="note" style="margin:0">Connecte-toi pour voir l’historique.</p>';return}
  const{data,error}=await sb.from('team_history').select('at,email,summary').order('at',{ascending:false}).limit(40);
  if(error){el.innerHTML='<p class="note" style="margin:0">Historique indisponible. Lance la mise à jour SQL « équipe » dans Supabase.</p>';return}
  el.innerHTML=data.length?data.map(h=>`<div class="hi"><small>${new Date(h.at).toLocaleString('fr-BE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})} · ${esc(h.email)}</small><div>${esc(h.summary)}</div></div>`).join(''):'<p class="note" style="margin:0">Aucune modification enregistrée pour l’instant.</p>'}
function applyRO(){document.body.classList.toggle('ro',RO());const n=document.getElementById('roNote');if(n)n.hidden=!RO();
  if(!RO())return;document.querySelectorAll('main input,main select,main button,main textarea').forEach(el=>{if(!el.closest('[data-ro-ok]')&&!el.closest('#weigh')&&!el.hasAttribute('data-ro-ok')&&!el.dataset.buymode)el.disabled=true})}

/* ---------- Enregistrement local ---------- */
let saveT;
function persist(){S.savedAt=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S));flash(user?'Enregistré':'Enregistré sur cet appareil')}catch(e){flash('Impossible d’enregistrer sur cet appareil')}schedulePush()}
function flash(m){const el=document.getElementById('status');el.textContent=m;el.classList.add('on');clearTimeout(flash.t);flash.t=setTimeout(()=>el.classList.remove('on'),2200)}
function renderKeep(){const open=[...document.querySelectorAll('details[data-ri][open]')].map(d=>d.dataset.ri);const lots=[...document.querySelectorAll('#lots details[open]')].map(d=>d.dataset.lotd);const y=scrollY;renderAll();open.forEach(i=>{const d=document.querySelector(`details[data-ri="${i}"]`);if(d)d.open=true});lots.forEach(id=>{const d=document.querySelector(`[data-lotd="${CSS.escape(id)}"]`);if(d)d.open=true});scrollTo(0,y)}
function changed(full){if(RO())return;clearTimeout(saveT);saveT=setTimeout(persist,400);if(full)renderKeep();else{renderResults();applyRO()}}

document.addEventListener('input',e=>{if(e.target.closest('#printView')){layoutLabels();return}
  const t=e.target,d=t.dataset,v=t.type==='checkbox'?t.checked:t.type==='number'?(t.value===''?0:+t.value):t.value;
  if(t.closest('#lotForm')||t.closest('#shipForm')||t.closest('#printView'))return;
  if(t.id==='wKg')return;
  if(t.id==='traceQ'){traceQ=t.value;renderTrace();return}
  if(d.lqc){const[id,k]=d.lqc.split('|');const l=S.lots.find(x=>x.id===id);if(l){l.qc=l.qc||{};if(t.value==='')delete l.qc[k];else l.qc[k]=k==='seal'?t.value:+t.value;refreshBadge(id);clearTimeout(saveT);saveT=setTimeout(persist,400)}return}
  if(d.lin){const[id,k,f]=d.lin.split('|');const l=S.lots.find(x=>x.id===id);if(l){l.inLots=l.inLots||{};const v=l.inLots[k]=l.inLots[k]||{};if(t.value)v[f]=t.value;else delete v[f];if(!Object.keys(v).length)delete l.inLots[k];clearTimeout(saveT);saveT=setTimeout(persist,400)}return}
  if(d.chn!==undefined){S.channels[+d.chn].name=t.value;clearTimeout(saveT);saveT=setTimeout(persist,400);return}
  if(d.chp){const[i,f]=d.chp.split('|');if(t.value==='')delete S.channels[+i].p[f];else S.channels[+i].p[f]=Math.max(0,+t.value);clearTimeout(saveT);saveT=setTimeout(persist,400);return}
  if(d.fc){const[i,k]=d.fc.split('|');S.fixedCosts[+i][k]=k==='v'?Math.max(0,+t.value||0):t.value;clearTimeout(saveT);saveT=setTimeout(persist,400);return}
  if(d.qclim){if(t.value==='')S.qcLim[d.qclim]='';else S.qcLim[d.qclim]=+t.value;clearTimeout(saveT);saveT=setTimeout(persist,400);document.querySelectorAll('[data-badge]').forEach(b=>refreshBadge(b.dataset.badge));return}
  if(d.plan){(S.plan[d.plan]=S.plan[d.plan]||{})[d.f]=Math.max(0,Math.round(v));changed()}
  else if(d.price){if(t.value==='')delete S.prices[d.price];else S.prices[d.price]=Math.max(0,+t.value);clearTimeout(saveT);saveT=setTimeout(persist,400)}
  else if(d.pprice){const[i,k]=d.pprice.split(':');if(S.formats[+i])S.formats[+i][k]=Math.max(0,+t.value||0);clearTimeout(saveT);saveT=setTimeout(persist,400)}
  else if(d.packq){if(t.value==='')delete S.packQty[d.packq];else S.packQty[d.packq]=Math.max(0,Math.round(+t.value));clearTimeout(saveT);saveT=setTimeout(persist,400)}
  else if(d.stock){if(t.value===''||+t.value===0)delete S.stock[d.stock];else S.stock[d.stock]=Math.max(0,+t.value);clearTimeout(saveT);saveT=setTimeout(persist,400)}
  else if(d.sup!==undefined){if(t.value.trim())S.suppliers[d.sup]=t.value.trim();else delete S.suppliers[d.sup];clearTimeout(saveT);saveT=setTimeout(persist,400)}
  else if(d.cost){S.cost=S.cost||{};S.cost[d.cost]=Math.max(0,v);changed()}
  else if(d.sale){S.cost=S.cost||{};S.cost.sale=S.cost.sale||{};S.cost.sale[d.sale]=t.value===''?'':Math.max(0,+t.value);changed()}
  else if(t.id==='loss'){S.loss=Math.max(0,v);changed()}
  else if(d.fmt!==undefined){S.formats[+d.fmt][d.k]=v;changed()}
  else if(d.r!==undefined){const r=S.recipes[+d.r];if(d.i!==undefined)r.ings[+d.i][d.k]=v;else r[d.k]=v;
    if(d.k==='name'||d.k==='color'||d.k==='desc'){const s=t.closest('details').querySelector('summary');s.innerHTML=recipeHead(r)}
    changed()}
});
document.addEventListener('change',e=>{const t=e.target;setTimeout(()=>onChange(t),0)});
function onChange(t){const d=t.dataset;
  if(t.id==='wKg'){const r=S.recipes.find(x=>x.id===W.rid);const cl=r?r.ings.filter(i=>i.p).reduce((a,i)=>a+(+i.g||0),0):0;if(cl&&+t.value>0){W.n=Math.round(+t.value*1000/cl*1000)/1000;saveW();renderAtelier()}return}
  if(t.closest('#printView')){layoutLabels();return}
  if(d.lqc&&t.tagName==='SELECT'){const[id]=d.lqc.split('|');const l=S.lots.find(x=>x.id===id);if(l){l.qc=l.qc||{};if(t.value)l.qc.seal=t.value;else delete l.qc.seal;refreshBadge(id);persist()}return}
  if(d.qclim){renderStock();return}
  if(d.chn!==undefined||d.chp||d.fc){renderRentab();applyRO();if(d.chn!==undefined)renderStock();return}
  if(d.fmt!==undefined&&d.k==='name')changed(true);else if(d.price||d.packq||d.stock||d.pprice)changed(!!d.pprice);else if(d.sup!==undefined){changed();renderSuppliers()}
  else if(t.id==='importFile')importFile(t);
  else if(d.rem!==undefined){S.reminders[+d.rem].d=Math.max(0,Math.round(+t.value||0));changed();renderReminders();applyRO()}
  else if(t.id==='prodDate'){S.prodDate=t.value;changed();renderReminders();applyRO()}
  else if(t.id==='lfR'){const r=S.recipes.find(x=>x.id===t.value);if(r){document.getElementById('lfF').value=r.yieldFmt;document.getElementById('lfP').placeholder=nf((+document.getElementById('lfB').value||1)*(+r.yieldPots||0))}}
  else if(d.mrole&&sb){sb.from('team_members').update({role:t.value}).eq('email',d.mrole).then(r=>{flash(r.error?'Modification refusée':'Droits mis à jour');renderTeam()})}}
document.addEventListener('submit',async e=>{
  if(e.target.id==='loginForm'){e.preventDefault();const{error}=await sb.auth.signInWithPassword({email:document.getElementById('lgEmail').value.trim(),password:document.getElementById('lgPass').value});
    if(error)syncErr(error.message.includes('confirm')?'Confirme d’abord ton e-mail, puis reconnecte-toi.':'E-mail ou mot de passe incorrect.')}
  else if(e.target.id==='addMember'){e.preventDefault();const em=document.getElementById('amE').value.trim().toLowerCase(),rl=document.getElementById('amR').value;
    const{error}=await sb.from('team_members').insert({email:em,role:rl});flash(error?(error.code==='23505'?'Déjà dans l’équipe':'Ajout refusé'):'Ajouté à l’équipe');renderTeam()}});
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(b.id==='logoutBtn'){await sb.auth.signOut();user=null;role='editeur';renderSync();renderAll();return}
  if(b.id==='syncNow'){await sync();if(tab()==='reglages')renderHistory();return}
  if(d.buymode){buyMode=d.buymode;document.querySelectorAll('[data-buymode]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.buymode===buyMode));renderResults();applyRO();return}
  if(d.share!==undefined){const its=(window.__sup||new Map()).get(d.share)||[];const txt=`Bonjour,\n\nVoici notre commande Maison Habanero :\n${its.map(i=>'- '+i.n+(i.q?' : '+i.q:'')).join('\n')}\n\nMerci de nous confirmer le prix et la date de livraison.\n\nMaison Habanero`;
    try{if(navigator.share){await navigator.share({title:'Commande Maison Habanero',text:txt})}else{await navigator.clipboard.writeText(txt);flash('Commande copiée')}}catch(err){if(err&&err.name!=='AbortError'){try{await navigator.clipboard.writeText(txt);flash('Commande copiée')}catch(e2){flash('Partage impossible')}}}return}
  if(b.id==='icsBtn'){const ics=icsFile();if(!ics)return;const file=new File([ics],'rappels-production-maison-habanero.ics',{type:'text/calendar'});
    try{if(navigator.canShare&&navigator.canShare({files:[file]})&&/iPhone|iPad|Android/.test(navigator.userAgent)){await navigator.share({files:[file],title:'Rappels de production'});return}}catch(err){if(err&&err.name==='AbortError')return}
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);return}
  if(d.wr!==undefined){W.rid=d.wr;W.done=[];saveW();renderAtelier();return}
  if(d.wn!==undefined){W.n=Math.max(0.5,Math.round(((+W.n||1)+ +d.wn)*2)/2);saveW();renderAtelier();return}
  if(d.wi!==undefined){const i=+d.wi;W.done=W.done.includes(i)?W.done.filter(x=>x!==i):[...W.done,i];saveW();renderAtelier();if(navigator.vibrate)navigator.vibrate(15);return}
  if(d.wreset!==undefined){W.done=[];saveW();renderAtelier();return}
  if(d.wfinish!==undefined){const lf=document.getElementById('lotForm');lf.dataset.open='1';renderAtelier();const det=document.getElementById('lotDet');det.scrollIntoView({behavior:'smooth',block:'start'});setTimeout(()=>document.getElementById('lfP').focus(),350);return}
  if(b.id==='lfSave'){if(RO())return;const rid=document.getElementById('lfR').value,date=document.getElementById('lfD').value||today(),bt=Math.max(0,+document.getElementById('lfB').value||0),pots=Math.max(0,Math.round(+document.getElementById('lfP').value||0)),fmt=document.getElementById('lfF').value,ded=document.getElementById('lfS').checked;
    if(!pots){flash('Indique le nombre de pots obtenus');document.getElementById('lfP').focus();return}
    const r=S.recipes.find(x=>x.id===rid);const lot={id:'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),no:lotNo(rid,date),rid,name:r?r.name:'',date,ddm:addMonths(date,12),batches:bt,pots,fmt,at:Date.now(),by:user?user.email:''};
    if(ded&&r){r.ings.forEach(i=>{const k=norm(i.n);if(k&&S.stock[k]>0)S.stock[k]=Math.max(0,Math.round((S.stock[k]-(+i.g||0)*bt/1000)*100)/100)});['jar','lid','lab:'+rid,'labLid'].forEach(t=>{const k=fmt+':'+t;if(S.stock[k]>0)S.stock[k]=Math.max(0,S.stock[k]-pots)});const f=S.formats.find(x=>x.id===fmt);const k=fmt+':carton';if(f&&f.perCarton>0&&S.stock[k]>0)S.stock[k]=Math.max(0,S.stock[k]-Math.ceil(pots/f.perCarton))}
    S.lots.push(lot);W.done=[];saveW();document.getElementById('lotForm').dataset.open='';changed(true);flash('Lot '+lot.no+' enregistré');const dd=document.querySelector(`[data-lotd="${CSS.escape(lot.id)}"]`);if(dd){dd.open=true;dd.scrollIntoView({behavior:'smooth',block:'start'})}return}
  if(d.dellot!==undefined){if(d.sure!=='1'){b.dataset.sure='1';b.textContent='Confirmer la suppression';return}S.lots=S.lots.filter(l=>l.id!==d.dellot);S.shipments=S.shipments.filter(x=>x.lotId!==d.dellot);changed(true);return}
  if(d.print!==undefined){printLabels(d.print);return}
  if(d.rch!==undefined){rentCh=d.rch;renderRentab();applyRO();return}
  if(d.addfc!==undefined){S.fixedCosts.push({id:'f'+Date.now().toString(36),n:'',v:0});changed(true);return}
  if(d.delfc!==undefined){S.fixedCosts.splice(+d.delfc,1);changed(true);return}
  if(b.id==='addCh'){S.channels.push({id:'c'+Date.now().toString(36),n:'',name:'Nouveau canal',p:{}});changed(true);return}
  if(d.delch!==undefined){if(S.channels.length<2){flash('Il faut au moins un canal');return}if(d.sure!=='1'){b.dataset.sure='1';b.textContent='Suppr. ?';b.style.width='auto';b.style.fontSize='13px';return}S.channels.splice(+d.delch,1);changed(true);return}
  if(b.id==='plClose'){document.getElementById('printView').hidden=true;return}
  if(b.id==='plPrint'){layoutLabels();window.print();return}
  if(b.id==='shSave'){if(RO())return;const c=document.getElementById('shC').value.trim(),lid=document.getElementById('shL').value,n=Math.round(+document.getElementById('shP').value||0),dt=document.getElementById('shD').value||today();const l=S.lots.find(x=>x.id===lid);
    if(!c){flash('Indique le client');document.getElementById('shC').focus();return}if(!n){flash('Indique le nombre de pots');document.getElementById('shP').focus();return}if(l&&n>lotRem(l)){flash('Il ne reste que '+nf(lotRem(l))+' pots dans ce lot');return}
    S.shipments.push({id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),date:dt,client:c,lotId:lid,pots:n,ch:(document.getElementById('shK')||{}).value||'',at:Date.now(),by:user?user.email:''});changed(true);flash('Sortie enregistrée');return}
  if(d.delship!==undefined){if(d.sure!=='1'){b.dataset.sure='1';b.textContent='Suppr. ?';b.style.width='auto';b.style.fontSize='13px';return}S.shipments=S.shipments.filter(x=>x.id!==d.delship);changed(true);return}
  if(d.useyield!==undefined){S.recipes[+d.useyield].yieldPots=+d.v;changed(true);flash('Rendement mis à jour');return}
  if(d.mdel!==undefined){if(d.sure!=='1'){b.dataset.sure='1';b.textContent='Retirer ?';b.style.width='auto';b.style.fontSize='14px';return}const{error}=await sb.from('team_members').delete().eq('email',d.mdel);flash(error?'Suppression refusée':'Retiré de l’équipe');renderTeam();return}
  if(d.packreset){delete S.packQty[d.packreset];changed();return}
  if(d.preset!==undefined){S.recipes.forEach(r=>{S.plan[r.id]={}});changed(true)}
  else if(d.addIng!==undefined){S.recipes[+d.addIng].ings.push({n:'',g:0});changed(true)}
  else if(d.delIng){const[ri,ii]=d.delIng.split(':').map(Number);S.recipes[ri].ings.splice(ii,1);changed(true)}
  else if(d.delR!==undefined){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Confirmer la suppression';return}const r=S.recipes.splice(+d.delR,1)[0];delete S.plan[r.id];changed(true)}
  else if(b.id==='addRecipe'){const id='r'+Date.now().toString(36);S.recipes.push({id,name:'NOUVELLE RECETTE',desc:'',color:'#8a5cf6',yieldPots:50,yieldFmt:'f125',ings:[{n:'',g:0,p:true}]});S.plan[id]={};changed(true);const ds=document.querySelectorAll('#recipes details');const last=ds[ds.length-1];if(last){last.open=true;last.scrollIntoView({block:'start'})}}
  else if(b.id==='copyBtn'){const C=window.__last;const dc=v=>v.toFixed(2).replace('.',',');const txt=['Ingrédient\tkg à commander\tCoût HT €\tFournisseur',...C.list.map(x=>`${x.n}\t${dc(x.order)}\t${x.oc==null?'':dc(x.oc)}\t${x.sup}`),'','Article\tQuantité\tCoût HT €\tFournisseur',...C.packList.map(x=>`${x.n}\t${x.q}\t${dc(x.c)}\t${x.sup}`)].join('\n');
    try{await navigator.clipboard.writeText(txt);flash('Liste copiée')}catch(err){flash('Copie refusée par le téléphone')}}
  else if(b.id==='exportBtn'){const blob=new Blob([JSON.stringify(S,null,1)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='maison-habanero-production-'+new Date().toLocaleDateString('fr-BE').replace(/\//g,'-')+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
  else if(b.id==='resetBtn'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Confirmer : revenir aux données d’origine';return}S=structuredClone(DEFAULT);fixState();persist();renderAll();b.dataset.sure='';b.textContent='Revenir aux données d’origine'}
});
async function importFile(inp){const f=inp.files&&inp.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!d||d.v!==1||!Array.isArray(d.recipes)||!Array.isArray(d.formats))throw 0;S=d;fixState();persist();renderAll();flash('Données importées')}catch(e){flash('Fichier non reconnu')}inp.value=''}
document.addEventListener('toggle',e=>{if(e.target.id==='lotDet')document.getElementById('lotForm').dataset.open=e.target.open?'1':''},true);
addEventListener('hashchange',()=>{renderAll();scrollTo(0,0)});
renderAll();setPill();initSync();
if('serviceWorker' in navigator)addEventListener('load',()=>{navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')r.update()})}).catch(()=>{});let rl=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(rl||!navigator.serviceWorker.controller)return;rl=true;location.reload()})});
}
