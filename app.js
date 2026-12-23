/* Le mie spese: la pagina. La logica è in logica.js, il salvataggio in archivio.js, la guida in guida.js. */
(function(){
'use strict';
/* ---------- prima di tutto: togliere le spese dall'indirizzo ---------- */
let arrivo=null;
function prendiArrivo(){
  const h=location.hash; if(!/^#arrivi=1/.test(h)) return false;
  const p=Logica.leggiIndirizzo(h);
  try{history.replaceState(null,'','#mese')}catch(e){location.hash='mese'}
  if(p) arrivo=p; return !!p;
}
prendiArrivo();

const L=Logica, G=Guida, {CATS,CAT,METS,MET,pad,today,autoCat,num,mkey,norm}=L;
const METC={intesa:'#0a7a3d',poste:'#f2c500',revolut:'#5b6470',contanti:'#868e96',altro:'#adb5bd'};
const MESI=['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
const VIA={wallet:'Apple Pay',notifica:'notifica',sms:'SMS'};
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur=n=>'€ '+n.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:'always'});
const perCampo=n=>n==null?'':(Number.isInteger(n)?String(n):n.toFixed(2)).replace('.',',');
const a=(m)=>/^[aeiou]/.test(m)?(m[0]==='a'?'ad ':'a '):'a ';           // ad aprile, ad agosto
const uno=(n,s,p)=>n+' '+(n===1?s:p);
const somma=l=>l.reduce((x,t)=>x+t.amt,0);
const ico=(d,w=16)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const OK='<path d="M5 13l4 4L19 7"/>', ATT='<path d="M12 5v9M12 18.5v.1"/>', TONDO='<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.1"/>', ORO='<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';

const archivio=Archivio.crea(window.localStorage?localStorage:{getItem(){return null},setItem(){throw 0},removeItem(){}},navigator.locks);
let S=null, cur=(()=>{const d=new Date();return {y:d.getFullYear(),m:d.getMonth()}})(), vista='mese', sotto=[];
let note=[], estraneo=null, conPacchetto=false, nuovoScontrino=false, scontrinoTutto=false, bozze={}, installata=false;
try{installata=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(e){}

/* ---------- date in parole ---------- */
function giornoTxt(d){ const g=L.diffGiorni(d,today()); if(g===0)return 'oggi'; if(g===1)return 'ieri';
  const x=new Date(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10)); return (g>1&&g<7?x.toLocaleDateString('it-IT',{weekday:'long'})+' ':'')+x.toLocaleDateString('it-IT',{day:'numeric',month:'long',...(x.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})}); }
const quando=ts=>/T\d\d:\d\d/.test(ts||'')?giornoTxt(ts.slice(0,10))+' alle '+ts.slice(11,16).replace(/^0/,''):giornoTxt((ts||today()).slice(0,10));
const locale=iso=>{const d=new Date(iso);return L.giornoDi(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes())};
const nomeBanca=b=>G.NOMI[b]||MET[b]||'Altro';

/* ---------- messaggi in basso ---------- */
let tt;
function toast(msg,btn,fn,conNo){
  const t=$('toast');clearTimeout(tt);
  t.innerHTML=`<span>${esc(msg)}</span>`+(btn?`<button id="tb">${esc(btn)}</button>${conNo?'<button class="ghost" id="tn">No</button>':''}`:'');
  const via=()=>{t.innerHTML=''};
  if(btn){$('tb').onclick=()=>{via();fn()};if(conNo)$('tn').onclick=via}
  tt=setTimeout(via,btn?9000:4000);
}
/* Ogni modifica passa da qui: rilegge l'archivio, cambia, salva, ridisegna. */
async function muta(fn,silenzio){
  const r=await archivio.muta(fn);
  if(!r.ok){
    if(r.motivo==='bloccato'){mostraBlocco();return null}
    if(!silenzio) toast(r.motivo==='pieno'?'Non sono riuscito a salvare. La memoria del browser potrebbe essere piena.':'Non riesco a leggere l\'archivio su questo telefono.');
    return null;
  }
  if(r.chiuso) return r;
  S=archivio.S; render(); return r;
}

/* ---------- pacchetti in arrivo ---------- */
const SK='spese.arrivi';
function parcheggia(p){ // PIN attivo: si tiene da parte fino allo sblocco
  let l=[]; try{l=JSON.parse(sessionStorage.getItem(SK))||[]}catch(e){}
  if(!Array.isArray(l)) l=[];
  l.push(p); parcheggiati=l; try{sessionStorage.setItem(SK,JSON.stringify(l))}catch(e){}
}
let parcheggiati=[];
function riprendi(){ let l=parcheggiati; if(!l.length) try{l=JSON.parse(sessionStorage.getItem(SK))||[]}catch(e){}
  parcheggiati=[]; try{sessionStorage.removeItem(SK)}catch(e){}
  return Array.isArray(l)?l.filter(p=>p&&typeof p.testo==='string'&&typeof p.k==='string'):[]; }
const inAttesa=()=>{let l=parcheggiati; if(!l.length) try{l=JSON.parse(sessionStorage.getItem(SK))||[]}catch(e){} const r=new Set(); if(Array.isArray(l)) for(const p of l) if(p&&typeof p.testo==='string') for(const x of L.leggiRighe(p.testo)) r.add(x.rid); return r.size};

async function elabora(p){
  if(!p) return;
  note=[]; estraneo=null;
  if(p.segnaposto){note.push({t:'Nel comando "Spese" è rimasta la parola tra parentesi [Testo codificato]. Cancellala e metti al suo posto la variabile.',b:[['Rivedi il passo','#banche/preparazione/3']]});render();return}
  if(p.rovinato){note.push({t:'Non sono riuscito a leggere il registro. Le spese sono ancora lì: riapri dall\'icona Spese.'});render();return}
  const A=S.auto, veri=S.tx.filter(t=>t.src!=='esempio').length, cancellato=!veri&&!Object.keys(A.seen).length&&!A.ultimoPacchetto;
  if(p.k!==A.k){
    const righe=L.leggiRighe(p.testo,p.tagliato).filter(r=>r.ok&&!A.seen[r.rid]);
    if(!righe.length&&!A.ultimoPacchetto){ // comando creato da un altro browser: nessun dato in gioco, ma il codice va adottato
      if(/^[A-Z2-9]{10}$/.test(p.k)) note.push({t:'Il comando "Spese" ha un codice diverso da quello di questo browser. Se lo hai creato tu, usalo.',b:[['È mio, usa questo','adotta']],k:p.k}); render(); return }
    if(!righe.length){conPacchetto=true;note.push({t:'Questo indirizzo non arriva dal tuo comando "Spese" e non contiene spese nuove. Non ho cambiato niente.'});render();return}
    estraneo={p,cancellato,righe}; go('mese'); render(); return;
  }
  await ricevi(p.testo,{fonte:'icona',tagliato:p.tagliato,vuoto:p.vuoto});
}
async function ricevi(testo,o){
  const lento=setTimeout(()=>{$('ultima').hidden=false;$('ultima').textContent='Leggo il registro…'},300);
  const primaProve=JSON.stringify(esitiProve(S));
  const r=await archivio.muta(s=>L.ricevi(s,testo,o)); clearTimeout(lento);
  if(!r.ok){ if(r.motivo==='bloccato'){parcheggia({k:S?S.auto.k:'',testo,tagliato:!!o.tagliato});mostraBlocco();return null}
    note=[{t:'Non sono riuscito a salvare. Il registro è intatto: riapri dall\'icona Spese.'}];render();return null }
  if(r.chiuso) return null;
  S=archivio.S; const x=r.res; if(o.fonte==='icona') conPacchetto=true;
  const d=new Date(); cur={y:d.getFullYear(),m:d.getMonth()};
  nuovoScontrino=x.nuove.length>0; scontrinoTutto=false; note=[];
  if(o.tagliato) note.push({t:'Il registro è arrivato a metà. Per sicurezza rileggilo tutto.',b:[['Rileggi tutto il registro','#altro/registro']]});
  else if(x.rimandate) note.push({t:`Le righe nuove sono tante: ${uno(x.rimandate,'è rimasta','sono rimaste')} da leggere. Tocca di nuovo l'icona Spese, oppure rileggi tutto il registro.`,b:[['Rileggi tutto il registro','#altro/registro']]});
  else if(x.buco) note.push({t:'Forse manca qualcosa di più vecchio.',b:[['Rileggi tutto il registro','#altro/registro']]});
  const dopo=esitiProve(S), prima=JSON.parse(primaProve), cambiate=Object.keys(dopo).filter(k=>dopo[k]&&dopo[k]!==prima[k]);
  if(!cambiate.length&&(o.vuoto||x.prova&&!x.nuove.length)) note.push({c:'ok',t:o.vuoto?'Il registro parla con l\'app. Per ora è vuoto.':'Il registro parla con l\'app.',b:Object.values(S.auto.banche).some(b=>Object.keys(b.ult).length)?null:[['Collega una banca','#banche']]});
  // esito delle prove finali
  for(const k of cambiate){ const [b,c]=k.split('/'); note.push(notaProva(b,c,dopo[k])) }
  render(); go('mese'); return x;
}
const esitiProve=s=>{const o={};for(const b of L.BANCHE)for(const c of L.CANALI){const r=s.auto.banche[b].reti[c];o[b+'/'+c]=r&&r.provaDa?r.esito:null}return o};
const mancaBanca=()=>L.BANCHE.find(b=>!Object.keys(S.auto.banche[b].ult).length);
function notaProva(b,c,esito){
  const n=nomeBanca(b), u=S.auto.banche[b].ultimo, p=mancaBanca();
  if(esito==='ok') return {c:'ok',t:`È arrivata${u&&u.m?': '+u.m+(u.amt?', '+eur(u.amt):''):''}. ${n} è collegata.`,b:p?[['Passa a '+nomeBanca(p),'#banche/'+p+'/wallet']]:[['Vedi le banche','#banche']]};
  if(esito==='okdubbio') return {c:'ok',t:`${n} è collegata. La spesa è arrivata, ma ho una domanda.`,b:[['Rispondi','#controlla']]};
  if(esito==='illeggibile') return {t:`Il collegamento di ${n} funziona, ma la riga arriva senza negozio e importo. Di solito le parole tra parentesi non sono state sostituite con le variabili.`,b:[['Rivedi il passo','#banche/'+b+'/'+c+'/'+(c==='wallet'?1:'due')]]};
  return {t:`Da ${n} non è arrivato niente.`,b:[['Vedi cosa controllare','#banche/'+b+'/'+c]]};
}

/* ---------- pezzi di pagina ---------- */
const ym=()=>cur.y+'-'+pad(cur.m+1);
const delMese=(y=cur.y,m=cur.m)=>S.tx.filter(t=>t.d.slice(0,7)===y+'-'+pad(m+1));
function perCat(tx){const o={};for(const t of tx)o[t.cat]=(o[t.cat]||0)+t.amt;return Object.entries(o).sort((x,y)=>y[1]-x[1])}
const comeArrivata=t=>{ if(t.src==='esempio')return 'esempio'; if(t.rid){const v=[...new Set(t.via)].map(x=>VIA[x]);return t.rid.length>1&&v.length>1?v.slice(0,-1).join(', ')+' e '+v[v.length-1]+', contata una volta':v[0]} return t.src==='csv'?'estratto conto':'' };
const btnNota=b=>b?`<div class="acts">${b.map(([t,f],i)=>f[0]==='#'?`<button class="${i?'':'pri'}" data-vai="${esc(f)}">${esc(t)}</button>`:`<button class="${i?'':'pri'}" data-az="${esc(f)}">${esc(t)}</button>`).join('')}</div>`:'';
const notaHtml=n=>`<div class="avviso ${n.c||''}">${ico(n.c==='ok'?OK:TONDO,24)}<div><p>${esc(n.t)}</p>${n.s?`<p class="small" style="color:inherit;margin-top:4px">${esc(n.s)}</p>`:''}${n.h||''}${btnNota(n.b)}</div></div>`;
// scrive solo se è cambiato: così gli annunci vocali non si ripetono e il fuoco resta dov'è
const metti=(el,h)=>{if(el._h!==h){el._h=h;el.innerHTML=h}};

function renderFascia(){
  const T={mese:'Le mie spese',controlla:'Da controllare',movimenti:'Movimenti',banche:'Banche',estratto:'Estratto conto',aggiungi:'Aggiungi',altro:'Altro'};
  $('titolo').textContent=T[vista]; document.title=(vista==='mese'?'':T[vista]+' · ')+'Le mie spese';
  const conMese=vista==='mese'||vista==='movimenti'; $('mnav').hidden=!conMese; $('tot').hidden=vista!=='mese';
  $('mese-nome').textContent=MESI[cur.m][0].toUpperCase()+MESI[cur.m].slice(1)+(cur.y===new Date().getFullYear()?'':' '+cur.y);
  const tx=delMese(), tot=somma(tx); let sub='';
  if(vista==='mese'){ $('tot').textContent=eur(tot); sub=uno(tx.length,'spesa','spese')+' '+a(MESI[cur.m])+MESI[cur.m];
    const p=cur.m?{y:cur.y,m:cur.m-1}:{y:cur.y-1,m:11}, pt=somma(delMese(p.y,p.m)); if(pt>0&&tot>0){const d=(tot-pt)/pt*100;sub+=' · '+(d>=0?'+':'−')+Math.abs(d).toFixed(0)+'% rispetto '+a(MESI[p.m])+MESI[p.m]} }
  else if(vista==='movimenti') sub=uno(tx.length,'spesa','spese')+' '+a(MESI[cur.m])+MESI[cur.m]+', '+eur(tot);
  else if(vista==='controlla') sub=S.auto.dub.length?testoDubbi(true):'Tutto controllato.';
  else if(vista==='banche') sub=S.auto.ultimoPacchetto?'Aggiornato '+quando(locale(S.auto.ultimoPacchetto))+', dall\'icona Spese':'Le colleghi una alla volta';
  $('sub').textContent=sub; $('sub').hidden=!sub;
  for(const x of document.querySelectorAll('#tabs a')){const v=x.getAttribute('href').slice(1),on=v===vista||v==='mese'&&vista==='controlla'||v==='altro'&&vista==='estratto';on?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current')}
}
function testoDubbi(corto){ const d=S.auto.dub, tutti=d.every(x=>x.tx.amt>0), t=somma(d.filter(x=>x.tx.amt>0).map(x=>x.tx));
  return corto?uno(d.length,'domanda','domande')+(tutti?', '+eur(t)+' fuori dal totale':''):`${d.length} da controllare${tutti?', '+eur(t):''}. Fuori dal totale finché non decidi.` }

function renderScontrino(){
  const A=S.auto, voci=A.scontrino.map(id=>S.tx.find(t=>t.id===id)||A.tolte.find(t=>t.id===id)).filter(Boolean).sort((x,y)=>L.oraDi(y)-L.oraDi(x));
  const vive=voci.filter(t=>!A.tolte.some(x=>x.id===t.id));
  $('arrivi').hidden=!voci.length&&!A.dub.length; $('col').classList.toggle('ha-arrivi',!$('arrivi').hidden);
  const csv=voci.length&&voci.every(t=>t.src==='csv');
  const tit=csv?uno(vive.length,'spesa recuperata','spese recuperate'):vive.length===1?'1 spesa arrivata da sola':vive.length+' spese arrivate da sole';
  metti($('annuncio'),voci.length&&nuovoScontrino?`<span class="small" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">${esc(tit)}</span>`:'');
  const mostra=voci.length>8&&!scontrinoTutto?voci.slice(0,5):voci;
  metti($('scontrino'),!voci.length?'':`<div class="scon ${nuovoScontrino?'nuovo':''}"><h2>${tit}</h2><p class="small">${csv?'Mancavano, le ho prese dall\'estratto conto':'Dall\'ultima volta che hai toccato "Va bene"'}</p><div>${mostra.map(t=>{const off=!vive.includes(t);
    const sotto=off?'Tolta dal totale':t.rid&&t.rid.length>1&&new Set(t.via).size>1?nomeBanca(t.met)+', '+comeArrivata(t):nomeBanca(t.met)+', '+(t.ts?quando(t.ts):giornoTxt(t.d));
    return `<div class="voce ${off?'off':''}"><div class="riga"><span>${esc(t.m)}</span><i></i><span class="num">${eur(t.amt)}</span></div><div class="row"><p class="small">${esc(sotto)}</p><button class="txt" data-sc="${esc(t.id)}" aria-label="${off?'Rimetti':'Annulla'} ${esc(t.m)}, ${eur(t.amt)}">${off?'Rimetti':'Annulla'}</button></div></div>`}).join('')}</div>
    ${mostra.length<voci.length?`<button data-sc-tutte>Mostra tutte e ${voci.length}</button>`:''}
    <div class="somma"><span>${csv?'Totale recuperate':'Totale arrivate'}</span><span class="num">${eur(somma(vive))}</span></div>
    ${vive.length>3?'<button data-sc-annulla>Annulla tutte</button>':''}<button data-sc-ok>Va bene</button></div>`);
  metti($('avv-dubbi'),A.dub.length?`<a class="avviso" href="#controlla">${ico(TONDO,24)}<span><b>${esc(testoDubbi())}</b><br>Rispondi</span></a>`:'');
}
function renderMese(){
  const A=S.auto, tx=delMese(), tot=somma(tx), attive=L.BANCHE.filter(b=>Object.keys(A.banche[b].ult).length), nEs=S.tx.filter(t=>t.src==='esempio').length;
  const n=note.slice();
  if(estraneo){ const r=estraneo.righe; n.unshift({t:estraneo.cancellato?`Ho trovato ${uno(r.length,'riga','righe')} nel registro. ${r.length===1?'La rimetto':'Le rimetto'} nell'app?`:`${r.length===1?'Questa riga non arriva':'Queste '+r.length+' righe non arrivano'} dal tuo comando. ${r.length===1?'La aggiungo':'Le aggiungo'}?`,
    s:estraneo.cancellato?'Le spese scritte a mano e le correzioni tornano solo con la copia di sicurezza. Accetta solo se hai aperto l\'app dalla tua icona Spese.':'Qualcuno potrebbe averti mandato un link con spese finte. Nel dubbio, non aggiungere.',
    h:`<ul style="margin:8px 0 0;padding-left:1.2em">${r.slice(-6).reverse().map(x=>{const c=L.classifica(x);return `<li>${esc((c.m||'Senza negozio')+(c.amt?', '+eur(c.amt):'')+', '+nomeBanca(x.banca)+', '+giornoTxt(x.d))}</li>`}).join('')}${r.length>6?`<li>e altre ${r.length-6}</li>`:''}</ul>`,
    b:estraneo.cancellato?[['Rimettile','adottaRighe'],['No','rifiuta']]:[['Non aggiungere','rifiuta'],['Aggiungi','accetta'],...(A.ultimoPacchetto?[]:[['Sì, è la mia icona Spese: aggiungi sempre','adottaRighe']])]}) }
  // un solo promemoria alla volta, dopo gli avvisi di questa apertura
  if(!n.length&&nEs) n.push({t:'Stai guardando spese di esempio.',b:[['Cancella gli esempi','esempi']]});
  if(installata&&/iphone|ipad|ipod/i.test(navigator.userAgent)) n.push({t:'Per vedere le spese nuove apri l\'app dall\'icona Spese creata con Comandi. Questa icona tiene i dati separati.'});
  else if(!n.length&&!conPacchetto&&attive.length) n.push({c:'info',t:'Per vedere le spese nuove apri l\'app dall\'icona Spese.'});
  if(!n.length){ const m=attive.map(b=>[b,L.statoBanca(S,b)]).find(([,s])=>s.stato==='muta'); if(m) n.push({t:`${nomeBanca(m[0])} tace da ${m[1].giorni} giorni.`,b:[['Controlla','#banche']]}) }
  if(!n.length&&S.tx.length>=10&&(!A.copia||Date.now()-Date.parse(A.copia)>31*864e5)&&(A.copia||S.tx.some(t=>L.diffGiorni(t.d,today())>30))) n.push({c:'info',t:'È passato più di un mese dall\'ultima copia di sicurezza.',b:[['Scarica la copia','copia']]});
  metti($('note'),n.map(notaHtml).join('')); $('note').hidden=!n.length;
  const u=attive.map(b=>A.banche[b].ultimo).filter(Boolean).sort((x,y)=>Date.parse(y.ts)-Date.parse(x.ts))[0];
  $('ultima').hidden=!(conPacchetto&&u&&!A.scontrino.length&&!estraneo); $('ultima').textContent=u?'Nessuna spesa nuova. Ultima arrivata: '+quando(u.ts)+'.':'';
  renderScontrino();
  const niente=!S.tx.length&&!A.dub.length; $('vuoto').hidden=!(niente&&!attive.length)&&tx.length>0||!!tx.length;
  metti($('vuoto'),niente&&!attive.length?'<h2>Qui vedrai quanto spendi</h2><p>Collega la prima banca: quando paghi con Apple Pay, la spesa si scrive da sola nel registro. La vedi quando tocchi l\'icona Spese.</p><div class="acts due"><button class="pri" data-vai="#banche">Collega una banca</button><button data-vai="#aggiungi">Scrivi una spesa</button></div>'
    :`<p>Nessuna spesa ${a(MESI[cur.m])}${MESI[cur.m]}, per ora.</p>`);
  for(const id of ['p-cats','altre','p-days']) $(id).hidden=!tx.length;
  const cnt={};for(const t of tx)cnt[t.cat]=(cnt[t.cat]||0)+1; const ct=perCat(tx), max=ct.length?ct[0][1]:1;
  const rig=(col,nome,v,w,sotto)=>`<div class="crow"><span class="nm"><i style="background:${col}"></i>${esc(nome)}</span><span class="am num">${eur(v)}</span>${w===null?'':`<div class="barra"><b style="width:${w}%;background:${col}"></b></div>`}<span class="ct small">${sotto}</span></div>`;
  metti($('cats'),ct.map(([c,v])=>rig(CAT[c].c,CAT[c].n,v,Math.max(1,v/max*100),uno(cnt[c],'pagamento','pagamenti')+' · '+Math.round(v/tot*100)+'% del mese')).join(''));
  const mm=new Map();for(const t of tx){const k=mkey(t.m)||t.m;const o=mm.get(k)||{n:t.m,v:0,c:0,cat:t.cat};o.v+=t.amt;o.c++;mm.set(k,o)}
  metti($('topm'),[...mm.values()].sort((x,y)=>y.c-x.c||y.v-x.v).slice(0,6).map(x=>rig(CAT[x.cat].c,x.n,x.v,null,uno(x.c,'volta','volte')+' · in media '+eur(x.v/x.c))).join(''));
  const ac={},an={};for(const t of tx){ac[t.met]=(ac[t.met]||0)+t.amt;an[t.met]=(an[t.met]||0)+1} const al=Object.entries(ac).sort((x,y)=>y[1]-x[1]);
  metti($('accts'),al.map(([k,v])=>rig(METC[k]||'#adb5bd',MET[k]||k,v,Math.max(1,v/al[0][1]*100),uno(an[k],'pagamento','pagamenti')+' · '+Math.round(v/tot*100)+'% del mese')).join(''));
  const b=S.budget; $('p-bud').hidden=!b; if(b){const p=tot/b*100;$('budtxt').textContent=p>100?`Superato di ${eur(tot-b)}. Il budget è ${eur(b)}.`:`Restano ${eur(b-tot)} su ${eur(b)}.`;$('budbar').style.width=Math.min(p,100)+'%';$('budbar').style.background=p>100?'var(--acc)':'var(--ok)'}
  const nd=new Date(cur.y,cur.m+1,0).getDate(), dv=Array(nd).fill(0); for(const t of tx)dv[+t.d.slice(8,10)-1]+=t.amt; const mx=Math.max(...dv,.01);
  metti($('days'),dv.map((v,i)=>`<div class="${v?'':'z'}" style="height:${v?Math.max(v/mx*100,3):2}%" title="${i+1} ${MESI[cur.m]}: ${eur(v)}"></div>`).join('')); $('dlast').textContent=nd;
  const g=dv.indexOf(Math.max(...dv)); $('days').setAttribute('aria-label',tx.length?`Grafico delle spese giorno per giorno. Il giorno con più spese è il ${g+1}, ${eur(dv[g])}.`:'');
}

/* ---------- da controllare ---------- */
function renderDubbi(){
  const D=S.auto.dub.slice().sort((x,y)=>L.oraDi(x.tx)-L.oraDi(y.tx));
  salvaBozze();
  metti($('dubbi'),D.length?D.map(schedaDubbio).join(''):'<div class="panel"><h2>Tutto controllato.</h2><p>Non c\'è altro da decidere.</p><div class="acts"><button data-vai="#mese">Torna al mese</button></div></div>');
  for(const [k,v] of Object.entries(bozze)){const e=$(k);if(e&&!e.value)e.value=v}
}
function salvaBozze(){ bozze={}; for(const e of document.querySelectorAll('#dubbi input')) if(e.value!==e.defaultValue) bozze[e.id]=e.value }
function schedaDubbio(d){
  const t=d.tx, tipo=L.tipoDubbio(S,d), con=S.tx.find(x=>x.id===d.con), imp=t.amt>0?eur(t.amt):'';
  const v=(x,nota)=>`<div class="voce" style="padding-bottom:10px"><div class="riga"><span>${esc(x.m||'Negozio non scritto')}</span><i></i><span class="num">${x.amt>0?eur(x.amt):'?'}</span></div><p class="small">${esc(nomeBanca(x.met))}, ${x.ts?quando(x.ts)+(con&&con.ts&&con.ts.slice(0,16)===(t.ts||'').slice(0,16)?x.ts.slice(16,19):''):giornoTxt(x.d)}${x.rid?' ('+esc([...new Set(x.via)].map(q=>VIA[q]).join(' e '))+')':x.src==='manuale'||x.src==='notifica'?' (scritta da te)':' (estratto conto)'}. ${nota}</p></div>`;
  const msg=d.riga?`<p class="orig">${esc(d.riga.length>400?d.riga.slice(0,400)+'…':d.riga)}</p>`:'';
  const campi=(conImp)=>`<div class="campi">${conImp?`<div><label for="di-${esc(d.id)}">Importo in euro</label><input id="di-${esc(d.id)}" inputmode="decimal" autocomplete="off" value="${esc(perCampo(t.amt))}" placeholder="0,00"></div>`:''}<div><label for="dm-${esc(d.id)}">Negozio</label><input id="dm-${esc(d.id)}" autocomplete="off" maxlength="60" value="${esc(t.m||'')}" placeholder="Per esempio Edicola Verdi"></div></div><p class="errore" id="de-${esc(d.id)}" role="alert" hidden></p>`;
  const b=(...l)=>`<div class="acts due">${l.map(([x,az])=>`<button data-d="${esc(d.id)}" data-az="${az}">${x}</button>`).join('')}</div>`;
  const confronto=con?v(con,'Già contata.')+v(t,'In attesa.'):'';
  const q={
    doppio:()=>['Due pagamenti o uno solo?',confronto+'<p style="margin-top:12px">Forse hai pagato due volte, o sono arrivati due avvisi dello stesso pagamento.</p>'+b(['Sono due','conta'],['È la stessa','stessa'])],
    mano:()=>['L\'avevi già scritta tu?',confronto+'<p style="margin-top:12px">È arrivata una spesa uguale a una che hai aggiunto a mano.</p>'+b(['Sì, è la stessa','stessa'],['No, sono due','conta'])],
    estratto:()=>['È questa la spesa?',confronto+'<p style="margin-top:12px">Stesso importo, ma il negozio ha un altro nome.</p>'+b(['Sì, è lei','stessa'],['No, sono due','conta'])],
    negozio:()=>[`Dove hai speso ${imp}?`,`<p>Non è arrivato il nome del negozio. Questa è la riga di ${esc(nomeBanca(t.met))}, ${quando(t.ts||t.d)}:</p>`+msg+campi(false)+b(['Salva spesa','salva'],['Non è una spesa','no'])],
    capire:()=>['Cos\'è questo messaggio?',`<p>${t.amt>0?'Non sono sicuro che sia una spesa.':'Non riesco a leggere l\'importo.'} ${d.grezza?'È una riga del registro scritta in modo diverso dal solito.':esc(nomeBanca(t.met))+', '+quando(t.ts||t.d)+'.'}</p>`+msg+campi(true)+b(['Salva spesa','salva'],['Non è una spesa','no'])],
    valuta:()=>['Quanto hai speso in euro?',`<p>L'importo è in un'altra valuta. ${esc(nomeBanca(t.met))}, ${quando(t.ts||t.d)}.</p>`+msg+campi(true)+b(['Salva spesa','salva'],['Non è una spesa','no'])],
    spostati:()=>['È una spesa o hai spostato soldi?',v(t,'')+'<p style="margin-top:12px">Le ricariche tra i tuoi conti non sono spese.</p>'+b(['È una spesa','conta'],['Ho spostato soldi','no'])],
    rifiuto:()=>['Questo pagamento è andato a buon fine?',v(t,'')+'<p style="margin-top:12px">La banca dice che è stato rifiutato.</p>'+b(['Toglila','no'],['Tienila','conta'])],
    alto:()=>[`Hai speso ${imp}?`,v(t,'')+(t.amt>L.SOGLIE.importoAlto?'<p style="margin-top:12px">È più alto del solito, meglio controllare.</p>':'')+b(['Sì, contala','conta'],['Non è una spesa','no'])]
  }[tipo]();
  return `<div class="panel" data-scheda="${esc(d.id)}"><h2>${q[0]}</h2>${q[1]}</div>`;
}
$('dubbi').addEventListener('click',async e=>{
  const b=e.target.closest('[data-d]'); if(!b) return; const id=b.dataset.d; let az=b.dataset.az, dati={};
  if(az==='salva'){
    const er=$('de-'+id), im=$('di-'+id), ng=$('dm-'+id), ko=(m,f)=>{er.textContent=m;er.hidden=false;f.setAttribute('aria-invalid','true');f.focus()};
    if(im){const n=leggiCampo(im.value);if(!(n>0))return ko('Scrivi l\'importo, per esempio 12,50.',im);dati.amt=n}
    if(!ng.value.trim()) return ko('Scrivi il negozio, poi salva.',ng); dati.m=ng.value.trim(); az='conta';
  }
  const ix=[...document.querySelectorAll('[data-scheda]')].findIndex(x=>x.dataset.scheda===id);
  let u=null; const r=await muta(s=>{u=L.rispondi(s,id,az,dati)}); if(!r||!u) return;
  const m={conta:'Spesa contata.',stessa:'Contata una volta sola.',no:'Non la conto.'}[az];
  toast(m,'Annulla',()=>muta(s=>L.annullaRisposta(s,u)));
  const l=document.querySelectorAll('[data-scheda]'), f=l[Math.min(ix,l.length-1)]; (f?f.querySelector('button,input'):document.querySelector('#dubbi button'))?.focus({preventScroll:!f});
});
const leggiCampo=v=>{const s=String(v).trim(); if(!/^[€\s]*\d[\d.,\s]*[€\s]*$/.test(s)) return NaN; const i=L.leggiImporto(s); return i.amt!==null?i.amt:/^\d{1,3}\.\d{3}$/.test(s)?+s.replace('.',''):NaN};

/* ---------- movimenti ---------- */
const catOpts=(sel,auto)=>(auto?'<option value="auto">Automatica</option>':'')+CATS.map(c=>`<option value="${c.id}"${c.id===sel?' selected':''}>${esc(c.n)}</option>`).join('');
function renderLista(){
  const q=norm($('q').value).trim(), fc=$('fcat').value, fa=$('facc').value, fs=$('fsrc').value;
  const tx=delMese().filter(t=>(!fc||t.cat===fc)&&(!fa||t.met===fa)&&(!fs||(fs==='auto'?!!t.rid:fs==='csv'?t.src==='csv':!t.rid&&(t.src==='manuale'||t.src==='notifica')))&&(!q||norm(t.m+' '+t.note).includes(q))).sort((x,y)=>y.d.localeCompare(x.d)||L.oraDi(y)-L.oraDi(x));
  let last='',h='';
  for(const t of tx){
    if(t.d!==last){last=t.d;h+=`<h2 class="dgrp">${new Date(+t.d.slice(0,4),+t.d.slice(5,7)-1,+t.d.slice(8,10)).toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})}</h2>`}
    const c=comeArrivata(t);
    h+=`<div class="tx" data-id="${esc(t.id)}"><div><div class="m">${esc(t.m)}</div><div class="small">${esc(nomeBanca(t.met)+(c?' · '+c:'')+(t.note?' · '+t.note:''))}</div></div><b class="num">${eur(t.amt)}</b><button class="del" aria-label="Elimina ${esc(t.m)}, ${eur(t.amt)}">${ico('<path d="M6 6l12 12M18 6L6 18"/>',18)}</button><select aria-label="Categoria di ${esc(t.m)}">${catOpts(t.cat)}</select>${t.rid&&t.rid.length>1?`<button class="txt sep">Separa in due spese</button>`:''}</div>`;
  }
  metti($('list'),h||`<p style="padding-top:16px">${delMese().length?'Nessuna spesa con questi filtri.':'Nessuna spesa '+a(MESI[cur.m])+MESI[cur.m]+', per ora.'}</p>`);
  const I=S.auto.ign, M={codice:'Codice di sicurezza, testo non conservato',rifiutato:'Pagamento rifiutato',richiesta:'Richiesta di conferma',entrata:'Soldi in entrata',pubblicita:'Pubblicità',saldo:'Solo saldo'}; $('p-ign').hidden=!I.length;
  metti($('ign'),I.map(i=>`<div class="crow"><span><b>${esc(M[i.motivo]||'Ignorato')}</b><br><span class="small">${esc(nomeBanca(i.banca))}, ${quando(i.ts)}</span></span>${i.testo?`<button class="txt" data-ign="${esc(i.rid)}">È una spesa</button>`:'<span></span>'}${i.testo?`<p class="ct small" style="overflow-wrap:anywhere">${esc(i.testo)}</p>`:''}</div>`).join(''));
}
for(const [id,ev] of [['q','input'],['fcat','change'],['facc','change'],['fsrc','change']]) $(id).addEventListener(ev,()=>{if(S)renderLista()});
$('list').addEventListener('click',async e=>{
  const riga=e.target.closest('.tx'); if(!riga) return; const id=riga.dataset.id;
  if(e.target.closest('.del')){ let old=null; const tutte=[...document.querySelectorAll('#list .tx')].indexOf(riga); if(!await muta(s=>{const t=L.elimina(s,id);old=t&&JSON.parse(JSON.stringify(t))})||!old) return;
    toast('Spesa eliminata: '+old.m,'Annulla',()=>muta(s=>L.ripristina(s,old)));
    const l=document.querySelectorAll('#list .del'); (l[Math.min(tutte,l.length-1)]||$('q')).focus(); }
  else if(e.target.closest('.sep')){ if(await muta(s=>L.separa(s,id))) toast('Ora sono due spese.') }
});
$('list').addEventListener('change',async e=>{
  const s=e.target.closest('select');if(!s)return; const id=s.closest('.tx').dataset.id, cat=s.value;
  if(!await muta(st=>{const t=st.tx.find(x=>x.id===id);if(t)t.cat=cat})) return;
  const t=S.tx.find(x=>x.id===id); if(!t) return; const k=mkey(t.m); if(!k) return;
  const altri=S.tx.filter(x=>mkey(x.m)===k&&x.cat!==cat).length;
  document.querySelector(`#list .tx[data-id="${CSS.escape(id)}"] select`)?.focus();
  toast(`Mettere sempre “${t.m}” in ${CAT[cat].n}?`+(altri?` Cambia anche ${altri===1?'un\'altra spesa':'altre '+altri+' spese'}.`:''),'Sì, sempre',async()=>{
    if(await muta(st=>{st.rules[k]=cat;for(const x of st.tx)if(mkey(x.m)===k)x.cat=cat})) toast('Fatto. Lo ricorderò per le prossime spese.') },true);
});
$('ign').addEventListener('click',async e=>{const b=e.target.closest('[data-ign]');if(!b)return;let id=null;if(await muta(s=>{id=L.recuperaIgnorato(s,b.dataset.ign)})&&id){go('controlla');toast('Controlla i dati e salva.')}});

/* ---------- banche e guida ---------- */
const guidaCtx=()=>({base:location.href.split('#')[0].split('?')[0],k:S.auto.k,registra:!!S.auto.prep.registra,locale:!/^https:$/.test(location.protocol)||/^(localhost|127\.|\[?::1)/.test(location.hostname)});
function renderBanche(){
  const A=S.auto; let h='';
  if(sotto[0]==='preparazione') h=schermataPrep(); else if(L.BANCHE.includes(sotto[0])) h=schermataRete(sotto[0],L.CANALI.includes(sotto[1])?sotto[1]:'wallet');
  else {
    const p=G.prep(guidaCtx()), fatti=p.filter(x=>x.k==='ios'?A.ios:A.prep[x.k]).length, pronta=!!A.prep.fatta||fatti===p.length;
    if(!pronta) h+=`<div class="panel"><div class="row"><h2>Prima di cominciare</h2><span class="stato cor">${fatti?`${fatti} di ${p.length} fatti`:'Da fare'}</span></div><p>Si prepara il registro una volta sola, in 10 minuti circa. Poi si collega una banca alla volta.</p><div class="acts"><button class="pri" data-vai="#banche/preparazione">${fatti?'Riprendi':'Comincia'}</button></div></div>`;
    for(const b of L.BANCHE) h+=schedaBanca(b,pronta);
    h+=`<div class="panel"><h2>Manca qualche spesa?</h2><p>A volte l'iPhone salta un pagamento. Quelli ${A.ios===27?'con la carta fisica':'con la carta fisica o online'} possono non arrivare da soli. Carica l'estratto conto e l'app aggiunge solo quelli che mancano.</p><div class="acts"><button data-vai="#estratto">Carica l'estratto conto</button></div></div>`;
    if(A.ios) h+=`<div class="panel"><h2>${A.ios===27?'Il tuo iPhone ha iOS 27':'Il tuo iPhone ha iOS 26 o precedente'}</h2><p>${A.ios===27?'Puoi collegare anche le notifiche delle banche, oltre ad Apple Pay.':'Le notifiche delle banche si possono leggere solo da iOS 27. Quando aggiorni il telefono, dillo qui: quello che hai già fatto resta com\'è.'}</p><div class="acts"><button data-az="ios" data-v="${A.ios===27?26:27}">${A.ios===27?'Ho iOS 26 o precedente':'Ho aggiornato a iOS 27'}</button>${pronta?'<button data-vai="#banche/preparazione/0">Rivedi la preparazione</button>':''}</div></div>`;
  }
  metti($('banche'),h);
}
function etichetta(s){ return {
  da:['cor','','Da collegare'],corso:['cor','',`Passo ${(s.passo||0)+1}`],prova:['cor',ico(ORO),'Manca la prova'],attiva:['ok',ico(OK),'Collegata'],muta:['att',ico(ATT),`Tace da ${s.giorni} giorni`]}[s.stato] }
function schedaBanca(b,pronta){
  const A=S.auto, x=A.banche[b], s=L.statoBanca(S,b), n=nomeBanca(b), [c,i,t]=etichetta(s), u=x.ultimo; let h='',acts='';
  if(u) h+=`<p>Ultimo pagamento: ${esc(quando(u.ts)+(u.m?', '+u.m:'')+(u.amt?', '+eur(u.amt):''))}.</p>`;
  const reti=L.CANALI.filter(k=>x.ult[k]); if(reti.length>1) h+=`<p class="small">${reti.map(k=>G.RETI[k]+': '+giornoTxt(x.ult[k].slice(0,10))).join(' · ')}</p>`;
  if(s.stato==='muta'){ h+=`<p>${s.ogni?`Di solito scrive ogni ${uno(s.ogni,'giorno','giorni')}. `:''}Se hai usato la carta, forse il collegamento si è fermato.</p>`; acts=`<button data-az="riprova" data-b="${b}">Rifai la prova</button><button data-az="zitta" data-b="${b}">Non l'ho usata</button>` }
  else if(s.stato==='da'){ h+=`<p>${pronta?'Si collega ad Apple Pay in 4 passi.':'Prima completa la preparazione qui sopra.'}</p>`; if(pronta) acts=`<button class="pri" data-vai="#banche/${b}/wallet">Collega ${esc(n)}</button>` }
  else if(s.stato==='corso'||s.stato==='prova'){ if(s.stato==='prova') h+='<p>Manca solo un pagamento vero per essere sicuri.</p>'; acts=`<button class="pri" data-vai="#banche/${b}/${s.canale}">Riprendi</button>` }
  const altre=[]; if(s.stato!=='da'||!pronta){ if(pronta&&!x.ult.wallet&&s.canale!=='wallet') altre.push(['Aggiungi Apple Pay','wallet']) }
  if(pronta&&A.ios===27&&!x.ult.notifica&&s.canale!=='notifica') altre.push([x.reti.notifica?'Riprendi le notifiche':'Aggiungi le notifiche','notifica']);
  if(pronta&&!x.ult.sms&&s.canale!=='sms') altre.push(['Mi manda anche SMS','sms']);
  return `<div class="panel"><div class="row"><h2>${esc(n)}</h2><span class="stato ${c}">${i}${t}</span></div>${h}${acts?`<div class="acts due">${acts}</div>`:''}${altre.length?`<div class="acts" style="margin-top:8px">${altre.map(([t,k])=>`<button class="${k==='notifica'?'':'txt'}" data-vai="#banche/${b}/${k}">${t}</button>`).join('')}</div>`:''}</div>`;
}
const cornice=(titolo,i,n,t,corpo,piede)=>`<div class="panel"><p class="small">${esc(titolo)} · Passo ${i+1} di ${n}</p><div class="avanz" aria-hidden="true"><b style="width:${(i+1)/n*100}%"></b></div><h2 id="g-tit" tabindex="-1" style="margin-top:14px">${esc(t)}</h2>${corpo}<div class="nav-passi">${piede}</div></div>`;
function schermataPrep(){
  const A=S.auto, P=G.prep(guidaCtx()); let i=sotto[1]!==undefined?+sotto[1]:P.findIndex(x=>x.k==='ios'?!A.ios:!A.prep[x.k]); if(!(i>=0&&i<P.length)) i=0; const p=P[i];
  let corpo=p.h, av;
  if(p.k==='ios'){ corpo+=`<div class="acts due"><button class="${A.ios===26?'pri':''}" data-az="iosAvanti" data-v="26" aria-pressed="${A.ios===26}">iOS 26 o precedente</button><button class="${A.ios===27?'pri':''}" data-az="iosAvanti" data-v="27" aria-pressed="${A.ios===27}">iOS 27 o successivo</button></div><p class="nota">Con iOS 26 si collega Apple Pay: vale quando paghi avvicinando il telefono, non per i pagamenti online. Da iOS 27 si possono aggiungere anche le notifiche delle banche.</p>`; av='' }
  else { if(p.k==='iconaOk'&&A.prep.iconaOk&&A.ultimoPacchetto) corpo+=`<div class="avviso ok" style="margin-top:14px">${ico(OK,24)}<p>L'icona funziona: ultimo arrivo ${esc(quando(locale(A.ultimoPacchetto)))}.</p></div>`; av=`<button class="pri" data-az="prepAvanti" data-k="${p.k}" data-i="${i}">${p.avanti||'Fatto, avanti'}</button>` }
  return cornice('Preparazione',i,P.length,p.t,corpo,`<button data-vai="${i?'#banche/preparazione/'+(i-1):'#banche'}">Indietro</button>${av}`);
}
function passiRete(b,c){ const r=S.auto.banche[b].reti[c]; // il numero dei passi non cambia mentre si è a metà
  return G.rete(c,b,{registra:S.auto.prep.registra&&!(r&&r.conRegistra)}) }
function schermataRete(b,c){
  const A=S.auto, n=nomeBanca(b), r=A.banche[b].reti[c], P=passiRete(b,c);
  if(c==='notifica'&&A.ios!==27) return `<div class="panel"><h2>Serve iOS 27</h2><p>Le notifiche delle banche si possono leggere solo da iOS 27. Con il tuo iPhone usa Apple Pay.</p><div class="acts"><button class="pri" data-vai="#banche/${b}/wallet">Collega con Apple Pay</button><button data-vai="#banche">Indietro</button></div></div>`;
  let i; if(sotto[2]==='due') i=P.findIndex(x=>x.k==='due'); else i=sotto[2]!==undefined?+sotto[2]:Math.min(r?r.passo:0,P.length-1); if(!(i>=0&&i<P.length)) i=0; const p=P[i];
  let corpo=p.h, av=`<button class="pri" data-az="reteAvanti" data-b="${b}" data-c="${c}" data-i="${i}" data-k="${p.k}">Fatto, avanti</button>`;
  if(p.k==='prova'){ const es=r&&r.provaDa?r.esito:null, viva=A.banche[b].ult[c], u=A.banche[b].ultimo; av='';
    if(es==='ok'||es==='okdubbio'||!r?.provaDa&&viva){ const q=mancaBanca(); corpo=`<div class="avviso ok" style="margin-top:12px">${ico(OK,24)}<p>${u?'È arrivata: '+esc((u.m||'senza negozio')+(u.amt?', '+eur(u.amt):''))+'. ':''}${esc(n)} è collegata.</p></div>${q?`<div class="acts"><button class="pri" data-vai="#banche/${q}/wallet">Passa a ${esc(nomeBanca(q))}</button></div>`:''}`; av='<button data-vai="#banche">Torna alle banche</button>' }
    else if(!r?.provaDa) { corpo=`<p>${c==='wallet'?`Tocca il tasto qui sotto. Poi paga qualcosa con ${esc(n)} avvicinando l'iPhone alla cassa, anche un caffè. Un pagamento online non vale come prova.`:`Tocca il tasto qui sotto. Poi paga qualcosa con ${esc(n)}, anche un caffè, con l'iPhone bloccato.`}</p><p style="margin-top:8px">Aspetta un minuto e apri l'app dall'<b>icona Spese</b>. La banca risulta collegata solo quando arriva una riga vera.</p>`; av=`<button class="pri" data-az="prova" data-b="${b}" data-c="${c}">Comincio la prova</button>` }
    else if(es==='illeggibile') { corpo=`<div class="avviso" style="margin-top:12px">${ico(TONDO,24)}<p>Il collegamento funziona, ma la riga arriva senza negozio e importo. Di solito le parole tra parentesi non sono state sostituite con le variabili.</p></div>`; av=`<button data-vai="#banche/${b}/${c}/${c==='wallet'?1:'due'}">Rivedi il passo</button><button class="pri" data-az="prova" data-b="${b}" data-c="${c}">Riprova</button>` }
    else if(es==='vuota') { corpo=`<p>Da ${esc(n)} non è arrivato niente. Controlla in quest'ordine:</p><ol class="passi">${c==='wallet'?`<li>Hai pagato avvicinando l'iPhone, con una carta di ${esc(n)}?</li><li>In Comandi, Automazione: l'automazione c'è, è attiva ed è su "Esegui immediatamente"?</li><li>Aprila e tocca il triangolo per avviarla a mano. Se compare un errore, di solito è il percorso del file: deve cominciare con <b>Spese/</b>.</li><li>Nell'app File, cartella Comandi, poi Spese: c'è un file di questo mese?</li>`:`<li>${c==='sms'?'L\'SMS è arrivato?':'La notifica è comparsa? Se no, torna al primo passo.'}</li><li>In Comandi, Automazione: c'è, è attiva ed è su "Esegui immediatamente"?</li><li>Nell'app File, cartella Comandi, poi Spese: c'è un file "avvisi" di questo mese?</li>`}</ol><p style="margin-top:12px">A volte l'iPhone salta un pagamento anche se è tutto giusto: prova una seconda volta prima di cambiare qualcosa.</p>`; av=`<button data-vai="#banche/${b}/${c}/0">Rivedi i passi</button><button class="pri" data-az="prova" data-b="${b}" data-c="${c}">Riprova</button>` }
    else corpo=`<div class="avviso info" style="margin-top:12px">${ico(ORO,24)}<p>Aspetto un pagamento di ${esc(n)}, dalle ${esc(locale(r.provaDa).slice(11))} di ${esc(giornoTxt(L.giornoDi(new Date(r.provaDa))))}.</p></div><p style="margin-top:12px">Quando hai pagato, apri l'app dall'<b>icona Spese</b>. Puoi chiudere questa pagina.</p>`;
    if(c==='wallet'&&!viva) corpo+=`<details style="margin-top:12px"><summary>Non uso ${esc(n)} con Apple Pay</summary><p>${A.ios===27?'Allora collega le notifiche di questa banca.':'Con il tuo iPhone puoi usare gli SMS, se la banca li manda, oppure l\'estratto conto una volta al mese.'}</p><div class="acts">${A.ios===27?`<button data-vai="#banche/${b}/notifica">Usa le notifiche</button>`:`<button data-vai="#banche/${b}/sms">Usa gli SMS</button><button data-vai="#estratto">Estratto conto</button>`}</div></details>`;
  }
  return cornice(n+' con '+(c==='wallet'?'Apple Pay':c==='sms'?'SMS':'le notifiche'),i,P.length,p.t,corpo,`<button data-vai="${i?`#banche/${b}/${c}/${i-1}`:'#banche'}">Indietro</button>${av}`);
}
$('banche').addEventListener('click',async e=>{
  const c=e.target.closest('[data-copia]'); if(c){copiaTesto(c.dataset.copia,'Copiato. Ora incollalo in Comandi.',c);return}
  if(e.target.closest('[data-g=ripristina]')){ if(await ripristina($('g-bk').value)){await muta(s=>{s.auto.prep.dati=true});go('banche/preparazione/2')} return }
  const x=e.target.closest('[data-az]'); if(!x) return; const {az,b,c:ca,k,v}=x.dataset, i=+x.dataset.i;
  if(az==='ios'){ await muta(s=>{s.auto.ios=+v}); toast(+v===27?'Ora puoi aggiungere le notifiche a ogni banca. Quello che c\'era resta.':'Fatto.') }
  else if(az==='iosAvanti'){ await muta(s=>{s.auto.ios=+v}); go('banche/preparazione/1') }
  else if(az==='prepAvanti'){ await muta(s=>{s.auto.prep[k]=true;if(k==='iconaOk')s.auto.prep.fatta=true}); go(k==='iconaOk'?'banche':'banche/preparazione/'+(i+1)) }
  else if(az==='reteAvanti'){ const n=i+1;
    await muta(s=>{const r=s.auto.banche[b].reti,o=r[ca]||{provaDa:null,esito:null};r[ca]=o;if(k==='registra'){s.auto.prep.registra=true;o.conRegistra=true}o.passo=n}); go(`banche/${b}/${ca}/${n}`) }
  else if(az==='prova'||az==='riprova'){ const cc=ca||L.CANALI.find(q=>S.auto.banche[b].ult[q])||'wallet';
    await muta(s=>{const r=s.auto.banche[b].reti;r[cc]={...r[cc],passo:9,provaDa:new Date().toISOString(),esito:null}}); go(`banche/${b}/${cc}`) }
  else if(az==='zitta'){ await muta(s=>{s.auto.banche[b].zittaFinoA=new Date().toISOString()}); toast('Va bene, aspetto la prossima spesa.') }
});

/* ---------- mese: tasti ---------- */
$('arrivi').addEventListener('click',async e=>{
  const b=e.target.closest('button'); if(!b) return; nuovoScontrino=false;
  if(b.dataset.sc){ const id=b.dataset.sc, tolta=S.auto.tolte.some(t=>t.id===id); await muta(s=>tolta?L.rimetti(s,id):L.annulla(s,id)); document.querySelector(`[data-sc="${CSS.escape(id)}"]`)?.focus() }
  else if('scTutte' in b.dataset){ scontrinoTutto=true;renderScontrino();$('scontrino').querySelectorAll('[data-sc]')[5]?.focus() }
  else if('scAnnulla' in b.dataset){ await muta(s=>{for(const id of s.auto.scontrino.slice())L.annulla(s,id)}); $('scontrino').querySelector('[data-sc-ok]')?.focus() }
  else if('scOk' in b.dataset){ await muta(s=>L.vaBene(s)); $('titolo').focus({preventScroll:true}) }
});
$('note').addEventListener('click',async e=>{
  const b=e.target.closest('[data-az]'); if(!b) return; const az=b.dataset.az;
  if(az==='esempi'){ if(await muta(s=>{s.tx=s.tx.filter(t=>t.src!=='esempio')})) toast('Esempi cancellati.') }
  else if(az==='copia') scaricaCopia();
  else if(az==='rifiuta'){ estraneo=null; conPacchetto=true; render(); toast('Non ho aggiunto niente.') }
  else if(az==='accetta'){ const p=estraneo.p; estraneo=null; await ricevi(p.testo,{fonte:'estraneo',tagliato:p.tagliato}) }
  else if(az==='adottaRighe'||az==='adotta'){ const p=estraneo?estraneo.p:{k:note[0].k,testo:'',vuoto:true}; estraneo=null;
    if(/^[A-Z2-9]{10}$/.test(p.k)) await muta(s=>{s.auto.k=p.k}); await ricevi(p.testo,{fonte:'icona',tagliato:p.tagliato,vuoto:p.vuoto}) }
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-vai]');if(b)go(b.dataset.vai.slice(1))});
$('prev').onclick=()=>{cur=cur.m?{y:cur.y,m:cur.m-1}:{y:cur.y-1,m:11};render()};
$('next').onclick=()=>{cur=cur.m<11?{y:cur.y,m:cur.m+1}:{y:cur.y+1,m:0};render()};

/* ---------- aggiungi ---------- */
$('fcat').innerHTML='<option value="">Tutte</option>'+catOpts('');
$('facc').innerHTML='<option value="">Tutti</option>'+METS.map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('');
$('f-cat').innerHTML=catOpts('',true);
$('f-met').innerHTML=METS.map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('');
$('imp-conto').innerHTML='<option value="auto">Riconosci da solo</option>'+METS.filter(m=>m[0]!=='contanti').map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('');
$('f-data').value=today();
const catAuto=()=>{const v=$('f-ese').value.trim();$('f-cat').options[0].textContent=v?'Automatica ('+CAT[autoCat(v,S&&S.rules)].n+')':'Automatica'};
$('f-ese').addEventListener('input',catAuto);
let salvo=false;
$('addf').addEventListener('submit',async e=>{
  e.preventDefault(); if(salvo) return; const er=$('f-err'), ko=(m,f)=>{er.textContent=m;er.hidden=false;f.setAttribute('aria-invalid','true');f.focus()};
  for(const f of ['f-imp','f-ese','f-data']) $(f).removeAttribute('aria-invalid'); er.hidden=true;
  const amt=leggiCampo($('f-imp').value), m=$('f-ese').value.trim(), d=$('f-data').value;
  if(!(amt>0)) return ko('Scrivi l\'importo, per esempio 12,50.',$('f-imp')); if(amt>1e6) return ko('Controlla l\'importo: è troppo alto.',$('f-imp'));
  if(!m) return ko('Scrivi il negozio.',$('f-ese')); if(!L.dataValida(d)) return ko('Scegli la data.',$('f-data'));
  const cv=$('f-cat').value, t={id:'m'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),d,amt,m,cat:cv==='auto'?autoCat(m,S.rules):cv,met:$('f-met').value,note:$('f-nota').value.trim(),src:'manuale'};
  salvo=true; const uguale=S.tx.find(x=>L.cents(x.amt)===L.cents(amt)&&x.d===d&&L.compatibili(x.m,m)==='si');
  cur={y:+d.slice(0,4),m:+d.slice(5,7)-1};
  const r=await muta(s=>{s.tx=s.tx.filter(x=>x.src!=='esempio');s.tx.push(t)}); salvo=false; if(!r) return;
  $('addf').reset();$('f-data').value=today();catAuto();$('parsed').textContent='';$('f-imp').focus();
  if(uguale) toast(`Salvata, ma ce n'è già una uguale: ${uguale.m}, ${eur(amt)}, ${giornoTxt(d)}.`,'Togli questa',()=>muta(s=>L.elimina(s,t.id)));
  else toast(`Salvata: ${eur(amt)} da ${m} (${CAT[t.cat].n}).`,'Annulla',()=>muta(s=>L.elimina(s,t.id)));
});
let veloci=[];
function renderVeloci(){
  const f=new Map();for(const t of S.tx.filter(t=>t.src!=='esempio').sort((x,y)=>x.d.localeCompare(y.d))){const k=mkey(t.m)||t.m,o=f.get(k)||{n:0};o.n++;o.t=t;f.set(k,o)}
  veloci=[...f.values()].sort((x,y)=>y.n-x.n).slice(0,8).map(x=>x.t); $('quickp').hidden=!veloci.length;
  metti($('quick'),veloci.map((t,i)=>`<button type="button" data-q="${i}" style="overflow-wrap:anywhere">${esc(t.m)} · ${eur(t.amt)}</button>`).join(''));
}
$('quick').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const t=veloci[+b.dataset.q];
  $('f-ese').value=t.m;$('f-imp').value=perCampo(t.amt);catAuto();$('f-cat').value=t.cat;$('f-met').value=METS.some(m=>m[0]===t.met)?t.met:'altro';$('f-data').value=today();$('f-imp').focus();try{$('f-imp').select()}catch(_){}
  toast('Compilato. Controlla l\'importo e tocca Salva spesa.')});
$('paste').addEventListener('paste',()=>setTimeout(()=>$('readPaste').click(),50));
$('readPaste').onclick=async()=>{
  const txt=$('paste').value.trim(), dì=m=>{$('parsed').textContent=m}; if(!txt) return dì('Incolla prima un messaggio.');
  const righe=txt.split(/\n+/).filter(l=>l.trim()), piu=txt.split(/\n\s*\n/).filter(b=>b.trim()).length>1||righe.length>1&&righe.every(l=>/\d[.,]?\d*\s*(€|eur)|(€|eur)\s*\d/i.test(l));
  if(piu){ const r=await muta(s=>L.incolla(s,txt)); if(!r) return; const x=r.res; $('paste').value='';
    return dì(`Salvate ${uno(x.aggiunte,'spesa','spese')}.`+(x.gia?` ${uno(x.gia,'era già presente','erano già presenti')}.`:'')+(x.dubbi?` ${x.dubbi} da controllare, le trovi in Mese.`:'')+(x.saltate?` ${uno(x.saltate,'messaggio saltato perché non è una spesa','messaggi saltati perché non sono spese')}.`:'')+(x.illeggibili?` In ${uno(x.illeggibili,'messaggio','messaggi')} non ho trovato l'importo.`:'')) }
  const p=L.parseNotif(txt), c=L.classifica({canale:'sms',titolo:'',corpo:L.pulisci(txt).replace(/\n+/g,' · '),d:today(),banca:p.conto||'altro'});
  if(c.motivo==='codice') { $('paste').value=''; return dì('Questo è un codice di sicurezza, non una spesa. Non ho salvato niente.') }
  $('paste').value='';
  if(p.amt>0)$('f-imp').value=perCampo(p.amt); if(p.m){$('f-ese').value=p.m;catAuto()} if(p.d)$('f-data').value=p.d; if(p.conto)$('f-met').value=p.conto;
  const K={entrata:'è un\'entrata, non una spesa',rifiutato:'è un pagamento rifiutato, quindi non hai speso niente',richiesta:'è una richiesta di conferma, non un pagamento fatto',pubblicita:'è pubblicità',saldo:'è solo il saldo'};
  if(K[c.motivo]) dì('Attenzione: '+K[c.motivo]+'. Se vuoi salvarla lo stesso, controlla il modulo Nuova spesa.');
  else if(p.amt>0&&p.m) dì(`Letto: ${eur(p.amt)} da ${p.m}. Controlla il modulo Nuova spesa e tocca Salva spesa.`);
  else if(p.amt>0||p.m) dì('Ho letto solo '+(p.amt>0?'l\'importo':'il negozio')+'. Completa il resto nel modulo Nuova spesa.');
  else dì('Non sono riuscito a leggere importo e negozio. Scrivili nel modulo Nuova spesa.');
  if(p.amt>0||p.m) $('f-imp').focus();
};

/* ---------- estratto conto ---------- */
let xl=null;
const caricaXLSX=()=>xl||(xl=new Promise((ok,ko)=>{const s=document.createElement('script');s.src='lib/xlsx.full.min.js';s.onload=ok;s.onerror=()=>{xl=null;ko()};document.head.appendChild(s)}));
function excelInTesto(buf){ // celle lette una a una: date e numeri non dipendono dalla lingua del file
  const wb=XLSX.read(buf,{type:'array',cellNF:true,sheetRows:20000}); let meglio='';
  for(const n of wb.SheetNames){ const ws=wb.Sheets[n]; if(!ws['!ref']) continue; const R=XLSX.utils.decode_range(ws['!ref']), out=[];
    for(let r=R.s.r;r<=R.e.r;r++){ const riga=[]; for(let c=R.s.c;c<=Math.min(R.e.c,40);c++){ const x=ws[XLSX.utils.encode_cell({r,c})]; let v='';
      if(x&&x.v!==undefined){ if(x.t==='n'&&x.z&&XLSX.SSF.is_date(x.z)){const d=XLSX.SSF.parse_date_code(x.v);v=d?d.y+'-'+pad(d.m)+'-'+pad(d.d):''} else if(x.t==='n') v=x.v.toFixed(2); else v=String(x.v) }
      riga.push('"'+v.replace(/"/g,'""').replace(/[\r\n]+/g,' ')+'"') } out.push(riga.join(';')) }
    const t=out.join('\n'); if(/data|date/i.test(t)&&/importo|amount|uscite|addebit|dare|ammontare/i.test(t)) return t; if(!meglio) meglio=t; }
  return meglio;
}
const decodifica=buf=>{let t=new TextDecoder('utf-8').decode(buf);return t.includes('\uFFFD')?new TextDecoder('windows-1252').decode(buf):t};
let leggendo=false;
async function caricaEstratto(){
  const f=$('csv').files[0], res=$('impres'), dì=(m,c)=>{res.innerHTML=`<div class="avviso ${c||''}" style="margin-top:14px"><div><p>${m}</p></div></div>`}; if(!f) return dì('Scegli prima il file.'); if(leggendo) return; leggendo=true;
  try{
    if(f.size>15e6) return dì('Il file è troppo grande. Scarica un periodo più breve.');
    res.textContent='Leggo il file…'; const buf=await f.arrayBuffer(); let testo;
    const b=new Uint8Array(buf.slice(0,4)), excel=b[0]===0x50&&b[1]===0x4b||b[0]===0xd0&&b[1]===0xcf;
    if(excel){ try{await caricaXLSX();testo=excelInTesto(buf)}catch(e){return dì('Non riesco ad aprire questo file Excel. Prova a scaricarlo in formato CSV.')} } else testo=decodifica(buf);
    const m=await muta(s=>{const x=L.importa(s,testo,$('imp-conto').value);return x}); if(!m) {res.textContent='';return}
    const x=m.res; if(x.err) return dì(esc(x.err));
    if(x.recuperate.length&&x.last){cur={y:+x.last.slice(0,4),m:+x.last.slice(5,7)-1}} nuovoScontrino=x.recuperate.length>0; scontrinoTutto=false; $('csv').value='';
    dì(`<b>Controllate ${uno(x.controllate,'spesa','spese')} di ${esc(nomeBanca(x.conto))}.</b> ${x.gia} ${x.gia===1?'c\'era':'c\'erano'} già, ${!x.recuperate.length?'nessuna da aggiungere':x.recuperate.length===1?'1 mancava e l\'ho aggiunta':x.recuperate.length+' mancavano e le ho aggiunte'}, ${x.dubbi} da controllare.`
      +(x.tolte?` ${uno(x.tolte,'l\'avevi tolta tu e non torna','le avevi tolte tu e non tornano')}.`:'')+(x.entrate?` Saltate ${uno(x.entrate,'entrata','entrate')}.`:'')+(x.estere?` ${uno(x.estere,'movimento','movimenti')} in altra valuta: aggiungili a mano.`:'')
      +(x.mancanti?`</p><p>${uno(x.mancanti,'spesa arrivata da sola non è','spese arrivate da sole non sono')} ancora nell'estratto conto. Può arrivare tra qualche giorno.`:'')
      +`</p><div class="acts">${x.recuperate.length?'<button class="pri" data-vai="#mese">Vedi le spese aggiunte</button>':''}${x.dubbi?'<button data-vai="#controlla">Rispondi alle domande</button>':''}</div><p>`,x.err?'':'ok'); render();
  } finally {leggendo=false}
}
$('carica').onclick=caricaEstratto;
$('csv').addEventListener('change',()=>{if($('csv').files[0])caricaEstratto()});

/* ---------- altro ---------- */
async function copiaTesto(t,ok,btn){
  let bene=false; try{await navigator.clipboard.writeText(t);bene=true}catch(e){
    const x=document.createElement('textarea');x.value=t;x.style.cssText='position:fixed;top:0;opacity:0';document.body.appendChild(x);x.select();try{bene=document.execCommand('copy')}catch(_){}x.remove();if(btn)btn.focus() }
  toast(bene?ok:'Copia non permessa dal browser: tieni premuto sul testo e copialo a mano.'); return bene;
}
function scarica(nome,testo,tipo){const u=URL.createObjectURL(new Blob([testo],{type:tipo})),l=document.createElement('a');l.href=u;l.download=nome;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
const fattaCopia=()=>muta(s=>{s.auto.copia=new Date().toISOString()});
async function scaricaCopia(){ if(!await fattaCopia()) return; scarica('le-mie-spese-copia-'+today()+'.json',L.copia(S),'application/json'); toast('Copia pronta. Salvala in File o in una nota.') }
$('dlbk').onclick=scaricaCopia;
$('cpbk').onclick=async()=>{if(await copiaTesto(L.copia(S),'Copia negli appunti. Incollala in una nota.'))fattaCopia()};
const cella=x=>{let s=String(x);if(/^[=+\-@\t]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}; // niente formule nei fogli di calcolo
$('cpcsv').onclick=()=>copiaTesto('Data;Negozio;Categoria;Importo;Conto;Nota\n'+S.tx.slice().sort((x,y)=>x.d.localeCompare(y.d)).map(t=>[t.d,t.m,CAT[t.cat].n,t.amt.toFixed(2).replace('.',','),MET[t.met]||'',t.note].map(cella).join(';')).join('\n'),'Spese copiate in formato CSV.');
async function ripristina(testo){
  if(!String(testo).trim()){toast('Incolla prima la copia, o scegli il file.');return false}
  const n=L.leggiCopia(testo,S); if(!n){toast('Questo testo non è una copia di sicurezza valida. Non ho cambiato niente.');return false}
  const ora=S.tx.filter(t=>t.src!=='esempio').length;
  if(ora&&!await chiedi(`Nell'app ci sono ${uno(ora,'spesa','spese')}. Le sostituisco con ${n.tx.length===1?'quella':'le '+n.tx.length} della copia?`,'Sostituisci')) return false;
  const r=await muta(s=>{const c=L.leggiCopia(testo,s);for(const k of Object.keys(s))delete s[k];Object.assign(s,c)}); if(!r) return false;
  $('bk').value='';$('bkfile').value='';toast('Copia ripristinata: '+uno(S.tx.length,'spesa','spese')+(S.scarti?`. ${uno(S.scarti.length,'voce non leggibile, conservata','voci non leggibili, conservate')} nella copia`:'')+'.');return true;
}
const chiedi=(m,si)=>new Promise(ok=>{let f=false;toast(m,si,()=>{f=true;ok(true)},true);$('tn').onclick=()=>{$('toast').innerHTML='';ok(false)};$('tb').focus();clearTimeout(tt);tt=setTimeout(()=>{if(!f){$('toast').innerHTML='';ok(false)}},20000)});
$('restore').onclick=()=>ripristina($('bk').value);
$('bkfile').addEventListener('change',async e=>{const f=e.target.files[0];if(f){await ripristina(await f.text());e.target.value=''}});
$('regfile').addEventListener('change',async e=>{
  const l=[...e.target.files]; if(!l.length) return; $('regres').textContent='Leggo il registro…'; let t=''; for(const f of l){if(f.size<5e6)t+=decodifica(await f.arrayBuffer())+'\n'} e.target.value='';
  if(!/SP1\|/.test(t)){$('regres').textContent='In questi file non ci sono righe del registro. Scegli quelli nella cartella Spese.';return}
  const x=await ricevi(t,{fonte:'file'}); if(!x) return;
  const m=`Lette ${uno(x.righe,'riga','righe')}: ${uno(x.nuove.length,'nuova','nuove')}, ${x.dubbi} da controllare, ${uno(x.gia+x.unite,'già vista','già viste')}.`; $('regres').textContent=m; note.push({c:'ok',t:m}); render();
});
$('pinf').addEventListener('submit',async e=>{ e.preventDefault(); const p=$('pin').value.trim(); if(!/^\d{4,}$/.test(p)){toast('Il PIN deve avere almeno 4 cifre, solo numeri.');$('pin').focus();return}
  if(await archivio.mettiPin(p)){S=archivio.S;$('pin').value='';render();toast('PIN attivo. Fai anche una copia di sicurezza.')} else toast('Non sono riuscito ad attivare il PIN. I dati sono rimasti com\'erano.') });
$('pinoff').onclick=async()=>{ if(await archivio.togliPin()){S=archivio.S;render();toast('PIN tolto.')} else toast('Non sono riuscito a togliere il PIN.') };
$('budf').addEventListener('submit',async e=>{e.preventDefault();const v=$('budget').value.trim(),b=v?leggiCampo(v):0;if(v&&!/^0+([.,]0*)?$/.test(v)&&!(b>0)){toast('Scrivi una cifra, per esempio 900.');$('budget').focus();return}
  if(await muta(s=>{s.budget=b>0?b:0})) toast(S.budget?'Budget salvato: '+eur(S.budget)+'.':'Budget tolto.')});
$('wipe').onclick=async()=>{ if(!await chiedi('Cancellare tutte le spese da questo browser? Non si può annullare.','Sì, cancella')) return;
  // le righe già viste restano segnate (solo impronte): così le spese cancellate non tornano dal registro
  if(await muta(s=>{const A=s.auto;for(const t of s.tx)for(const r of t.rid||[])A.seen[r]='tolta';for(const d of A.dub)for(const r of d.tx.rid||[])A.seen[r]='tolta';s.tx=[];s.rules={};s.budget=0;delete s.scarti;A.dub=[];A.ign=[];A.tolte=[];A.lapidi=[];A.cid={};A.scontrino=[];A.copia=null;for(const b of L.BANCHE)A.banche[b].ultimo=null})){archivio.dimenticaRotte();$('budget').value='';toast('Le spese sono state cancellate.')} };
function renderAltro(){
  const p=archivio.protetto; $('pinstate').textContent=p?'Il PIN è attivo: le spese in questo browser sono cifrate.':'Nessun PIN: chi usa questo browser può vedere le spese.';
  $('pinlab').textContent=p?'Nuovo PIN, per cambiarlo (almeno 4 cifre)':'Nuovo PIN (almeno 4 cifre)'; $('pinbtn').textContent=p?'Cambia PIN':'Attiva PIN'; $('pinoff').hidden=!p;
  if(document.activeElement!==$('budget')) $('budget').value=S.budget?perCampo(S.budget):'';
  $('ultcopia').textContent=S.auto.copia?'Ultima copia: '+quando(locale(S.auto.copia))+'.':'Non hai ancora fatto una copia.'; $('nota-registro').textContent=G.RISERVATEZZA;
}

/* ---------- navigazione ---------- */
const VISTE=['mese','controlla','movimenti','banche','estratto','aggiungi','altro'], ALIAS={panoramica:'mese',importa:'estratto',sicurezza:'altro',applepay:'banche','':'mese'};
function leggiVista(){ const p=location.hash.slice(1).split('/'); let v=Object.hasOwn(ALIAS,p[0])?ALIAS[p[0]]:p[0]; if(!VISTE.includes(v)) v='mese'; const cambia=v!==vista||p.slice(1).join()!==sotto.join(); vista=v; sotto=p.slice(1); return cambia }
function go(v){ const h='#'+v; if(location.hash===h){mostra(true);return} location.hash=h }
function mostra(fuoco){ leggiVista(); for(const x of VISTE) $('v-'+x).hidden=x!==vista; if(S) render();
  if(fuoco){ const reg=vista==='altro'&&sotto[0]==='registro'?$('p-registro'):null; if(reg){reg.scrollIntoView({block:'start'});$('regfile').focus({preventScroll:true})} else {scrollTo(0,0);($('g-tit')&&vista==='banche'?$('g-tit'):$('titolo')).focus({preventScroll:true})} } }
function render(){ if(!S) return; renderFascia(); if(vista==='mese') renderMese(); else if(vista==='controlla') renderDubbi(); else if(vista==='movimenti') renderLista(); else if(vista==='banche') renderBanche(); else if(vista==='aggiungi') renderVeloci(); else if(vista==='altro') renderAltro(); }
addEventListener('hashchange',()=>{ if(prendiArrivo()){ mostra(false); consegna() } else mostra(true) });
function consegna(){ const p=arrivo; arrivo=null; if(!p) return Promise.resolve(); if(!S){ if(p.rovinato||p.segnaposto) return Promise.resolve(); parcheggia(p); aggiornaBlocco(); return Promise.resolve() } return elabora(p) }

/* ---------- blocco con PIN ---------- */
function aggiornaBlocco(){ const n=inAttesa(); $('lockatt').hidden=!n; $('lockatt').textContent=n?`${n===1?'C\'è 1 riga':'Ci sono '+n+' righe'} del registro da leggere. Le leggo dopo il PIN.`:'' }
function mostraBlocco(){
  archivio.blocca(); S=null; estraneo=null; note=[]; bozze={}; clearTimeout(tt); $('toast').innerHTML='';
  // niente importi o negozi rimasti nella pagina sotto
  for(const id of ['note','scontrino','avv-dubbi','annuncio','cats','topm','accts','days','dubbi','list','ign','banche','quick','vuoto','impres']){$(id)._h=undefined;$(id).innerHTML=''}
  for(const id of ['tot','sub','budtxt','ultima','parsed','regres']) $(id).textContent=''; for(const id of ['f-imp','f-ese','f-nota','paste','bk','budget','q']) $(id).value='';
  $('app').inert=true; $('app').hidden=true; $('lock').hidden=false; $('unpin').value=''; $('lockerr').textContent=''; aggiornaBlocco(); $('unpin').focus();
}
$('lockf').addEventListener('submit',async e=>{ e.preventDefault(); const b=$('lockbtn'); if(b.disabled) return; const p=$('unpin').value; if(!p){$('lockerr').textContent='Scrivi il PIN.';return}
  b.disabled=true; b.textContent='Un momento…'; let r; try{r=await archivio.sblocca(p)}catch(x){r=false} b.disabled=false; b.textContent='Sblocca'; $('unpin').value='';
  if(r==='rovinato') return mostraRovinato(); if(!r){$('lockerr').textContent='PIN errato, riprova.';$('unpin').focus();return}
  await entra() });
function mostraRovinato(){ // mai sovrascrivere: prima si salva un file, poi, se si vuole, si ricomincia
  $('app').hidden=true; $('app').inert=true; $('lock').hidden=false; $('lockcampi').hidden=true; $('lockatt').hidden=true; const b=$('lockcopia'); b.hidden=false;
  $('lockmsg').textContent='I dati salvati in questo browser sono rovinati e non riesco a leggerli. Non li ho toccati.'; let salvati=false;
  b.onclick=()=>{ if(!salvati){scarica('le-mie-spese-dati-rovinati.txt',archivio.grezzo(),'text/plain');salvati=true;b.textContent='Ho il file: ricomincia da vuoto';return}
    try{localStorage.removeItem(Archivio.EK);localStorage.removeItem(Archivio.PK)}catch(e){} location.reload() };
}
let nascosta=0;
document.addEventListener('visibilitychange',()=>{ if(document.hidden) nascosta=Date.now(); else if(archivio.protetto&&nascosta&&Date.now()-nascosta>60000) mostraBlocco(); else if(S) render() });
addEventListener('storage',async e=>{ if(!S||e.key&&!e.key.startsWith('spese.')) return; const r=await archivio.ricarica(); if(r==='bloccato') mostraBlocco(); else if(r==='pronto'){S=archivio.S;render()} });

/* ---------- avvio ---------- */
async function entra(){
  S=archivio.S; $('lock').hidden=true; $('app').hidden=false; $('app').inert=false; const att=riprendi(); mostra(false);
  if(att.length){ // più pacchetti: si uniscono quelli con lo stesso codice
    const u=att[att.length-1], stessi=att.filter(p=>p.k===u.k); await elabora({...u,testo:stessi.map(p=>p.testo).join('\n'),tagliato:stessi.some(p=>p.tagliato)}) }
  if(arrivo) await consegna();
}
(async()=>{
  leggiVista(); for(const x of VISTE) $('v-'+x).hidden=x!==vista;
  const r=await archivio.apri();
  if(r==='rovinato') return mostraRovinato();
  if(r==='bloccato'){ if(arrivo) await consegna(); mostraBlocco(); return }
  await entra();
  if(r==='recuperato'){ note.unshift({t:'I dati salvati prima erano rovinati e non sono riuscito a leggerli. Ne ho tenuta una copia in questo browser.',b:[['Scarica quella copia','rotta'],['Ripristina una copia di sicurezza','#altro']]}); render(); $('note').addEventListener('click',e=>{if(e.target.closest('[data-az=rotta]'))scarica('le-mie-spese-dati-rovinati.txt',archivio.copieRotte().join('\n\n'),'text/plain')}) }
  try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
})();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
