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
  let cartons=0,pallets=0,packCost=0;
  const pack=S.formats.map(f=>{const n=fmt[f.id].pots,c=f.perCarton>0?Math.ceil(n/f.perCarton):0,p=f.perPallet>0?Math.ceil(c/f.perPallet):0;const pj=+f.palJar||0,pl=+f.palLid||0;let pal=0,jq=n,lq=n;if(n>0&&pj>0){pal=Math.max(Math.ceil(n/pj),pl>0?Math.ceil(n/pl):0);jq=pal*pj;lq=pl>0?pal*pl:n}const pc=n>0?jq*(+f.pJar||0)+lq*(+f.pLid||0)+n*((+f.pLab||0)+(+f.pLabLid||0))+c*(+f.pCarton||0)+pal*(+f.palShip||0)+(+f.fixed||0):0;packCost+=pc;cartons+=c;pallets+=p;return{f,n,c,p,pc,pal,jq,lq}});
  const packList=[];
  pack.forEach(x=>{if(!x.n)return;const f=x.f,fn=f.name;
    const byR=per.map(q=>{const n=Math.max(0,+((S.plan[q.r.id]||{})[f.id])||0);return n?q.r.name+' '+nf(n):''}).filter(Boolean).join(', ');
    [['Bocaux',x.jq,f.pJar,x.pal?nf(x.pal)+' palette'+(x.pal>1?'s':'')+' fournisseur de '+nf(+f.palJar)+' bocaux':''],['Couvercles',x.lq,f.pLid,x.pal&&+f.palLid?nf(x.pal)+' palette'+(x.pal>1?'s':'')+' fournisseur de '+nf(+f.palLid)+' couvercles':''],['Étiquettes pot',x.n,f.pLab,byR],['Étiquettes couvercle',x.n,f.pLabLid,''],['Cartons',x.c,f.pCarton,(+f.perCarton||0)+' pots par carton']]
      .forEach(([n,q,pu,note])=>packList.push({n:n+', '+fn.toLowerCase(),q,pu:+pu||0,c:q*(+pu||0),note}));
    if(x.pal&&+f.palShip)packList.push({n:'Livraison palette, '+fn.toLowerCase(),q:x.pal,pu:+f.palShip,c:x.pal*(+f.palShip),note:'par palette de bocaux et couvercles'});
    if(+f.fixed)packList.push({n:'Port et livraison, '+fn.toLowerCase(),q:1,pu:+f.fixed,c:+f.fixed,note:'compté une fois'});});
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

