{
const KEY='mh-prod-state-v1';
const DEFAULT=window.MH_DEFAULT_STATE;
let S;
try{const d=JSON.parse(localStorage.getItem(KEY)||'null');S=d&&d.v===1?d:structuredClone(DEFAULT)}catch(e){S=structuredClone(DEFAULT)}
S.formats.forEach(f=>{const e=DEFAULT.formats.find(x=>x.id===f.id);if(e)for(const k of['palJar','palLid','palShip'])if(f[k]===undefined&&e[k]!==undefined)f[k]=e[k]});
if(!S.cost)S.cost=structuredClone(DEFAULT.cost);
const nf=(x,d=0)=>Number(x||0).toLocaleString('fr-BE',{maximumFractionDigits:d,minimumFractionDigits:d});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const kg=g=>g/1000;
const fmtKg=g=>{const k=kg(g);return k>=1000?nf(k/1000,2)+' t':k>=10?nf(k,0)+' kg':nf(k,2)+' kg'};
const lotG=r=>{const f=S.formats.find(x=>x.id===r.yieldFmt);return r.yieldPots>0&&f?r.yieldPots*(+f.g||0):(+r.yieldG||0)};
const eur=x=>nf(x,2)+' €';
const price=n=>{const v=(S.prices||{})[norm(n)];return v===undefined||v===''?null:+v};
const col=c=>/^#[0-9a-f]{6}$/i.test(c)?c:'#999999';

function calc(){
  const L=1+(+S.loss||0)/100,per=[],buy=new Map(),fmt={};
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
  let cartons=0,pallets=0,packCost=0;const OV=S.packQty||{},packList=[];
  const pack=S.formats.map(f=>{const n=fmt[f.id].pots,c=f.perCarton>0?Math.ceil(n/f.perCarton):0,p=f.perPallet>0?Math.ceil(c/f.perPallet):0;const pj=+f.palJar||0,pl=+f.palLid||0;let pal=0,jq=n,lq=n;if(n>0&&pj>0){pal=Math.max(Math.ceil(n/pj),pl>0?Math.ceil(n/pl):0);jq=pal*pj;lq=pl>0?pal*pl:n}
    let pc=0;if(n>0){const fn=f.name.toLowerCase();
      const byR=per.map(q=>{const m=Math.max(0,+((S.plan[q.r.id]||{})[f.id])||0);return m?q.r.name+' '+nf(m):''}).filter(Boolean).join(', ');
      const items=[['jar','Bocaux',jq,f.pJar,pal?nf(pal)+' palette'+(pal>1?'s':'')+' fournisseur de '+nf(pj)+' bocaux':''],['lid','Couvercles',lq,f.pLid,pal&&pl?nf(pal)+' palette'+(pal>1?'s':'')+' fournisseur de '+nf(pl)+' couvercles':''],['lab','Étiquettes pot',n,f.pLab,byR],['labLid','Étiquettes couvercle',n,f.pLabLid,''],['carton','Cartons',c,f.pCarton,(+f.perCarton||0)+' pots par carton']];
      if(pal&&+f.palShip)items.push(['ship','Livraison palette',pal,f.palShip,'par palette de bocaux et couvercles']);
      items.forEach(([t,lb,auto,pu,note])=>{const key=f.id+':'+t,o=OV[key],q=o===undefined||o===''?auto:Math.max(0,+o);const it={key,n:lb+', '+fn,q,auto,man:q!==auto||(o!==undefined&&o!==''),pu:+pu||0,c:q*(+pu||0),note};packList.push(it);pc+=it.c});
      if(+f.fixed){packList.push({n:'Port et livraison, '+fn,q:1,pu:+f.fixed,c:+f.fixed,note:'compté une fois'});pc+=+f.fixed}}
    packCost+=pc;cartons+=c;pallets+=p;return{f,n,c,p,pc,pal,jq,lq}});
  const CO=S.cost||{},perKg=+CO.perKgChili||0,fixedO=+CO.fixed||0,sale=CO.sale||{};
  const perPot={};pack.forEach(x=>{perPot[x.f.id]=x.n?x.pc/x.n:0});
  const revRows=per.map(q=>{const pl=S.plan[q.r.id]||{};let pk=0,sv=0;S.formats.forEach(f=>{const n=Math.max(0,+pl[f.id]||0);pk+=n*(perPot[f.id]||0);sv+=n*(+sale[f.id]||0)});
    const ch=q.rows.filter(i=>i.p).reduce((a,i)=>a+i.g,0)/1000,sub=ch*perKg+(pots?fixedO*q.rp/pots:0);return{r:q.r,pots:q.rp,ing:q.cost,pack:pk,sub,tot:q.cost+pk+sub,sale:sv}});
  const rev={rows:revRows,sub:revRows.reduce((a,x)=>a+x.sub,0),total:revRows.reduce((a,x)=>a+x.tot,0),sale:revRows.reduce((a,x)=>a+x.sale,0)};
  const ingCost=per.reduce((s,p)=>s+p.cost,0),missing=list.filter(b=>price(b.n)==null).map(b=>b.n);
  return{palJ:pack.reduce((s,x)=>s+x.pal,0),per,list,packList,rev,finG,chiliG,pots,pack,cartons,pallets,packCost,ingCost,missing,rawG:list.reduce((s,b)=>s+b.g,0)};
}

const TABS=[['plan','Plan'],['achats','Achats'],['revient','Coût'],['recettes','Recettes'],['reglages','Réglages']];
function tab(){const h=location.hash.slice(1);return TABS.some(t=>t[0]===h)?h:'plan'}
const CHEV='<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const FMTK=[['g','Poids net (g)','0.1'],['perCarton','Pots par carton','1'],['perPallet','Cartons par palette','1'],['pJar','Bocal €','0.001'],['pLid','Couvercle €','0.001'],['pLab','Étiquette pot €','0.001'],['pLabLid','Étiquette couvercle €','0.001'],['pCarton','Carton €','0.001'],['palJar','Bocaux par palette fourn.','1'],['palLid','Couvercles par palette fourn.','1'],['palShip','Livraison palette €','0.01'],['fixed','Port fixe €','0.01']];
function recipeHead(r){return `<span class="dot" style="--c:${col(r.color)}"></span><span class="t"><b>${esc(r.name)}</b><small>${esc(r.desc)}</small></span>${CHEV}`}

function renderAll(){
  const t=tab();
  document.querySelectorAll('.tabs a').forEach(a=>a.setAttribute('aria-current',a.getAttribute('href')==='#'+t?'page':'false'));
  document.querySelectorAll('[data-view]').forEach(v=>v.hidden=v.dataset.view!==t);
  document.getElementById('planTable').innerHTML=S.recipes.map(r=>`<div class="card rc" style="--c:${col(r.color)}"><div class="rh"><div><b>${esc(r.name)}</b><small>${esc(r.desc)}</small></div><div class="fin" data-fin="${esc(r.id)}"></div></div>
    <div class="fgrid">${S.formats.map(f=>`<label class="fld">${esc(f.name)}<input type="number" min="0" step="1" inputmode="numeric" data-plan="${esc(r.id)}" data-f="${esc(f.id)}" value="${+((S.plan[r.id]||{})[f.id])||0}"></label>`).join('')}</div></div>`).join('')
    +`<div class="tot"><div>Total <span id="ftots"></span></div><div class="tn" id="finTot"></div></div>`;
  document.getElementById('loss').value=+S.loss||0;
  document.getElementById('costCtl').innerHTML=`<label class="fld">Sous-traitance €/kg piment<input type="number" min="0" step="0.01" inputmode="decimal" data-cost="perKgChili" value="${+(S.cost||{}).perKgChili||0}"></label>
    <label class="fld">Autres frais fixes €<input type="number" min="0" step="1" inputmode="decimal" data-cost="fixed" value="${+(S.cost||{}).fixed||0}"></label>
    ${S.formats.map(f=>`<label class="fld">Prix de vente, ${esc(f.name.toLowerCase())}<input type="number" min="0" step="0.01" inputmode="decimal" data-sale="${esc(f.id)}" value="${esc(((S.cost||{}).sale||{})[f.id]??'')}" placeholder="facultatif"></label>`).join('')}`;
  document.getElementById('recipes').innerHTML=S.recipes.map(recipeEditor).join('');
  document.getElementById('formats').innerHTML=S.formats.map((f,i)=>`<div class="card"><label class="fld" style="margin-bottom:12px">Nom du format<input data-fmt="${i}" data-k="name" value="${esc(f.name)}" style="font-weight:700"></label>
    <div class="fgrid">${FMTK.map(([k,l,s])=>`<label class="fld">${l}<input type="number" min="0" step="${s}" inputmode="decimal" data-fmt="${i}" data-k="${k}" value="${+f[k]||0}"></label>`).join('')}</div></div>`).join('');
  renderResults();
}

function recipeEditor(r,ri){
  return `<details class="card" data-ri="${ri}"><summary>${recipeHead(r)}</summary>
  <div class="fgrid"><label class="fld full">Nom<input data-r="${ri}" data-k="name" value="${esc(r.name)}"></label>
  <label class="fld full">Description<input data-r="${ri}" data-k="desc" value="${esc(r.desc)}"></label>
  <label class="fld">Pots par lot<input type="number" min="1" inputmode="numeric" data-r="${ri}" data-k="yieldPots" value="${+r.yieldPots||0}"></label>
  <label class="fld">Format<select data-r="${ri}" data-k="yieldFmt">${S.formats.map(f=>`<option value="${esc(f.id)}" ${f.id===r.yieldFmt?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label>
  <label class="fld">Couleur<input type="color" data-r="${ri}" data-k="color" value="${col(r.color)}"></label></div>
  <div class="ings"><div class="ingh"><span>Ingrédient</span><span style="text-align:right">g / lot</span><span>Type</span><span></span></div>
  ${r.ings.map((i,ii)=>`<div class="ingr"><input data-r="${ri}" data-i="${ii}" data-k="n" value="${esc(i.n)}" aria-label="Ingrédient" placeholder="Ingrédient"><input type="number" min="0" step="any" inputmode="decimal" data-r="${ri}" data-i="${ii}" data-k="g" value="${+i.g||0}" aria-label="Grammes par lot"><label class="tg"><input type="checkbox" data-r="${ri}" data-i="${ii}" data-k="p" ${i.p?'checked':''}>Piment</label><button class="x" data-del-ing="${ri}:${ii}" aria-label="Retirer ${esc(i.n)}">×</button></div>`).join('')}</div>
  <div class="row" style="margin-top:12px;justify-content:space-between"><button data-add-ing="${ri}">+ Ingrédient</button><button class="ghost" data-del-r="${ri}">Supprimer la recette</button></div></details>`;
}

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
  document.getElementById('buySum').innerHTML=C.pots?`<div class="tiles" style="margin-top:0"><div class="tile"><b>${esc(eur(C.ingCost))}</b><span>ingrédients</span></div><div class="tile"><b>${esc(eur(C.packCost))}</b><span>emballages</span></div></div>
    <div class="tot" style="margin-top:10px"><div>Total achats <span>HT</span></div><div class="tn">${esc(eur(C.packCost+C.ingCost))}</div></div>`:'';
  document.getElementById('buy').innerHTML=C.list.length?`<div class="list">${C.list.map(b=>{const pr=price(b.n);return `<div class="li${b.p?' chili':''}"><div class="m"><b>${esc(b.n)}</b><small>${esc(b.from.join(', '))}</small></div><div class="q"><b>${nf(kg(b.g),1)} kg</b><small>${pr==null?'prix ?':esc(eur(pr*kg(b.g)))}</small></div><label class="price"><input type="number" min="0" step="0.01" inputmode="decimal" data-price="${esc(b.k)}" value="${pr==null?'':pr}" placeholder="?" aria-label="Prix ${esc(b.n)} en euros par kilo"><span>€/kg</span></label></div>`}).join('')}
    <div class="li sum"><div class="m"><b>Total ingrédients</b><small>${nf(kg(C.rawG),1)} kg</small></div><div class="q"><b>${esc(eur(C.ingCost))}</b></div></div></div>${C.missing.length?`<p class="note" style="margin:8px 4px">Prix manquant : ${esc(C.missing.join(', '))}.</p>`:''}`:`<div class="card note">Aucun pot prévu : remplis le plan de production.</div>`;
  document.getElementById('buyPack').innerHTML=C.packList.length?`<div class="list">${C.packList.map(x=>`<div class="li"><div class="m"><b>${esc(x.n.charAt(0).toUpperCase()+x.n.slice(1))}</b><small>${esc(nf(x.pu,x.pu<1?3:2))} € pièce · <b style="display:inline;font-size:inherit;color:var(--ink)">${esc(eur(x.c))}</b>${x.note?' · '+esc(x.note):''}</small>${x.key&&x.man?`<small>Calculé : ${nf(x.auto)} · <button class="ghost" data-packreset="${esc(x.key)}" style="min-height:0;padding:0;font-size:13px">remettre</button></small>`:''}</div>${x.key?`<label class="price" style="width:104px"><input type="number" min="0" step="1" inputmode="numeric" data-packq="${esc(x.key)}" value="${x.q}" aria-label="Quantité ${esc(x.n)}"${x.man?' style="border-color:var(--yel);background:#fff8e6"':''}></label>`:`<div class="q"><b>${nf(x.q)}</b></div>`}</div>`).join('')}
    <div class="li sum"><div class="m"><b>Total emballages</b></div><div class="q"><b>${esc(eur(C.packCost))}</b></div></div></div><p class="note" style="margin:8px 4px">Les quantités sont calculées automatiquement. Tu peux les changer, la case passe alors en jaune.</p>`:'';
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
}


/* ---------- Synchronisation Supabase ---------- */
const CFG=window.MH_SUPABASE||{};let sb=null,user=null,pushT=null,lastRemote=0;
function syncMsg(m){const el=document.getElementById('syncState');if(el)el.textContent=m;if(user)setPill(/^Synchronisé/.test(m),/^Synchronisé/.test(m)?m.replace('Synchronisé à','Synchro'):'Pas synchronisé')}
function setPill(ok,txt){const p=document.getElementById('syncPill');if(!p)return;p.classList.toggle('ok',ok);p.querySelector('span').textContent=txt}
function renderSync(){const box=document.getElementById('syncBox');if(!box)return;setPill(!!user,user?'Synchronisé':'Non connecté');
  if(!sb){box.innerHTML='<p class="note" style="margin:0">Synchronisation pas encore configurée.</p>';setPill(false,'Hors ligne');return}
  box.innerHTML=user?`<div class="rh" style="margin-bottom:6px"><div><small>Connectée</small><b style="font-size:16px;letter-spacing:0">${esc(user.email)}</b></div></div><p class="note" id="syncState" style="margin:0 0 12px"></p><div class="row"><button id="syncNow">Synchroniser</button><button class="ghost" id="logoutBtn">Se déconnecter</button></div>`
  :`<form id="loginForm" class="stackc"><label class="fld">E-mail<input type="email" id="lgEmail" autocomplete="username" required></label><label class="fld">Mot de passe<input type="password" id="lgPass" autocomplete="current-password" required minlength="6"></label><button class="pri wide" type="submit">Se connecter</button></form><p class="note" id="syncState" style="margin:10px 0 0">Accès réservé à l’équipe Maison Habanero.</p>`}
async function pull(){if(!sb||!user)return;const{data,error}=await sb.from('team_state').select('data,updated_at').eq('id','maison-habanero').maybeSingle();
  if(error){syncMsg('Synchronisation impossible pour le moment');return}
  if(!data&&!(S.recipes||[]).length){syncMsg('Connectée. Importe le fichier de données dans Réglages pour commencer.');return}
  if(!data){await push();return}
  const rt=+(data.data&&data.data.savedAt)||0;lastRemote=rt;
  const localEmpty=!(S.recipes||[]).length,remoteEmpty=!((data.data||{}).recipes||[]).length;
  if((rt>(+S.savedAt||0)&&!(remoteEmpty&&!localEmpty))||(localEmpty&&!remoteEmpty)){S=data.data;try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}renderAll();flash('Données mises à jour depuis le cloud')}
  else if(!localEmpty&&(rt<(+S.savedAt||0)||remoteEmpty))await push();
  syncMsg('Synchronisé à '+new Date().toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit'}))}
async function push(){if(!sb||!user)return;const{error}=await sb.from('team_state').upsert({id:'maison-habanero',data:S,updated_at:new Date().toISOString(),updated_by:user.email});
  if(error){syncMsg(error.code==='42501'?'Ce compte ne fait pas partie de l’équipe.':'Pas de connexion : la synchro reprendra plus tard');return}lastRemote=+S.savedAt||0;syncMsg('Synchronisé à '+new Date().toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit'}))}
function schedulePush(){if(!user)return;clearTimeout(pushT);pushT=setTimeout(push,1500)}
async function initSync(){
  if(!CFG.url||!CFG.anonKey||!window.supabase){renderSync();return}
  sb=window.supabase.createClient(CFG.url,CFG.anonKey,{auth:{persistSession:true,autoRefreshToken:true}});
  const{data}=await sb.auth.getSession();user=data.session?data.session.user:null;renderSync();if(user)pull();
  sb.auth.onAuthStateChange((ev,ses)=>{const was=user;user=ses?ses.user:null;if(!!was!==!!user){renderSync();if(user)pull()}});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull()});
  addEventListener('online',()=>{if(user)push()});
}
document.addEventListener('submit',async e=>{if(e.target.id!=='loginForm')return;e.preventDefault();
  const{error}=await sb.auth.signInWithPassword({email:document.getElementById('lgEmail').value.trim(),password:document.getElementById('lgPass').value});
  if(error)syncMsg(error.message.includes('confirm')?'Confirme d’abord ton e-mail (lien reçu par e-mail), puis reconnecte-toi.':'E-mail ou mot de passe incorrect.')});
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='signupBtn'){const em=document.getElementById('lgEmail').value.trim(),pw=document.getElementById('lgPass').value;if(!em||pw.length<6){syncMsg('Entre ton e-mail et un mot de passe d’au moins 6 caractères.');return}
    const{error}=await sb.auth.signUp({email:em,password:pw});syncMsg(error?'Création impossible : '+error.message:'Compte créé. Ouvre l’e-mail de confirmation, puis reviens te connecter ici.')}
  else if(b.id==='logoutBtn'){await sb.auth.signOut();user=null;renderSync()}
  else if(b.id==='syncNow'){await pull()}});

let saveT;
function persist(){S.savedAt=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S));flash(user?'Enregistré':'Enregistré sur cet appareil')}catch(e){flash('Impossible d’enregistrer sur cet appareil')}schedulePush()}
function flash(m){const el=document.getElementById('status');el.textContent=m;el.classList.add('on');clearTimeout(flash.t);flash.t=setTimeout(()=>el.classList.remove('on'),2200)}
function changed(full){clearTimeout(saveT);saveT=setTimeout(persist,400);
  if(full){const open=[...document.querySelectorAll('details[open]')].map(d=>d.dataset.ri);const y=scrollY;renderAll();open.forEach(i=>{const d=document.querySelector(`details[data-ri="${i}"]`);if(d)d.open=true});scrollTo(0,y)}
  else renderResults();}

document.addEventListener('input',e=>{
  const t=e.target,d=t.dataset,v=t.type==='checkbox'?t.checked:t.type==='number'?(t.value===''?0:+t.value):t.value;
  if(d.plan){(S.plan[d.plan]=S.plan[d.plan]||{})[d.f]=Math.max(0,Math.round(v));changed()}
  else if(d.price){S.prices=S.prices||{};if(t.value==='')delete S.prices[d.price];else S.prices[d.price]=Math.max(0,+t.value);clearTimeout(saveT);saveT=setTimeout(persist,400)}
  else if(d.cost){S.cost=S.cost||{};S.cost[d.cost]=Math.max(0,v);changed()}
  else if(d.sale){S.cost=S.cost||{};S.cost.sale=S.cost.sale||{};S.cost.sale[d.sale]=t.value===''?'':Math.max(0,+t.value);changed()}
  else if(d.packq){S.packQty=S.packQty||{};if(t.value==='')delete S.packQty[d.packq];else S.packQty[d.packq]=Math.max(0,Math.round(+t.value));clearTimeout(saveT);saveT=setTimeout(persist,400)}
  else if(t.id==='loss'){S.loss=Math.max(0,v);changed()}
  else if(d.fmt!==undefined){S.formats[+d.fmt][d.k]=v;changed()}
  else if(d.r!==undefined){const r=S.recipes[+d.r];if(d.i!==undefined)r.ings[+d.i][d.k]=v;else r[d.k]=v;
    if(d.k==='name'||d.k==='color'||d.k==='desc'){const s=t.closest('details').querySelector('summary');s.innerHTML=recipeHead(r)}
    changed()}
});
document.addEventListener('change',e=>{const d=e.target.dataset;if(d.fmt!==undefined&&d.k==='name')changed(true);else if(d.price||d.packq)changed();else if(e.target.id==='importFile')importFile(e.target)});
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.preset!==undefined){const n=S.recipes.length||1,big=+d.preset;S.recipes.forEach(r=>{S.plan[r.id]={f30:big?Math.round(100000/n):0,f125:big?Math.round(big/n):0}});changed(true)}
  else if(d.packreset){if(S.packQty)delete S.packQty[d.packreset];changed()}
  else if(d.addIng!==undefined){S.recipes[+d.addIng].ings.push({n:'',g:0});changed(true)}
  else if(d.delIng){const[ri,ii]=d.delIng.split(':').map(Number);S.recipes[ri].ings.splice(ii,1);changed(true)}
  else if(d.delR!==undefined){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Confirmer la suppression';return}const r=S.recipes.splice(+d.delR,1)[0];delete S.plan[r.id];changed(true)}
  else if(b.id==='addRecipe'){const id='r'+Date.now().toString(36);S.recipes.push({id,name:'NOUVELLE RECETTE',desc:'',color:'#8a5cf6',yieldPots:50,yieldFmt:'f125',ings:[{n:'',g:0,p:true}]});S.plan[id]={};changed(true);const ds=document.querySelectorAll('#recipes details');const last=ds[ds.length-1];if(last){last.open=true;last.scrollIntoView({block:'start'})}}
  else if(b.id==='copyBtn'){const C=window.__last;const dc=v=>v.toFixed(2).replace('.',',');const txt=['Ingrédient\tkg\tCoût HT €\tRecettes',...C.list.map(x=>{const pr=price(x.n);return `${x.n}\t${dc(x.g/1000)}\t${pr==null?'':dc(pr*x.g/1000)}\t${x.from.join(', ')}`}),'','Article\tQuantité\tCoût HT €\tDétail',...C.packList.map(x=>`${x.n}\t${x.q}\t${dc(x.c)}\t${x.note}`)].join('\n');
    try{await navigator.clipboard.writeText(txt);flash('Liste copiée')}catch(err){flash('Copie refusée par le téléphone')}}
  else if(b.id==='exportBtn'){const blob=new Blob([JSON.stringify(S,null,1)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='maison-habanero-production-'+new Date().toLocaleDateString('fr-BE').replace(/\//g,'-')+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
  else if(b.id==='resetBtn'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Confirmer : revenir aux données d’origine';return}S=structuredClone(DEFAULT);persist();renderAll();b.dataset.sure='';b.textContent='Revenir aux données d’origine'}
});
async function importFile(inp){const f=inp.files&&inp.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!d||d.v!==1||!Array.isArray(d.recipes)||!Array.isArray(d.formats))throw 0;S=d;persist();renderAll();flash('Données importées')}catch(e){flash('Fichier non reconnu')}inp.value=''}
addEventListener('hashchange',()=>{renderAll();scrollTo(0,0)});
renderAll();initSync();
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