function renderAll(){
  const t=tab();
  document.querySelectorAll('.tabs a').forEach(a=>a.setAttribute('aria-current',a.getAttribute('href')==='#'+t?'page':'false'));
  document.querySelectorAll('[data-view]').forEach(v=>v.hidden=v.dataset.view!==t);document.body.classList.toggle('on-plan',t==='plan');
  document.getElementById('planTable').innerHTML=`<table class="stack"><thead><tr><th>Recette</th>${S.formats.map(f=>`<th class="num">${esc(f.name)}</th>`).join('')}<th class="num">Produit fini</th></tr></thead>
    <tbody>${S.recipes.map(r=>`<tr><td><span class="dot" style="background:${col(r.color)}"></span><b>${esc(r.name)}</b></td>${S.formats.map(f=>`<td><input type="number" min="0" step="1" inputmode="numeric" data-plan="${esc(r.id)}" data-f="${esc(f.id)}" value="${+((S.plan[r.id]||{})[f.id])||0}" aria-label="${esc(r.name)} ${esc(f.name)}"></td>`).join('')}<td class="num" data-fin="${esc(r.id)}"></td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total</td>${S.formats.map(f=>`<td class="num" data-ftot="${esc(f.id)}"></td>`).join('')}<td class="num" id="finTot"></td></tr></tfoot></table>`;
  document.getElementById('loss').value=+S.loss||0;
  document.getElementById('costCtl').innerHTML=`<label>Sous-traitance (€ HT par kg de piment)<input type="number" min="0" step="0.01" inputmode="decimal" data-cost="perKgChili" value="${+(S.cost||{}).perKgChili||0}"></label>
    <label>Autres frais fixes (€ HT)<input type="number" min="0" step="1" inputmode="decimal" data-cost="fixed" value="${+(S.cost||{}).fixed||0}"></label>
    ${S.formats.map(f=>`<label>Prix de vente HT, ${esc(f.name.toLowerCase())}<input type="number" min="0" step="0.01" inputmode="decimal" data-sale="${esc(f.id)}" value="${esc(((S.cost||{}).sale||{})[f.id]??'')}" placeholder="facultatif"></label>`).join('')}`;
  document.getElementById('recipes').innerHTML=S.recipes.map(recipeEditor).join('');
  document.getElementById('formats').innerHTML=`<table class="stack"><thead><tr><th>Format</th><th class="num">Poids net (g)</th><th class="num">Pots par carton</th><th class="num">Cartons par palette</th><th class="num">Bocal €</th><th class="num">Couvercle €</th><th class="num">Étiq. corps €</th><th class="num">Étiq. couvercle €</th><th class="num">Carton €</th><th class="num">Bocaux par palette fourn.</th><th class="num">Couvercles par palette fourn.</th><th class="num">Livraison palette €</th><th class="num">Port fixe €</th></tr></thead>
    <tbody>${S.formats.map((f,i)=>`<tr><td><input data-fmt="${i}" data-k="name" value="${esc(f.name)}" aria-label="Nom du format"></td><td><input type="number" min="0" step="0.1" inputmode="decimal" data-fmt="${i}" data-k="g" value="${+f.g||0}"></td><td><input type="number" min="0" inputmode="numeric" data-fmt="${i}" data-k="perCarton" value="${+f.perCarton||0}"></td><td><input type="number" min="0" inputmode="numeric" data-fmt="${i}" data-k="perPallet" value="${+f.perPallet||0}"></td>${['pJar','pLid','pLab','pLabLid','pCarton','palJar','palLid','palShip','fixed'].map(k=>`<td><input type="number" min="0" step="0.001" inputmode="decimal" data-fmt="${i}" data-k="${k}" value="${+f[k]||0}"></td>`).join('')}</tr>`).join('')}</tbody></table>`;
  renderResults();
}

function recipeEditor(r,ri){
  return `<details class="card" data-ri="${ri}"><summary><span class="dot" style="background:${col(r.color)}"></span>${esc(r.name)}<span class="note" style="font-weight:400">${esc(r.desc)}</span></summary>
  <div class="f2"><label>Nom<input data-r="${ri}" data-k="name" value="${esc(r.name)}"></label><label>Pots obtenus par lot<input type="number" min="1" inputmode="numeric" data-r="${ri}" data-k="yieldPots" value="${+r.yieldPots||0}"></label><label>Format<select data-r="${ri}" data-k="yieldFmt">${S.formats.map(f=>`<option value="${esc(f.id)}" ${f.id===r.yieldFmt?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label><label>Couleur<input type="color" data-r="${ri}" data-k="color" value="${col(r.color)}"></label></div>
  <label class="note" style="display:grid;gap:3px;margin-bottom:10px">Description<input data-r="${ri}" data-k="desc" value="${esc(r.desc)}"></label>
  <table class="ing"><thead><tr><th>Ingrédient</th><th class="num">g par lot</th><th>Piment</th><th></th></tr></thead><tbody>
  ${r.ings.map((i,ii)=>`<tr><td><input data-r="${ri}" data-i="${ii}" data-k="n" value="${esc(i.n)}" aria-label="Ingrédient"></td><td class="gcell"><input type="number" min="0" step="any" inputmode="decimal" data-r="${ri}" data-i="${ii}" data-k="g" value="${+i.g||0}" aria-label="Grammes"></td><td><input type="checkbox" data-r="${ri}" data-i="${ii}" data-k="p" ${i.p?'checked':''} aria-label="Piment frais"></td><td><button class="ghost" data-del-ing="${ri}:${ii}" aria-label="Retirer l'ingrédient">Retirer</button></td></tr>`).join('')}
  </tbody></table>
  <div class="row" style="margin-top:10px;justify-content:space-between"><button data-add-ing="${ri}">Ajouter un ingrédient</button><button class="ghost" data-del-r="${ri}">Supprimer la recette</button></div></details>`;
}

function renderResults(){
  const C=calc(),tot=C.finG||1;
  document.getElementById('hero').innerHTML=`<div><div class="hl">Piments frais à commander</div>
    <div class="big">${esc(fmtKg(C.chiliG))}</div>
    <div class="stack-bar">${C.per.map(p=>`<span style="width:${p.fg/tot*100}%;background:${col(p.r.color)}"></span>`).join('')}</div>
    <div class="legend">${C.per.map(p=>`<span><i style="background:${col(p.r.color)}"></i>${esc(p.r.name)} ${nf(p.fg/tot*100,0)} %</span>`).join('')}</div></div>
    <div class="kpis"><div><b>${nf(C.pots)}</b><span>pots au total</span></div><div><b>${esc(fmtKg(C.finG))}</b><span>de produit fini</span></div>
    <div><b>${esc(eur(C.rev.total))}</b><span>coût de revient HT, ${esc(eur(C.pots?C.rev.total/C.pots:0))} par pot</span></div><div><b>${nf(C.palJ)}</b><span>palette${C.palJ>1?'s':''} de bocaux, ${nf(C.cartons)} cartons</span></div></div>`;
  C.per.forEach(p=>{const el=document.querySelector(`[data-fin="${CSS.escape(p.r.id)}"]`);if(el)el.textContent=fmtKg(p.fg)});
  C.pack.forEach(x=>{const el=document.querySelector(`[data-ftot="${CSS.escape(x.f.id)}"]`);if(el)el.textContent=nf(x.n)+' pots'});
  const ft=document.getElementById('finTot');if(ft)ft.textContent=fmtKg(C.finG);
  const max=C.list[0]?.g||1;
  document.getElementById('buy').innerHTML=C.list.length?`<table class="stack"><thead><tr><th>Ingrédient</th><th class="num">kg</th><th class="barcol">Part</th><th class="num">Prix €/kg HT</th><th class="num">Coût HT</th><th>Recettes</th></tr></thead><tbody>
    ${C.list.map(b=>{const pr=price(b.n);return `<tr><td><b>${esc(b.n)}</b></td><td class="num">${nf(kg(b.g),1)}</td><td class="barcol"><div class="bar" style="width:${b.g/max*100}%;background:${b.p?'var(--red)':'var(--mut)'}"></div></td><td class="pcell"><input type="number" min="0" step="0.01" inputmode="decimal" data-price="${esc(b.k)}" value="${pr==null?'':pr}" placeholder="?" aria-label="Prix ${esc(b.n)}"></td><td class="num">${pr==null?'–':esc(eur(pr*kg(b.g)))}</td><td class="note">${esc(b.from.join(', '))}</td></tr>`}).join('')}
    </tbody><tfoot><tr><td>Total</td><td class="num">${nf(kg(C.rawG),1)}</td><td class="barcol"></td><td></td><td class="num">${esc(eur(C.ingCost))}</td><td></td></tr></tfoot></table>${C.missing.length?`<p class="note">Prix manquant : ${esc(C.missing.join(', '))}.</p>`:''}`:`<p class="note">Aucun pot prévu : remplissez le plan de production.</p>`;
  document.getElementById('buyPack').innerHTML=C.packList.length?`<table class="stack"><thead><tr><th>Article</th><th class="num">Quantité</th><th class="num">Prix unitaire HT</th><th class="num">Coût HT</th><th>Détail</th></tr></thead><tbody>
    ${C.packList.map(x=>`<tr><td><b>${esc(x.n)}</b></td><td class="num">${nf(x.q)}</td><td class="num">${esc(nf(x.pu,x.pu<1?4:2))} €</td><td class="num">${esc(eur(x.c))}</td><td class="note">${esc(x.note)}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>Total emballages</td><td></td><td></td><td class="num">${esc(eur(C.packCost))}</td><td></td></tr><tr><td>Total achats</td><td></td><td></td><td class="num">${esc(eur(C.packCost+C.ingCost))}</td><td></td></tr></tfoot></table>`:'';
  document.getElementById('detail').innerHTML=C.per.map(p=>`<div class="card"><h3><span class="dot" style="background:${col(p.r.color)}"></span>${esc(p.r.name)}</h3>
    <p class="note" style="margin:4px 0 8px">${nf(p.rp)} pots, ${esc(fmtKg(p.fg))} de produit fini, ${nf(p.r.yieldPots>0&&lotG(p.r)?p.fg/lotG(p.r):0,1)} lots de ${nf(p.r.yieldPots)} pots</p>
    <table><tbody>${p.rows.map(i=>`<tr><td>${esc(i.n)}</td><td class="num">${esc(fmtKg(i.g))}</td><td class="num">${i.c==null?'–':esc(eur(i.c))}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total</td><td class="num">${esc(fmtKg(p.rawG))}</td><td class="num">${esc(eur(p.cost))}</td></tr></tfoot></table></div>`).join('');
  const R=C.rev,sale=((S.cost||{}).sale)||{},hasSale=S.formats.some(f=>+sale[f.id]>0);
  document.getElementById('revient').innerHTML=C.pots?`<table class="stack"><thead><tr><th>Recette</th><th class="num">Pots</th><th class="num">Ingrédients</th><th class="num">Emballages</th><th class="num">Sous-traitance</th><th class="num">Coût de revient</th><th class="num">Par pot</th>${hasSale?'<th class="num">Marge par pot</th>':''}</tr></thead><tbody>
    ${R.rows.map(x=>`<tr><td><span class="dot" style="background:${col(x.r.color)}"></span><b>${esc(x.r.name)}</b></td><td class="num">${nf(x.pots)}</td><td class="num">${esc(eur(x.ing))}</td><td class="num">${esc(eur(x.pack))}</td><td class="num">${esc(eur(x.sub))}</td><td class="num"><b>${esc(eur(x.tot))}</b></td><td class="num"><b>${esc(eur(x.pots?x.tot/x.pots:0))}</b></td>${hasSale?`<td class="num">${x.pots&&x.sale?esc(eur((x.sale-x.tot)/x.pots))+' ('+nf((x.sale-x.tot)/x.sale*100,0)+' %)':'–'}</td>`:''}</tr>`).join('')}
    </tbody><tfoot><tr><td>Total</td><td class="num">${nf(C.pots)}</td><td class="num">${esc(eur(C.ingCost))}</td><td class="num">${esc(eur(C.packCost))}</td><td class="num">${esc(eur(R.sub))}</td><td class="num">${esc(eur(R.total))}</td><td class="num">${esc(eur(R.total/C.pots))}</td>${hasSale?`<td class="num">${R.sale?esc(eur((R.sale-R.total)/C.pots))+' ('+nf((R.sale-R.total)/R.sale*100,0)+' %)':'–'}</td>`:''}</tr></tfoot></table>`:'<p class="note">Aucun pot prévu.</p>';
  window.__last=C;
}


/* ---------- Synchronisation Supabase ---------- */
const CFG=window.MH_SUPABASE||{};let sb=null,user=null,pushT=null,lastRemote=0;
function syncMsg(m){const el=document.getElementById('syncState');if(el)el.textContent=m}
function renderSync(){const box=document.getElementById('syncBox');if(!box)return;
  if(!sb){box.innerHTML='<p class="note">Synchronisation pas encore configurée.</p>';return}
  box.innerHTML=user?`<p>Connectée : <b>${esc(user.email)}</b></p><p class="note" id="syncState"></p><div class="row"><button id="syncNow">Synchroniser maintenant</button><button class="ghost" id="logoutBtn">Se déconnecter</button></div>`
  :`<form id="loginForm" class="f2" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;align-items:end"><label>E-mail<input type="email" id="lgEmail" autocomplete="username" required></label><label>Mot de passe<input type="password" id="lgPass" autocomplete="current-password" required minlength="6"></label><button class="pri" type="submit">Se connecter</button></form><p class="note" id="syncState">Accès réservé à l’équipe Maison Habanero.</p>`}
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
function flash(m){const el=document.getElementById('status');el.textContent=m;clearTimeout(flash.t);flash.t=setTimeout(()=>el.textContent='',2500)}
function changed(full){clearTimeout(saveT);saveT=setTimeout(persist,400);
  if(full){const open=[...document.querySelectorAll('details[open]')].map(d=>d.dataset.ri);const y=scrollY;renderAll();open.forEach(i=>{const d=document.querySelector(`details[data-ri="${i}"]`);if(d)d.open=true});scrollTo(0,y)}
  else renderResults();}

document.addEventListener('input',e=>{
  const t=e.target,d=t.dataset,v=t.type==='checkbox'?t.checked:t.type==='number'?(t.value===''?0:+t.value):t.value;
  if(d.plan){(S.plan[d.plan]=S.plan[d.plan]||{})[d.f]=Math.max(0,Math.round(v));changed()}
  else if(d.price){S.prices=S.prices||{};if(t.value==='')delete S.prices[d.price];else S.prices[d.price]=Math.max(0,+t.value);clearTimeout(saveT);saveT=setTimeout(persist,400)}
  else if(d.cost){S.cost=S.cost||{};S.cost[d.cost]=Math.max(0,v);changed()}
  else if(d.sale){S.cost=S.cost||{};S.cost.sale=S.cost.sale||{};S.cost.sale[d.sale]=t.value===''?'':Math.max(0,+t.value);changed()}
  else if(t.id==='loss'){S.loss=Math.max(0,v);changed()}
  else if(d.fmt!==undefined){S.formats[+d.fmt][d.k]=v;changed()}
  else if(d.r!==undefined){const r=S.recipes[+d.r];if(d.i!==undefined)r.ings[+d.i][d.k]=v;else r[d.k]=v;
    if(d.k==='name'||d.k==='color'||d.k==='desc'){const s=t.closest('details').querySelector('summary');s.innerHTML=`<span class="dot" style="background:${col(r.color)}"></span>${esc(r.name)}<span class="note" style="font-weight:400">${esc(r.desc)}</span>`}
    changed()}
});
document.addEventListener('change',e=>{const d=e.target.dataset;if(d.fmt!==undefined&&d.k==='name')changed(true);else if(d.price)changed();else if(e.target.id==='importFile')importFile(e.target)});
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.preset!==undefined){const n=S.recipes.length||1,big=+d.preset;S.recipes.forEach(r=>{S.plan[r.id]={f30:big?Math.round(100000/n):0,f125:big?Math.round(big/n):0}});changed(true)}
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
