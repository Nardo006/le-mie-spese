/* Le mie spese: tutta la logica, senza niente che riguardi la pagina.
   Si carica nel browser (window.Logica) e in Node (require) per le prove. */
(function (radice) {
'use strict';

/* ---------- soglie: scelte ragionevoli, non misurate. Si cambiano solo qui ---------- */
const SOGLIE = {
  doppioStessoCanale: 2 * 60e3,      // due avvisi uguali dello stesso canale
  doppioAltroCanale: 10 * 60e3,      // Apple Pay e notifica dello stesso pagamento
  avvisoInRitardo: 24 * 3600e3,
  rifiutoPrima: 60e3,                // rifiuto arrivato appena prima della riga Apple Pay
  giorniEstratto: 5,
  giorniDataTesto: 3,
  importoAlto: 3000,
  maxCaratteri: 200000,
  maxRigheIndirizzo: 300,
  maxRigheFile: 5000,
  maxRiga: 600,
  maxGrezze: 20,
  maxIgnorati: 50,
  fileLetti: 8                       // quanti file prende il comando "Spese"
};
const BANCHE = ['intesa', 'poste', 'revolut'];
const CANALI = ['wallet', 'notifica', 'sms'];

const CATS=[
 {id:'super',n:'Supermercato',c:'#2a9d5c',k:['conad','coop','esselunga','lidl','eurospin','carrefour','pam','despar','eurospar','interspar','md','penny','aldi','todis','crai','sigma','tigre','famila','bennet','simply','ins mercato','supermerc','market','alimentari','iper','ipercoop','tuodi','dok','elite','panificio','macelleria','frutta','ortofrutta','salumeria','forno']},
 {id:'tabacchi',n:'Tabaccheria',c:'#8a5a2b',k:['tabacc','tabacchi','tabaccheria','sisal','lottomatica','tab','rivendita']},
 {id:'vestiti',n:'Vestiti e scarpe',c:'#e0115f',k:['zara','h m','hm','ovs','primark','bershka','pull bear','stradivarius','calzedonia','intimissimi','tezenis','foot locker','footlocker','nike','adidas','zalando','shein','piazza italia','terranova','benetton','kiabi','upim','coin','oviesse','scarpe','calzature','abbigliamento','boutique','jd sports','vinted']},
 {id:'abbon',n:'Abbonamenti digitali',c:'#5c7cfa',k:['netflix','spotify','disney','dazn','prime video','apple com','itunes','google','playstation','xbox','steam','youtube','openai','chatgpt','claude ai','anthropic','now tv','infinity','audible','icloud']},
 {id:'online',n:'Acquisti online',c:'#f59e0b',k:['amazon','amzn','ebay','aliexpress','temu','wish','paypal','subito','etsy']},
 {id:'bar',n:'Bar e ristoranti',c:'#d9480f',k:['bar','caffe','caffetteria','ristorante','ristor','pizzeria','pizza','trattoria','osteria','mcdonald','burger king','kfc','sushi','pub','gelateria','pasticceria','rosticceria','just eat','deliveroo','glovo','autogrill','starbucks','old wild west','roadhouse','poke','kebab','piadineria','paninoteca','braceria','enoteca']},
 {id:'carb',n:'Carburante',c:'#495057',k:['eni','agip','enilive','q8','ip','ipplus','tamoil','esso','shell','api','carburant','benzina','distributore','gpl','metano','repsol','total']},
 {id:'trasp',n:'Trasporti',c:'#1c7ed6',k:['trenitalia','italo','atac','cotral','uber','free now','freenow','taxi','telepass','autostrade','parcheggio','parking','easypark','ryanair','easyjet','flixbus','ita airways','mytaxi','metro','bus']},
 {id:'bollette',n:'Bollette e telefono',c:'#7048e8',k:['enel','acea','hera','a2a','iren','edison','tim','vodafone','windtre','wind','iliad','fastweb','ho mobile','very mobile','kena','sky','eolo','bolletta','gas','luce','acqua','condominio','affitto','plenitude']},
 {id:'salute',n:'Farmacia e salute',c:'#20c997',k:['farmacia','parafarmacia','farmacie','medico','ottica','dentist','odontoiatr','ospedale','ticket','analisi','poliambulatorio','veterinar']},
 {id:'casa',n:'Casa ed elettronica',c:'#b7791f',k:['ikea','leroy merlin','brico','bricoman','obi','tecnomat','mediaworld','unieuro','euronics','expert','acqua e sapone','tigota','risparmio casa','maury','ferramenta','casa','mondo convenienza','action','flying tiger','tedi']},
 {id:'cura',n:'Cura personale',c:'#cc5de8',k:['barbiere','barber','parrucchier','estetica','estetista','sephora','douglas','kiko','profumeria','nails']},
 {id:'svago',n:'Svago e sport',c:'#4dabf7',k:['cinema','uci','the space','ticketone','palestra','gym','mcfit','virgin active','decathlon','piscina','bowling','libreria','feltrinelli','mondadori','gamestop','teatro','museo','concerto']},
 {id:'contanti',n:'Prelievi contanti',c:'#adb5bd',k:['prelievo','prelevamento','atm','bancomat cash','cash withdrawal']},
 {id:'altro',n:'Altro',c:'#868e96',k:[]}
];
const CAT=Object.assign(Object.create(null),Object.fromEntries(CATS.map(c=>[c.id,c])));
const METS=[['intesa','Intesa Sanpaolo'],['poste','Poste (BancoPosta / Postepay)'],['revolut','Revolut'],['contanti','Contanti'],['altro','Altro']];
const MET=Object.assign(Object.create(null),{carta:'Carta',bancomat:'Bancomat',prepagata:'Prepagata',paypal:'PayPal'},Object.fromEntries(METS));

/* ---------- piccoli attrezzi ---------- */
const pad=n=>String(n).padStart(2,'0');
const giornoDi=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>giornoDi(new Date());
const cents=n=>Math.round(n*100);
const arrot=n=>Math.round(n*100)/100;
const diffGiorni=(a,b)=>Math.round((Date.UTC(+b.slice(0,4),+b.slice(5,7)-1,+b.slice(8,10))-Date.UTC(+a.slice(0,4),+a.slice(5,7)-1,+a.slice(8,10)))/864e5); // b - a
const dataValida=s=>{ if(!/^\d{4}-\d\d-\d\d$/.test(s||'')) return false; const d=new Date(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))); return d.getUTCMonth()===+s.slice(5,7)-1&&d.getUTCDate()===+s.slice(8,10)&&+s.slice(0,4)>1999; };
// toglie caratteri invisibili o che rovesciano il testo
const pulisci=s=>String(s??'').replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g,'').replace(/[\u00a0\u202f\u2007]/g,' ');
function impronta(str){ // cyrb53, in base 36
  let h1=0xdeadbeef,h2=0x41c6ce57;
  for(let i=0;i<str.length;i++){const ch=str.charCodeAt(i);h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677);}
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
  h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
  return (4294967296*(2097151&h2)+(h1>>>0)).toString(36);
}
function nuovoCodice(){
  const abc='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 segni: nessuna preferenza con il resto della divisione
  return Array.from(crypto.getRandomValues(new Uint8Array(10)),b=>abc[b%32]).join('');
}

/* ---------- testo, numeri, date (dall'app originale, con correzioni) ---------- */
const norm=s=>' '+String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()+' ';
const mkey=s=>norm(s).replace(/\d+/g,' ').replace(/\s+/g,' ').trim();
function autoCat(m,rules){
  const k=mkey(m), r=rules&&Object.hasOwn(rules,k)?rules[k]:null; if(r&&CAT[r]) return r;
  const s=norm(m);
  for(const c of CATS) for(const k of c.k){ if(k.length<=4? s.includes(' '+k+' ') : s.includes(k)) return c.id; }
  return 'altro';
}
function num(x){
  let s=String(x??'').replace(/[€\s\u00a0']|eur/gi,'').replace(/−/g,'-');
  if(!s) return NaN;
  const neg=/^-|-$|^\(.*\)$/.test(s); s=s.replace(/[-()+]/g,'');
  if(s.includes(',')&&s.includes('.')) s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');
  else if(s.includes(',')) s=s.replace(',','.');
  else if((s.match(/\./g)||[]).length>1) s=s.replace(/\./g,'');
  const n=parseFloat(s); return isNaN(n)?NaN:(neg?-n:n);
}
function parseDate(s){
  s=String(s||'').trim(); let r=null;
  let m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if(m) r=m[1]+'-'+pad(+m[2])+'-'+pad(+m[3]);
  else { m=s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})(?!\d)/);
    if(m){let y=+m[3]; if(y<100) y+=2000; r=y+'-'+pad(+m[2])+'-'+pad(+m[1]);} }
  return dataValida(r)?r:null;
}
function cleanMerchant(t){
  let s=String(t||'')
   .replace(/\*+\s*\d+/g,' ').replace(/\b\d{4,}\b/g,' ')
   .replace(/\b\d{1,2}[\/.-]\d{1,2}([\/.-]\d{2,4})?\b/g,' ').replace(/\b\d{1,2}[:.]\d{2}\b/g,' ')
   .replace(/\b(pagamento|pagam|pag|effettuato|eseguito|pos|carta|card|di credito|debito|debit|op|operazione|acquisto|addebito|eur|euro|presso|del|alle|ore|il|con|contactless|nfc|apple pay|google pay|samsung pay|n|nr|rif|data|su|tramite|mastercard|visa|maestro|postepay|evolution|bancoposta|postamat|xme|intesa|sanpaolo|revolut)\b/gi,' ')
   .replace(/\d+[.,]\d{2}/g,' ').replace(/[€*#"“”]/g,' ').replace(/\s+/g,' ').replace(/^[\s.,:;-]+|[\s.,:;-]+$/g,'').trim();
  if(!s) s=String(t||'').trim();
  return maiuscole(s.slice(0,40));
}
const maiuscole=s=>s.toLowerCase().replace(/(^|[\s(.-])([a-zà-ù])/g,(a,b,c)=>b+c.toUpperCase());
// il nome che arriva da Apple Pay è già pulito: si tocca il meno possibile
function nomeWallet(t){
  let s=pulisci(t).replace(/\s+/g,' ').trim().slice(0,60);
  if(!s||/^\[.*\]$/.test(s)||/^(esercente|merchant|input comando rapido|null)$/i.test(s)) return null; // parola non sostituita con la variabile
  return s===s.toUpperCase()?maiuscole(s):s;
}

/* ---- lettore notifiche: Intesa Sanpaolo, Poste (BancoPosta/Postepay), Revolut e simili ---- */
const STOP=String.raw`(?=\s+(?:il|in data|alle|ore|del|dell|con|per|tramite|di|da|in|·|-|–|saldo|importo|rifiutat\w*|negat\w*|autorizzat\w*|effettuat\w*|eseguit\w*|non)\b|\s*[·•]|\s+\d{1,2}[\/.-]\d|\s*[,;\n(|]|\.\s|\.?\s*$)`;
const RE_RIFIUTO=/rifiutat|negat[oa]|non (?:è stat[oa] )?(?:autorizzat|eseguit|riuscit)|declined|fallit|annullat/i;
const RE_ENTRATA=/accredit|rimbors|refund|storno|hai ricevuto|ricevut[oi]|bonifico in (?:entrata|arrivo)|stipendio|ricarica ricevuta|received/i;
// frasi di rito in fondo ai messaggi, che altrimenti sembrano un rifiuto
const RE_RITO=/(?:se\s+)?(?:l'operazione\s+)?non\s+(?:è\s+stat[ao]\s+)?(?:autorizzat|eseguit|effettuat|riconosciut)\w*\s+da\s+(?:te|lei)\b/gi;
function parseNotif(raw,rif){ // rif: giorno di riferimento AAAA-MM-GG (oggi, se manca)
  const oggi=rif||today();
  const s=String(raw||'').replace(/\u00a0/g,' ').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu,' ').trim();
  const out={amt:null,m:null,d:null,conto:null,kind:'spesa',saldo:false};
  if(!s) return out;
  out.conto=/revolut/i.test(s)?'revolut':/poste|postepay|bancoposta|postamat/i.test(s)?'poste':/intesa|sanpaolo|\bxme\b|isybank/i.test(s)?'intesa':null;
  const sk=s.replace(RE_RITO,' ');
  if(RE_RIFIUTO.test(sk)) out.kind='rifiutato';
  else if(RE_ENTRATA.test(sk)) out.kind='entrata';
  // importo: il primo vicino alla valuta che non sia un saldo o un limite
  const N=String.raw`[+-]?(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
  const AM=new RegExp(String.raw`(?:(?:eur|euro|€)\s*(${N}))|(?:(${N})\s*(?:€|eur\b|euro\b))`,'gi');
  let hit=null,x;
  while((x=AM.exec(s))){
    const before=s.slice(Math.max(0,x.index-28),x.index);
    if(/saldo|disponibil|residu|plafond|limite|massimal|spendibil/i.test(before)){out.saldo=true;continue}
    hit=x;break;
  }
  if(hit){
    let v=hit[1]||hit[2];
    if(/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(v.replace(/^[+-]/,''))) v=v.replace(/,/g,'');
    else if(/^\d{1,3}\.\d{3}$/.test(v.replace(/^[+-]/,''))) v=v.replace('.',''); // "€ 1.234" sono migliaia
    out.amt=Math.abs(num(v));
  }
  // esercente
  const pats=[
    new RegExp(String.raw`(?:presso(?:\s+l'esercente)?|c\/o|esercente:?|merchant:?|\bat\b|in favore di|a favore di|beneficiario:?|verso)\s+["']?(.+?)["']?`+STOP,'i')
  ];
  let m=null;
  for(const p of pats){const r=s.match(p); if(r){m=r[1];break}}
  if(!m&&hit){ // subito dopo l'importo: "4,50 € da Bar", "9,99 € pagati a Iliad"
    const rest=s.slice(hit.index+hit[0].length);
    const r=rest.match(new RegExp(String.raw`^\s*(?:€|eur|euro)?\s*(?:[a-zà-ù]+\s+){0,2}?(?:a|da|su|per|in|presso)\s+(?!(?:carta|conto|la|il)\b)(.+?)`+STOP,'i'));
    if(r) m=r[1];
  }
  if(!m){ // "da TABACCHERIA ROSSI" in maiuscolo da qualsiasi parte
    const r=s.match(/\b(?:da|su|a)\s+([A-Z0-9][A-Z0-9&'.\- ]{2,}[A-Z0-9])/);
    if(r&&!/^(EUR|EURO|POS|ATM)$/.test(r[1].trim())) m=r[1];
  }
  if(!m){ // Revolut: il nome dell'esercente è il titolo della notifica, su una riga da solo
    const lines=s.split(/\n+|\s[·•]\s|^[^:\n]{2,25}:\s/).map(l=>(l||'').trim()).filter(Boolean);
    m=lines.find(l=>l.length>=2&&l.length<=40&&!/(eur|euro|€)/i.test(l)&&!/\d{1,3}[.,]\d{2}/.test(l)&&!/\b\d{1,2}\s+(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)/i.test(l)&&!/^\d/.test(l)&&!/pagament|preliev|notific|intesa|sanpaolo|poste|revolut|carta|hai |speso|spes[ai]|addebit|acquist|moviment|operazion|transazion|avviso|messaggi|saldo|autorizz|rifiutat|bonific|ricaric|^ora$|adesso|minut|fa$/i.test(l))||null;
  }
  if(m) out.m=cleanMerchant(m);
  // data
  if(/\boggi\b/i.test(s)) out.d=oggi;
  out.d=parseDate(s)||out.d;
  if(!out.d){const MM=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];const r=s.match(/\b(\d{1,2})\s+(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\.?\s+(\d{4})/i);if(r){const d=r[3]+'-'+pad(MM.indexOf(r[2].toLowerCase())+1)+'-'+pad(+r[1]);if(dataValida(d))out.d=d}}
  if(!out.d){const r=s.match(/\b(\d{1,2})[\/.](\d{1,2})\b(?![.,]\d)(?!\s*(?:€|eur))/i);
    if(r&&+r[2]>=1&&+r[2]<=12){ // senza anno: l'ultima volta che c'è stato quel giorno
      let y=+oggi.slice(0,4), d=y+'-'+pad(+r[2])+'-'+pad(+r[1]);
      if(dataValida(d)&&diffGiorni(oggi,d)>1) d=(y-1)+d.slice(4);
      if(dataValida(d)) out.d=d;
    }}
  return out;
}

/* ---------- importo di Apple Pay ---------- */
const VALUTE=/[$£¥₹]|\b(?:USD|GBP|CHF|JPY|SEK|NOK|DKK|PLN|CZK|HUF|RON|BGN|HRK|TRY|CAD|AUD|CNY|AED|THB|MAD|TND|EGP|ALL|RSD|ISK)\b/i;
function leggiImporto(testo){ // {amt, valuta, dubbio}: amt è null se non si capisce
  const s=pulisci(testo).replace(/−/g,'-').trim();
  if(!s) return {amt:null,valuta:null,dubbio:true};
  if(VALUTE.test(s)) return {amt:null,valuta:'estera',dubbio:true};
  let n=s.replace(/€|\beuro?\b|(?:^|\b)eur(?=\d)/gi,'').replace(/(\d)\s*eur$/i,'$1').replace(/[\s']/g,'');
  const neg=/^-|-$/.test(n); n=n.replace(/^[+-]|-$/g,'');
  if(!/^\d[\d.,]*$/.test(n)) return {amt:null,valuta:null,dubbio:true};
  let v=null;
  const p=n.split(/[.,]/), seps=n.replace(/\d/g,'');
  if(!seps) v=+n;
  else if(seps.includes(',')&&seps.includes('.')){
    const dec=seps[seps.length-1], mig=dec===','?'.':',';
    if(seps.split(dec).length===2&&new RegExp('^\\d{1,3}(\\'+mig+'\\d{3})+\\'+dec+'\\d{1,2}$').test(n)) v=+(n.split(mig).join('').replace(dec,'.'));
  }
  else if(seps.length>1){ if(p.slice(1).every(g=>g.length===3)&&p[0].length<=3) v=+p.join('') }
  else if(p[1].length===1||p[1].length===2) v=+(p[0]+'.'+p[1]);
  else if(p[1].length>3) v=+(p[0]+'.'+p[1]);          // 4.5000000001: numero scritto per esteso
  // una sola separazione e tre cifre ("1.234"): non si può sapere, si chiede
  if(v===null||!isFinite(v)) return {amt:null,valuta:null,dubbio:true};
  v=arrot(v);
  if(v===0) return {amt:null,valuta:'EUR',dubbio:true};
  return {amt:v,valuta:'EUR',dubbio:neg,neg};
}

/* ---------- nomi compatibili: 'si', 'no', 'boh' ---------- */
// parole che non dicono di quale negozio si tratta
const COMUNI=new Set('roma milano italia srl spa store shop negozio supermercato supermercati farmacia tabaccheria tabacchi ristorante pizzeria trattoria osteria caffe pasticceria panificio macelleria libreria ferramenta market mercato centro commerciale italy'.split(' '));
const senzaNome=m=>!m||/^(pagamento|movimento|spesa|operazione|acquisto)?$/.test(mkey(m));
function compatibili(a,b){
  if(senzaNome(a)||senzaNome(b)) return 'boh';
  const x=mkey(a), y=mkey(b);
  if(x===y) return 'si';
  const [c,l]=x.length<y.length?[x,y]:[y,x];
  if((' '+l+' ').includes(' '+c+' ')&&!COMUNI.has(c)||c.length>=6&&!COMUNI.has(c)&&l.includes(c)) return 'si';
  const w=new Set(x.split(' ').filter(p=>p.length>=4&&!COMUNI.has(p)));
  return y.split(' ').some(p=>w.has(p))?'si':'no';
}

/* ---------- archivio ---------- */
function autoVuoto(){return {v:1,k:nuovoCodice(),ios:null,seen:{},dub:[],ign:[],cid:{},tolte:[],lapidi:[],
  banche:{intesa:bancaVuota(),poste:bancaVuota(),revolut:bancaVuota()},prep:{},ultimoPacchetto:null,scontrino:[],copia:null}}
const bancaVuota=()=>({reti:{},zittaFinoA:null,ult:{},ultimo:null});
const vuoto=()=>({tx:[],rules:{},budget:0,auto:autoVuoto()});
const oggetto=x=>x&&typeof x==='object'&&!Array.isArray(x);
const stringhe=x=>Array.isArray(x)?x.filter(s=>typeof s==='string'):[];
const TIPI=['doppio','mano','negozio','capire','valuta','spostati','alto','rifiuto','estratto'];

function sistemaTx(t,senzaImporto){ // null se non è una spesa leggibile
  if(!oggetto(t)) return null;
  const o=Object.assign({},t);
  if(typeof o.amt==='string'&&o.amt.trim()!=='') o.amt=num(o.amt);
  if(!(typeof o.amt==='number'&&isFinite(o.amt))){ if(senzaImporto) o.amt=null; else return null }
  if(!dataValida(o.d)) return null;
  o.id=String(o.id??impronta(JSON.stringify(t))); o.m=o.m==null?(senzaImporto?null:'Movimento'):String(o.m);
  o.cat=typeof o.cat==='string'&&CAT[o.cat]?o.cat:null;
  o.met=typeof o.met==='string'&&MET[o.met]?o.met:'altro';
  o.note=o.note==null?'':String(o.note); o.src=o.src==null?'':String(o.src);
  if(o.rid!==undefined){ o.rid=stringhe(o.rid); o.via=stringhe(o.via).filter(v=>CANALI.includes(v)); o.tv=stringhe(o.tv);
    while(o.tv.length<o.rid.length) o.tv.push(String(o.ts||o.d+'T12:00:00Z')); while(o.via.length<o.rid.length) o.via.push('notifica');
    if(!o.rid.length){delete o.rid;delete o.via;delete o.tv} }
  return o;
}
/* Rimette in ordine un archivio letto (anche vecchio o manomesso) senza perdere niente:
   ciò che non è leggibile finisce in "scarti", conservato. */
function normalizza(dati){
  if(!oggetto(dati)||!Array.isArray(dati.tx)) return null;
  const S=Object.assign({},dati), scarti=Array.isArray(dati.scarti)?dati.scarti.slice():[];
  S.tx=[]; const visti=new Set();
  S.rules=oggetto(dati.rules)?Object.fromEntries(Object.entries(dati.rules).filter(([,v])=>typeof v==='string'&&CAT[v])):{};
  for(const t of dati.tx){
    const o=sistemaTx(t); if(!o){scarti.push(t);continue}
    while(visti.has(o.id)) o.id+='x'; visti.add(o.id);
    if(!o.cat) o.cat=autoCat(o.m,S.rules); S.tx.push(o);
  }
  if(scarti.length) S.scarti=scarti; else delete S.scarti;
  S.budget=typeof dati.budget==='number'&&dati.budget>0?dati.budget:0;
  const A=autoVuoto(), a=oggetto(dati.auto)?dati.auto:null;
  if(a){
    if(/^[A-Z2-9]{10}$/.test(a.k||'')) A.k=a.k;
    if(a.ios===26||a.ios===27) A.ios=a.ios;
    if(oggetto(a.seen)) for(const [k,v] of Object.entries(a.seen)) if(/^[a-z0-9]+$/.test(k)&&typeof v==='string') A.seen[k]=v;
    if(oggetto(a.cid)) for(const [k,v] of Object.entries(a.cid)) if(/^[a-z0-9]+$/.test(k)) A.cid[k]=String(v);
    if(Array.isArray(a.dub)) for(const d of a.dub){ if(!oggetto(d)||!TIPI.includes(d.tipo)) continue; const tx=sistemaTx(d.tx,true); if(!tx) continue;
      A.dub.push({id:String(d.id),tipo:d.tipo,riga:String(d.riga||''),tx,con:d.con==null?null:String(d.con),grezza:!!d.grezza}); }
    if(Array.isArray(a.ign)) A.ign=a.ign.filter(oggetto).slice(0,SOGLIE.maxIgnorati).map(i=>({rid:String(i.rid||''),ts:String(i.ts||''),d:dataValida(i.d)?i.d:today(),banca:BANCHE.includes(i.banca)?i.banca:'altro',canale:CANALI.includes(i.canale)?i.canale:'notifica',testo:String(i.testo||''),motivo:String(i.motivo||''),amt:typeof i.amt==='number'&&isFinite(i.amt)?i.amt:null}));
    A.tolte=(Array.isArray(a.tolte)?a.tolte:[]).map(t=>sistemaTx(t)).filter(Boolean);
    A.lapidi=(Array.isArray(a.lapidi)?a.lapidi:[]).map(t=>sistemaTx(t,true)).filter(Boolean);
    for(const b of BANCHE){ const x=oggetto(a.banche)&&a.banche[b]; if(!oggetto(x)) continue; const y=A.banche[b];
      if(typeof x.zittaFinoA==='string') y.zittaFinoA=x.zittaFinoA;
      for(const c of CANALI){ if(oggetto(x.ult)&&typeof x.ult[c]==='string'&&!isNaN(Date.parse(x.ult[c]))) y.ult[c]=x.ult[c];
        const r=oggetto(x.reti)&&x.reti[c]; if(oggetto(r)) y.reti[c]={passo:Math.max(0,Math.min(9,+r.passo||0)),provaDa:typeof r.provaDa==='string'?r.provaDa:null,esito:typeof r.esito==='string'?r.esito:null,...(r.conRegistra?{conRegistra:true}:{})}; }
      if(oggetto(x.ultimo)&&!isNaN(Date.parse(x.ultimo.ts))) y.ultimo={ts:String(x.ultimo.ts),m:x.ultimo.m==null?null:String(x.ultimo.m),amt:typeof x.ultimo.amt==='number'?x.ultimo.amt:null}; }
    if(oggetto(a.prep)) for(const k of ['dati','cartella','icona','iconaOk','registra','fatta']) if(a.prep[k]) A.prep[k]=true;
    for(const k of ['ultimoPacchetto','copia']) if(typeof a[k]==='string'&&!isNaN(Date.parse(a[k]))) A[k]=a[k];
    A.scontrino=stringhe(a.scontrino);
  }
  // le spese automatiche che ci sono già sono sempre "viste", anche se la copia è senza elenco
  for(const t of S.tx){ for(const r of t.rid||[]) if(!A.seen[r]) A.seen[r]='ok'; if(typeof t.cid==='string') A.cid[t.cid]=t.id; }
  S.auto=A; return S;
}
const copia=S=>JSON.stringify(Object.assign({app:'le-mie-spese',v:1,tx:S.tx,rules:S.rules,budget:S.budget,auto:S.auto},S.scarti?{scarti:S.scarti}:{}));
function leggiCopia(testo,attuale){ // attuale: archivio di adesso, per non rompere il comando già creato
  let d; try{d=JSON.parse(String(testo).replace(/^\ufeff/,'').trim())}catch(e){return null}
  const S=normalizza(d); if(!S) return null;
  if(attuale&&attuale.auto){ const a=attuale.auto, usato=a.ultimoPacchetto||a.prep.icona||a.prep.iconaOk;
    if(usato||!oggetto(d.auto)){ S.auto.k=a.k; S.auto.ios=a.ios||S.auto.ios; S.auto.prep=Object.assign({},S.auto.prep,a.prep); }
    for(const b of BANCHE){ const n=S.auto.banche[b], v=a.banche[b]; n.reti=Object.assign({},n.reti,v.reti); for(const c in v.ult) if(!n.ult[c]||Date.parse(v.ult[c])>Date.parse(n.ult[c])) n.ult[c]=v.ult[c]; if(v.ultimo&&(!n.ultimo||Date.parse(v.ultimo.ts)>Date.parse(n.ultimo.ts))) n.ultimo=v.ultimo; }
    if(!S.auto.ultimoPacchetto) S.auto.ultimoPacchetto=a.ultimoPacchetto; }
  return S;
}

/* ---------- pacchetto nell'indirizzo ---------- */
function leggiIndirizzo(hash){
  if(!/^#arrivi=1(?:&|$)/.test(hash||'')) return null;
  let h=hash, tagliato=false;
  if(h.length>SOGLIE.maxCaratteri){h=h.slice(0,SOGLIE.maxCaratteri);tagliato=true}
  const k=((h.match(/&k=([^&]*)/)||[])[1]||'').slice(0,40);
  const i=h.indexOf('&r='); let r=i<0?'':h.slice(i+3);
  if(/&fine=1$/.test(r)) r=r.slice(0,-7); else tagliato=true;
  let testo=null;
  for(let n=0;n<=(tagliato?12:0)&&testo===null;n++){ try{testo=decodeURIComponent(n?r.slice(0,-n):r)}catch(e){} }
  if(testo===null) return {k,testo:'',tagliato,rovinato:true};
  if(!testo.includes('SP1|')&&/SP1%7C/i.test(testo)){ try{testo=decodeURIComponent(testo)}catch(e){} } // codificato due volte
  if(/^\s*\[[^\]|]*\]\s*$/.test(testo)) return {k,testo:'',tagliato,segnaposto:true};
  return {k,testo,tagliato,rovinato:false,vuoto:!testo.trim()};
}
const RIGA=/^SP1\|\s*(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(:\d\d)?([.,]\d{1,3})?\s?(Z|[+-]\d\d:?\d\d)?\s*\|\s*(intesa|poste|revolut)\s*\|\s*(notifica|wallet|sms)\s*\|([\s\S]*)$/i;
function leggiRighe(testo,tagliato){
  const t=pulisci(testo).replace(/SP1\|(?=\s*\d{4}-\d\d-\d\d[T ])/g,'\nSP1|');
  const pezzi=[];
  for(const l of t.split(/[\r\n]+/)){ const s=l.trim(); if(!s) continue;
    const prima=pezzi[pezzi.length-1];
    if(!/^SP1\|/.test(s)&&prima&&/^SP1\|[^|]*\|[^|]*\|\s*(notifica|sms)\s*\|/i.test(prima)) pezzi[pezzi.length-1]=prima+' · '+s; // messaggio andato a capo
    else pezzi.push(s); }
  if(tagliato) pezzi.pop();
  const conta={}, visti=new Set(), out=[];
  for(const p of pezzi){
    const m=p.match(RIGA); let rid=impronta(p);
    let r={rid,grezzo:p.slice(0,SOGLIE.maxRiga),ok:false};
    if(m){ const [,g,hm,ss,ms,z,banca,canale,resto]=m;
      const ts=g+'T'+hm+(ss||':00')+(ms?ms.replace(',','.'):'')+(z?(z==='Z'?'Z':z.replace(/^(...)(\d\d)$/,'$1:$2')):fusoLocale(g,hm));
      if(dataValida(g)&&!isNaN(Date.parse(ts))){
        let titolo='',corpo=resto; const c=canale.toLowerCase();
        if(c==='wallet'){ const i=resto.lastIndexOf('|'); if(i>=0){titolo=resto.slice(0,i);corpo=resto.slice(i+1)}
          else if(leggiImporto(resto).amt===null){titolo=resto;corpo=''}
          if(leggiImporto(corpo).amt===null&&/€|eur|\d[.,]\d\d\s*$/i.test(titolo)&&leggiImporto(titolo).amt!==null) [titolo,corpo]=[corpo,titolo]; }
        else { const i=resto.indexOf('|'); if(i>=0){titolo=resto.slice(0,i);corpo=resto.slice(i+1)} }
        r=Object.assign(r,{ok:true,preciso:!!ss,ts,t:Date.parse(ts),d:g,banca:banca.toLowerCase(),canale:c,titolo:titolo.trim().slice(0,SOGLIE.maxRiga),corpo:corpo.trim().slice(0,SOGLIE.maxRiga)});
      } }
    // senza i secondi due pagamenti diversi possono essere scritti uguali: si contano
    if(!r.ok||!r.preciso){ conta[rid]=(conta[rid]||0)+1; if(conta[rid]>1) r.rid=impronta(p+'#'+conta[rid]); }
    if(visti.has(r.rid)) continue; visti.add(r.rid); out.push(r);
  }
  return out;
}
function fusoLocale(g,hm){ const o=-new Date(g+'T'+hm+':00').getTimezoneOffset(); return (o<0?'-':'+')+pad(Math.floor(Math.abs(o)/60))+':'+pad(Math.abs(o)%60) }

/* ---------- classificazione ---------- */
const RE_CODICE=/\bOTP\b|codice (?:di )?(?:sicurezza|verifica|conferma|accesso)|usa il codice/i;
const RE_RICHIESTA=/\bautorizza(?:re)?\b|conferma (?:il\b|l')|in attesa di (?:autorizz|conferma|approvaz)/i;
const RE_SPOSTATI=/ricarica|giroconto|bonifico|trasferiment|hai inviato/i;
const RE_PUBBL=/\b(?:fino a|cashback|promo\w*|offert[ae]|scont[oi]|scopri|richiedi|vinci|prestit[oi]|in regalo)\b/i;
const RE_PAROLESPESA=/pagament|pagat|addebit|spes|acquist|preliev/i;
const RE_CERTASPESA=/hai (?:pagato|speso)|pagamento con carta/i;
function nomeSpostati(t){return /giroconto/i.test(t)?'Giroconto':/bonifico/i.test(t)?'Bonifico':/ricarica/i.test(t)?'Ricarica':'Trasferimento'}

/* Torna {esito:'prova'|'ignora'|'rifiuto'|'spesa'|'dubbio', tipo, motivo, amt, m, d} */
function classifica(r){
  if(/^prova$/i.test(r.titolo)) return {esito:'prova'};
  if(r.canale==='wallet'){
    const i=leggiImporto(r.corpo), m=nomeWallet(r.titolo), b={amt:i.amt,m,d:r.d};
    if(i.valuta==='estera') return {esito:'dubbio',tipo:'valuta',...b};
    if(i.amt===null||i.neg) return {esito:'dubbio',tipo:'capire',...b};
    if(!m) return {esito:'dubbio',tipo:'negozio',...b};
    if(RE_SPOSTATI.test(m)||/^(revolut|postepay)\b/i.test(m)) return {esito:'dubbio',tipo:'spostati',...b};
    if(i.amt>SOGLIE.importoAlto) return {esito:'dubbio',tipo:'alto',...b};
    return {esito:'spesa',...b};
  }
  const testo=[r.titolo,r.corpo].filter(Boolean).join(' · ');
  if(RE_CODICE.test(testo)) return {esito:'ignora',motivo:'codice'};
  const p=parseNotif(testo,r.d);
  let d=r.d; if(p.d){const g=diffGiorni(p.d,r.d); if(g>=0&&g<=SOGLIE.giorniDataTesto) d=p.d}
  const amt=p.amt>0?arrot(p.amt):null, b={amt,m:p.m,d};
  if(p.kind==='rifiutato') return {esito:'rifiuto',motivo:'rifiutato',...b};
  if(RE_RICHIESTA.test(testo)) return {esito:'ignora',motivo:'richiesta',...b};
  if(p.kind==='entrata') return RE_CERTASPESA.test(testo)?{esito:'dubbio',tipo:'capire',...b}:{esito:'ignora',motivo:'entrata',...b};
  if(RE_SPOSTATI.test(testo)) return {esito:'dubbio',tipo:'spostati',...b,m:b.m||nomeSpostati(testo)};
  if(RE_PUBBL.test(testo)) return RE_PAROLESPESA.test(testo)?{esito:'dubbio',tipo:'capire',...b}:{esito:'ignora',motivo:'pubblicita',...b};
  if(amt===null){
    if(VALUTE.test(testo)) return {esito:'dubbio',tipo:'valuta',...b};
    if(p.saldo&&!RE_PAROLESPESA.test(testo)) return {esito:'ignora',motivo:'saldo',...b};
    return {esito:'dubbio',tipo:'capire',...b};
  }
  if(!b.m&&/preliev/i.test(testo)) b.m='Prelievo';
  if(!b.m) return {esito:'dubbio',tipo:'negozio',...b};
  if(amt>SOGLIE.importoAlto) return {esito:'dubbio',tipo:'alto',...b};
  return {esito:'spesa',...b};
}

/* ---------- unire e separare ---------- */
const oraDi=t=>Date.parse(t.ts||t.d+'T12:00:00');
const minDt=(t,ms)=>Math.min(...(t.tv&&t.tv.length?t.tv.map(x=>Math.abs(Date.parse(x)-ms)):[Math.abs(oraDi(t)-ms)]));
function unisci(a,b){ // le tracce di b passano ad a: una spesa sola
  if(b.rid){ a.rid=(a.rid||[]).concat(b.rid); a.via=(a.via||[]).concat(b.via); a.tv=(a.tv||[]).concat(b.tv); if(!a.ts) a.ts=b.ts; }
  if(b.cid&&!a.cid) a.cid=b.cid;
  if(senzaNome(a.m)&&b.m){a.m=b.m;a.cat=b.cat}
}
function sciogli(a,b){ // contrario di unisci
  if(b.rid&&a.rid){ for(const r of b.rid){const i=a.rid.indexOf(r); if(i>=0){a.rid.splice(i,1);a.via.splice(i,1);a.tv.splice(i,1)}}
    if(!a.rid.length){delete a.rid;delete a.via;delete a.tv;delete a.ts} }
  if(b.cid&&a.cid===b.cid) delete a.cid;
}
const segna=(S,t,v)=>{for(const r of t.rid||[]) S.auto.seen[r]=v; if(t.cid) S.auto.cid[t.cid]=t.id};
function lapide(S,t){ S.auto.lapidi=S.auto.lapidi.filter(x=>x.id!==t.id); if(t.rid) S.auto.lapidi.push(t); S.auto.lapidi=S.auto.lapidi.slice(-200) }

/* ---------- ricezione ---------- */
/* fonte: 'icona' (dal comando), 'file' (scelti a mano), 'estraneo' (codice diverso, confermato a mano) */
function ricevi(S,testo,o={}){
  const A=S.auto, adesso=o.adesso||new Date(), fonte=o.fonte||'icona';
  const res={righe:0,nuove:[],unite:0,dubbi:0,ignorate:0,gia:0,prova:false,rimandate:0,tolte:0,buco:false,tagliato:!!o.tagliato,canali:{}};
  const prima=!Object.keys(A.seen).length, ultimo=A.ultimoPacchetto;
  const tutte=leggiRighe(testo,o.tagliato); res.righe=tutte.length;
  let righe=tutte.filter(r=>!Object.hasOwn(A.seen,r.rid)); res.gia=tutte.length-righe.length;
  const domani=giornoDi(new Date(adesso.getFullYear(),adesso.getMonth(),adesso.getDate()+1));
  for(const r of righe) if(r.ok&&r.d>domani){r.ok=false;r.futura=true}
  let buone=righe.filter(r=>r.ok).sort((a,b)=>a.t-b.t||(a.rid<b.rid?-1:1)), grezze=righe.filter(r=>!r.ok);
  const max=fonte==='file'?SOGLIE.maxRigheFile:SOGLIE.maxRigheIndirizzo;
  if(buone.length>max){res.rimandate=buone.length-max;buone=buone.slice(-max)}

  if(fonte==='icona'&&!prima&&ultimo&&tutte.some(r=>r.ok)){ // il comando prende solo gli ultimi file: può mancare il pezzo in mezzo?
    const mesi=tutte.filter(r=>r.ok).map(r=>r.d.slice(0,7)).sort();
    const gruppi=new Set(tutte.filter(r=>r.ok).map(r=>r.d.slice(0,7)+(r.canale==='wallet'?r.banca:'avvisi'))).size;
    const nessunaVista=!res.gia&&tutte.length>=SOGLIE.fileLetti;
    if(nessunaVista||gruppi>=SOGLIE.fileLetti&&mesi[0]>giornoDi(new Date(ultimo)).slice(0,7)) res.buco=true;
  }

  for(const r of buone){
    const c=classifica(r);
    if(c.esito==='prova'){A.seen[r.rid]='ok';res.prova=true;continue}
    if(fonte!=='estraneo') segnaVivo(A,r,c,res);
    if(c.esito==='ignora'||c.esito==='rifiuto'){
      if(c.esito==='rifiuto'&&c.amt) rifiuto(S,r,c,res);
      ignora(A,r,c,c.motivo); A.seen[r.rid]='ignorata'; res.ignorate++; continue;
    }
    const tx={id:'a'+r.rid,d:c.d,amt:c.amt,m:c.m,cat:c.m?autoCat(c.m,S.rules):'altro',met:r.banca,note:'',src:'auto',rid:[r.rid],ts:r.ts,via:[r.canale],tv:[r.ts]};
    colloca(S,tx,c,r,res);
  }
  let postoGrezze=SOGLIE.maxGrezze-A.dub.filter(d=>d.grezza).length;
  for(const r of grezze){
    if(RE_CODICE.test(r.grezzo)){A.seen[r.rid]='ignorata';ignora(A,{rid:r.rid,ts:adesso.toISOString(),d:giornoDi(adesso),banca:'altro',canale:'notifica'},{},'codice');res.ignorate++;continue}
    if(postoGrezze--<=0){res.rimandate++;continue}
    const campi=r.grezzo.split('|').map(x=>x.trim()), banca=campi.map(x=>x.toLowerCase()).find(x=>BANCHE.includes(x));
    const wal=/^wallet$/i.test(campi[3]||''), p=parseNotif(r.grezzo,giornoDi(adesso));
    const amt=wal?leggiImporto(campi[campi.length-1]).amt:p.amt>0?arrot(p.amt):null, m=wal?nomeWallet(campi.slice(4,-1).join(' ')):null;
    const d=dataValida((campi[1]||'').slice(0,10))&&!r.futura?campi[1].slice(0,10):giornoDi(adesso);
    A.dub.push({id:'d'+r.rid,tipo:'capire',riga:r.grezzo,grezza:true,con:null,tx:{id:'a'+r.rid,d,amt,m,cat:'altro',met:banca||'altro',note:'',src:'auto',rid:[r.rid],ts:adesso.toISOString(),via:[wal?'wallet':'notifica'],tv:[adesso.toISOString()]}});
    A.seen[r.rid]='dubbio'; res.dubbi++;
  }
  if(res.nuove.length||res.dubbi) S.tx=S.tx.filter(t=>t.src!=='esempio');
  if(fonte==='icona'){
    A.ultimoPacchetto=adesso.toISOString(); A.prep.iconaOk=true; A.prep.icona=true;
    for(const b of BANCHE) for(const c of CANALI){ const x=A.banche[b].reti[c]; if(x&&x.provaDa&&!x.esito&&adesso-Date.parse(x.provaDa)>20e3) x.esito='vuota'; }
  }
  return res;
}
function segnaVivo(A,r,c,res){ // la banca ha scritto davvero? (mai per codici, pubblicità, entrate)
  const x=A.banche[r.banca], leggibile=c.esito==='spesa'||c.esito==='dubbio'&&(c.amt!==null||!!c.m);
  const rete=x.reti[r.canale], inProva=rete&&rete.provaDa&&r.t>=Date.parse(rete.provaDa)-60e3;
  if(!leggibile){ if(inProva&&c.esito==='dubbio'&&!(rete.esito||'').startsWith('ok')) rete.esito='illeggibile'; return }
  if(!x.ult[r.canale]||Date.parse(x.ult[r.canale])<r.t) x.ult[r.canale]=r.ts;
  if(!x.ultimo||Date.parse(x.ultimo.ts)<=r.t) x.ultimo={ts:r.ts,m:c.m||(x.ultimo&&Math.abs(Date.parse(x.ultimo.ts)-r.t)<SOGLIE.doppioAltroCanale?x.ultimo.m:null),amt:c.amt};
  if(inProva&&rete.esito!=='ok') rete.esito=c.esito==='spesa'?'ok':'okdubbio';
  (res.canali[r.banca]=res.canali[r.banca]||{})[r.canale]=true;
}
function ignora(A,r,c,motivo){
  A.ign.unshift({rid:r.rid,ts:r.ts,d:c.d||r.d,banca:r.banca,canale:r.canale,testo:motivo==='codice'?'':[r.titolo,r.corpo].filter(Boolean).join(' · ').slice(0,300),motivo,amt:c.amt||null});
  A.ign=A.ign.slice(0,SOGLIE.maxIgnorati);
}
function rifiuto(S,r,c,res){ // regola R
  const cand=S.tx.filter(t=>t.src==='auto'&&t.rid&&t.met===r.banca&&cents(t.amt)===cents(c.amt)&&r.t-oraDi(t)>=0&&r.t-oraDi(t)<=SOGLIE.doppioAltroCanale&&compatibili(t.m,c.m)!=='no').sort((a,b)=>oraDi(b)-oraDi(a));
  const t=cand[0]; if(!t) return;
  S.tx=S.tx.filter(x=>x!==t); S.auto.scontrino=S.auto.scontrino.filter(i=>i!==t.id); res.nuove=res.nuove.filter(i=>i!==t.id);
  dubbio(S,'rifiuto',t,null,[r.titolo,r.corpo].filter(Boolean).join(' · '),res);
}
function dubbio(S,tipo,tx,con,riga,res){
  S.auto.dub.push({id:'d'+tx.rid[0],tipo,riga,tx,con:con||null,grezza:false}); segna(S,tx,'dubbio'); res.dubbi++;
}
function colloca(S,tx,c,r,res){
  const A=S.auto, canale=r.canale, t0=r.t, riga=[r.titolo,r.corpo].filter(Boolean).join(' · ');
  const stessa=t=>t.rid&&t.met===r.banca&&t.amt!==null&&tx.amt!==null&&cents(t.amt)===cents(tx.amt);
  const altroCanale=t=>stessa(t)&&!t.via.includes(canale);
  const vicino=(l,f)=>l.sort((a,b)=>minDt(f?f(a):a,t0)-minDt(f?f(b):b,t0))[0];
  const nome=t=>compatibili(t.m,tx.m);
  const D10=SOGLIE.doppioAltroCanale;

  // B: stesso pagamento visto da un altro canale (tra spese contate, dubbi in attesa e spese tolte a mano)
  const cB=[];
  for(const t of S.tx) if(altroCanale(t)&&minDt(t,t0)<=D10&&nome(t)==='si') cB.push({t});
  for(const d of A.dub) if(!d.grezza&&altroCanale(d.tx)&&minDt(d.tx,t0)<=D10&&(nome(d.tx)==='si'||senzaNome(d.tx.m)&&senzaNome(tx.m)||d.tipo==='spostati'&&c.tipo==='spostati')) cB.push({t:d.tx,d});
  for(const l of A.lapidi) if(altroCanale(l)&&minDt(l,t0)<=D10&&nome(l)==='si') cB.push({t:l,l});
  const b=vicino(cB,x=>x.t);
  if(b){
    unisci(b.t,tx);
    if(b.l){segna(S,tx,'tolta');res.tolte++;return}
    if(!b.d){segna(S,tx,'unita');res.unite++;return}
    A.seen[r.rid]='dubbio';
    const con=b.d.con&&S.tx.find(t=>t.id===b.d.con), i=con&&con.via?con.via.indexOf(canale):-1;
    // due avvisi per ciascun canale, lontani tra loro: sono due pagamenti veri
    if(b.d.tipo==='doppio'&&i>=0&&Math.abs(Date.parse(con.tv[i])-t0)>SOGLIE.doppioStessoCanale){
      A.dub=A.dub.filter(d=>d!==b.d); nuova(S,b.d.tx,res); res.dubbi=Math.max(0,res.dubbi-1);
    } else res.unite++;
    return;
  }
  if(c.esito==='dubbio'&&c.tipo!=='negozio'){ dubbio(S,c.tipo,tx,null,riga,res); return }
  // C: stesso importo quasi insieme, ma nome diverso o mancante
  const cC=S.tx.filter(t=>altroCanale(t)&&minDt(t,t0)<=D10&&!A.dub.some(d=>d.con===t.id));
  if(cC.length){ dubbio(S,'doppio',tx,vicino(cC).id,riga,res); return }
  if(c.tipo==='negozio'){ dubbio(S,'negozio',tx,null,riga,res); return }
  // C al contrario: prima è arrivata la riga senza negozio, ora quella completa
  const orfano=A.dub.find(d=>d.tipo==='negozio'&&altroCanale(d.tx)&&minDt(d.tx,t0)<=D10);
  // C2: avviso arrivato in ritardo
  const cC2=S.tx.filter(t=>altroCanale(t)&&minDt(t,t0)>D10&&minDt(t,t0)<=SOGLIE.avvisoInRitardo&&nome(t)==='si'&&!A.dub.some(d=>d.con===t.id));
  if(cC2.length){ dubbio(S,'doppio',tx,vicino(cC2).id,riga,res); return }
  // D: stesso canale, stesso negozio, entro 2 minuti
  const cD=S.tx.filter(t=>stessa(t)&&t.via.includes(canale)&&nome(t)==='si'&&Math.abs(Date.parse(t.tv[t.via.indexOf(canale)])-t0)<=SOGLIE.doppioStessoCanale);
  if(cD.length){ dubbio(S,'doppio',tx,vicino(cD).id,riga,res); return }
  // un rifiuto arrivato appena prima della riga Apple Pay
  if(canale==='wallet'&&A.ign.some(i=>i.motivo==='rifiutato'&&i.banca===r.banca&&i.amt&&cents(i.amt)===cents(tx.amt)&&t0-Date.parse(i.ts)>=0&&t0-Date.parse(i.ts)<=SOGLIE.rifiutoPrima)){ dubbio(S,'rifiuto',tx,null,riga,res); return }
  // F: scritta a mano o incollata
  const mano=S.tx.find(t=>!t.rid&&(t.src==='manuale'||t.src==='notifica')&&cents(t.amt)===cents(tx.amt)&&(t.met===tx.met||t.met==='altro')&&t.d===tx.d&&nome(t)==='si'&&!A.dub.some(d=>d.con===t.id));
  if(mano){ dubbio(S,'mano',tx,mano.id,riga,res); return }
  // G: già arrivata con l'estratto conto
  const cG=S.tx.filter(t=>!t.rid&&t.src==='csv'&&cents(t.amt)===cents(tx.amt)&&(t.met===tx.met||t.met==='altro')&&diffGiorni(tx.d,t.d)>=0&&diffGiorni(tx.d,t.d)<=SOGLIE.giorniEstratto&&!A.dub.some(d=>d.con===t.id)).sort((a,b)=>a.d<b.d?-1:1);
  const g=cG.find(t=>nome(t)==='si');
  if(g){ unisci(g,tx); segna(S,tx,'unita'); res.unite++; return }
  if(cG.length){ dubbio(S,'estratto',tx,cG[0].id,riga,res); return }
  nuova(S,tx,res); // E e tutti gli altri casi
  if(orfano){ orfano.tipo='doppio'; orfano.con=tx.id }
}
function nuova(S,tx,res){ S.tx.push(tx); segna(S,tx,'ok'); if(!S.auto.scontrino.includes(tx.id)) S.auto.scontrino.push(tx.id); res.nuove.push(tx.id) }

/* ---------- decisioni di chi usa l'app ---------- */
function tipoDubbio(S,d){ // se la spesa di confronto non c'è più, la domanda cambia
  return ['doppio','mano','estratto'].includes(d.tipo)&&!S.tx.some(t=>t.id===d.con)?(d.tx.amt>0?(senzaNome(d.tx.m)?'negozio':'alto'):'capire'):d.tipo;
}
/* azione: 'conta' (con eventuali amt e m), 'stessa', 'no'. Torna i dati per tornare indietro, o null. */
function rispondi(S,id,azione,dati={}){
  const A=S.auto, d=A.dub.find(x=>x.id===id); if(!d) return null;
  const orig=JSON.parse(JSON.stringify(d)), tx=d.tx;
  if(azione==='conta'){
    if(dati.amt!==undefined) tx.amt=dati.amt; if(dati.m!==undefined) tx.m=dati.m;
    if(!(tx.amt>0)||!tx.m) return null;
    tx.amt=arrot(tx.amt); tx.cat=tx.cat&&tx.cat!=='altro'?tx.cat:autoCat(tx.m,S.rules);
    S.tx.push(tx); segna(S,tx,'ok');
  } else if(azione==='stessa'){
    const con=S.tx.find(t=>t.id===d.con); if(!con) return null;
    unisci(con,tx); segna(S,tx,'unita'); if(tx.cid) A.cid[tx.cid]=con.id;
  } else { segna(S,tx,'tolta'); lapide(S,tx) }
  A.dub=A.dub.filter(x=>x!==d);
  return {azione,dub:orig};
}
function annullaRisposta(S,u){
  if(!u||S.auto.dub.some(d=>d.id===u.dub.id)) return;
  if(u.azione==='conta') S.tx=S.tx.filter(t=>t.id!==u.dub.tx.id);
  else if(u.azione==='stessa'){ const con=S.tx.find(t=>t.id===u.dub.con); if(con) sciogli(con,u.dub.tx) }
  else S.auto.lapidi=S.auto.lapidi.filter(t=>t.id!==u.dub.tx.id);
  S.auto.dub.push(u.dub); segna(S,u.dub.tx,'dubbio');
}
function elimina(S,id){ const t=S.tx.find(x=>x.id===id); if(!t) return null; S.tx=S.tx.filter(x=>x!==t); segna(S,t,'tolta'); lapide(S,t); S.auto.scontrino=S.auto.scontrino.filter(i=>i!==id); return t }
function ripristina(S,t){ if(S.tx.some(x=>x.id===t.id)) return; S.tx.push(t); segna(S,t,'ok'); S.auto.lapidi=S.auto.lapidi.filter(x=>x.id!==t.id) }
function annulla(S,id){ const t=S.tx.find(x=>x.id===id); if(!t) return; S.tx=S.tx.filter(x=>x!==t); segna(S,t,'tolta'); lapide(S,t); S.auto.tolte=S.auto.tolte.filter(x=>x.id!==id).concat(JSON.parse(JSON.stringify(t))) }
function rimetti(S,id){ const t=S.auto.tolte.find(x=>x.id===id); if(!t) return; const l=S.auto.lapidi.find(x=>x.id===id); S.auto.tolte=S.auto.tolte.filter(x=>x!==t); ripristina(S,l||t) }
function vaBene(S){ S.auto.scontrino=[]; S.auto.tolte=[] }
function separa(S,id){
  const t=S.tx.find(x=>x.id===id); if(!t||!t.rid||t.rid.length<2) return null;
  const rid=t.rid.pop(), via=t.via.pop(), ts=t.tv.pop();
  const n=Object.assign({},t,{id:'a'+rid,rid:[rid],via:[via],tv:[ts],ts,src:'auto'}); delete n.cid;
  while(S.tx.some(x=>x.id===n.id)) n.id+='s';
  S.tx.push(n); segna(S,n,'ok'); return n;
}
function recuperaIgnorato(S,rid){ // "È una spesa": diventa una domanda, con i campi da completare
  const A=S.auto, i=A.ign.find(x=>x.rid===rid); if(!i||!i.testo) return null;
  A.ign=A.ign.filter(x=>x!==i); const p=parseNotif(i.testo,i.d);
  const tx={id:'a'+rid,d:i.d,amt:i.amt,m:p.m,cat:p.m?autoCat(p.m,S.rules):'altro',met:i.banca,note:'',src:'auto',rid:[rid],ts:i.ts,via:[i.canale],tv:[i.ts]};
  const d={id:'d'+rid,tipo:'capire',riga:i.testo,tx,con:null,grezza:false}; A.dub.push(d); A.seen[rid]='dubbio'; return d.id;
}

/* ---------- stato delle banche ---------- */
function statoBanca(S,b,adesso=new Date()){
  const A=S.auto, x=A.banche[b], ult=Object.values(x.ult).map(t=>Date.parse(t));
  if(!ult.length){
    const reti=Object.entries(x.reti).filter(([,r])=>r.passo>0||r.provaDa);
    if(!reti.length) return {stato:'da'};
    const p=reti.find(([,r])=>r.provaDa); if(p) return {stato:'prova',canale:p[0],esito:p[1].esito};
    return {stato:'corso',canale:reti[0][0],passo:reti[0][1].passo};
  }
  const giorni=S.tx.filter(t=>t.met===b&&t.rid).map(t=>oraDi(t)).sort((p,q)=>p-q), salti=[];
  for(let i=1;i<giorni.length;i++) salti.push((giorni[i]-giorni[i-1])/864e5);
  salti.sort((p,q)=>p-q); const med=salti.length?(salti[(salti.length-1)>>1]+salti[salti.length>>1])/2:0;
  const abituale=giorni.length>=5, soglia=abituale?Math.max(7,Math.min(21,3*med)):14;
  // si conta fino all'ultima lettura: se è l'utente a non aver aperto l'icona, la banca non c'entra
  const fino=A.ultimoPacchetto?Date.parse(A.ultimoPacchetto):Math.max(...ult);
  const da=Math.max(...ult,x.zittaFinoA?Date.parse(x.zittaFinoA):0), g=Math.floor((fino-da)/864e5);
  return {stato:g>soglia?'muta':'attiva',giorni:Math.max(0,Math.floor((fino-Math.max(...ult))/864e5)),ogni:abituale?Math.max(1,Math.round(med)):null};
}

/* ---------- estratto conto ---------- */
function splitCSV(text,dl){
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true; else if(c===dl){row.push(f);f=''} else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''} else f+=c;}
  if(f||row.length){row.push(f);rows.push(row)}
  return rows.filter(r=>r.some(x=>x.trim()));
}
function leggiEstratto(testo,conto){
  const nonTrovo={err:'Non trovo data e importo in questo file. Scarica i movimenti in CSV o Excel e riprova.'};
  const lines=pulisci(testo).split(/\r?\n/);
  const hi=lines.findIndex(l=>/data|date/i.test(l)&&/(importo|amount|uscite|addebit|dare|ammontare)/i.test(l));
  if(hi<0) return nonTrovo;
  const hl=lines[hi], dl=[';','\t',','].sort((a,b)=>hl.split(b).length-hl.split(a).length)[0];
  const rows=splitCSV(lines.slice(hi).join('\n'),dl), H=rows[0].map(h=>h.toLowerCase().trim());
  const find=(re,ex)=>H.findIndex(h=>re.test(h)&&!(ex&&ex.test(h)));
  let iD=find(/data.*(operaz|contab|acquisto)/); if(iD<0)iD=find(/^data|date|data/);
  const iDesc=find(/descri|causale|esercente|merchant|beneficiar|controparte|operazione|movimento/,/^data|date/), iDesc2=find(/dettagl|note|informazioni/,/^data|date/);
  const iState=find(/^state$|^stato$/), iType=find(/^type$|^tipo$/), iVal=find(/^currency$|^valuta$|^divisa$/);
  if(conto==='auto'){
    const sopra=lines.slice(0,hi).join(' ');
    conto=(H.includes('product')||H.includes('prodotto'))&&iState>=0?'revolut':/intesa|sanpaolo/i.test(sopra)?'intesa':/bancoposta|postepay|poste italiane/i.test(sopra)?'poste':null;
  }
  const iOut=find(/uscit|addebit|^dare|debit/), iAmt=find(/importo|amount|ammontare|valore/);
  if(iD<0||(iOut<0&&iAmt<0)) return nonTrovo;
  if(!conto) return {err:'Non capisco da quale conto arriva il file. Sceglilo qui sopra e carica di nuovo il file.',conto:true};
  const vals=[]; let estere=0;
  for(const r of rows.slice(1)){
    const d=parseDate(r[iD]); if(!d) continue;
    if(iState>=0&&r[iState]&&!/complet|contabilizz|esegu/i.test(r[iState])) continue;
    if(iType>=0&&/exchange|cambio|topup|ricarica/i.test(r[iType]||'')) continue;
    if(iVal>=0&&/^[A-Z]{3}$/i.test((r[iVal]||'').trim())&&!/^eur$/i.test(r[iVal].trim())){estere++;continue}
    let a;
    if(iOut>=0){a=num(r[iOut]); if(isNaN(a)||a===0) continue; a=-Math.abs(a)}
    else {a=num(r[iAmt]); if(isNaN(a)||a===0) continue}
    vals.push({d,a,desc:(iDesc>=0?r[iDesc]||'':'').trim(),desc2:(iDesc2>=0?r[iDesc2]||'':'').trim()});
  }
  if(!vals.length) return estere?{err:'In questo file ci sono solo movimenti in altra valuta, che non so contare.'}:nonTrovo;
  const misto=vals.some(v=>v.a<0)&&vals.some(v=>v.a>0);
  return {conto,estere,entrate:misto?vals.filter(v=>v.a>0).length:0,movimenti:misto?vals.filter(v=>v.a<0):vals};
}
function importa(S,testo,conto){
  const e=leggiEstratto(testo,conto); if(e.err) return e; conto=e.conto;
  const A=S.auto, res={conto,controllate:e.movimenti.length,gia:0,recuperate:[],dubbi:0,entrate:e.entrate,estere:e.estere,tolte:0,mancanti:0,last:null}, conta={};
  let aperti=[];
  for(const v of e.movimenti){
    const amt=arrot(Math.abs(v.a)), all=(v.desc+' '+v.desc2).trim(), base=[v.d,amt.toFixed(2),mkey(all)||all].join('|');
    conta[base]=(conta[base]||0)+1; const n=conta[base], cid=impronta(conto+'|'+base+'|'+n);
    if(!res.last||v.d>res.last) res.last=v.d;
    const altri=conto==='altro'?BANCHE:['altro'];
    if([conto,...altri].some(c=>A.cid[impronta(c+'|'+base+'|'+n)])){res.gia++;continue}
    const pm=parseNotif(all,v.d).m;
    const m=(/^(pagamento|acquisto|addebito|operazione|pos)/i.test(v.desc)&&pm?pm:cleanMerchant(v.desc||v.desc2))||'Movimento';
    aperti.push({v,all,tx:{id:'c'+cid,d:v.d,amt,m,cat:autoCat(all+' '+m,S.rules),met:conto,note:'',src:'csv',cid}});
  }
  const contoOk=t=>t.met===conto||t.met==='altro'||conto==='altro'&&t.met!=='contanti';
  const libera=(t,x)=>!t.cid&&t.amt!==null&&t.src!=='esempio'&&contoOk(t)&&cents(t.amt)===cents(x.tx.amt)&&diffGiorni(t.d,x.tx.d)>=0&&diffGiorni(t.d,x.tx.d)<=SOGLIE.giorniEstratto;
  const nomi=(t,x)=>{const a=compatibili(t.m,x.tx.m); return a==='si'?a:compatibili(t.m,x.all)==='si'?'si':a};
  const pass=(lista,cerca)=>lista.filter(x=>!cerca(x));
  const vicini=(l,x)=>l.sort((a,b)=>diffGiorni(a.d,x.tx.d)-diffGiorni(b.d,x.tx.d))[0];
  aperti.sort((a,b)=>a.tx.d<b.tx.d?-1:a.tx.d>b.tx.d?1:0);
  // 1. spese già contate, stesso negozio
  aperti=pass(aperti,x=>{const t=vicini(S.tx.filter(t=>libera(t,x)&&nomi(t,x)==='si'),x); if(!t) return false; t.cid=x.tx.cid;A.cid[t.cid]=t.id;res.gia++;return true});
  // 2. righe in dubbio: il movimento della banca dice che il pagamento c'è stato
  aperti=pass(aperti,x=>{const d=A.dub.find(d=>d.tx.rid&&libera(d.tx,x)&&nomi(d.tx,x)!=='no'&&d.tipo!=='spostati'); if(!d) return false;
    A.dub=A.dub.filter(y=>y!==d); const t=d.tx; if(senzaNome(t.m)){t.m=x.tx.m;t.cat=x.tx.cat} t.cid=x.tx.cid; S.tx.push(t); segna(S,t,'ok'); res.recuperate.push(t.id); return true});
  // 3. spese che l'utente ha tolto apposta: non tornano
  aperti=pass(aperti,x=>{const t=A.lapidi.find(t=>libera(t,x)&&nomi(t,x)==='si'); if(!t) return false; t.cid=x.tx.cid;A.cid[t.cid]=t.id;res.tolte++;return true});
  // 4. stesso importo, altro nome: si chiede
  aperti=pass(aperti,x=>{const t=vicini(S.tx.filter(t=>libera(t,x)&&!A.dub.some(d=>d.con===t.id&&d.tipo==='estratto')),x); if(!t) return false;
    A.dub.push({id:'d'+x.tx.cid,tipo:'estratto',riga:x.all,tx:x.tx,con:t.id,grezza:false});A.cid[x.tx.cid]=x.tx.id;res.dubbi++;return true});
  // 5. recuperate, tranne i soldi spostati
  for(const x of aperti){
    A.cid[x.tx.cid]=x.tx.id;
    if(RE_SPOSTATI.test(x.all)&&!/telefon|cellular/i.test(x.all)){A.dub.push({id:'d'+x.tx.cid,tipo:'spostati',riga:x.all,tx:x.tx,con:null,grezza:false});res.dubbi++}
    else {S.tx.push(x.tx);res.recuperate.push(x.tx.id)}
  }
  if(res.recuperate.length) S.tx=S.tx.filter(t=>t.src!=='esempio');
  for(const id of res.recuperate) if(!A.scontrino.includes(id)) A.scontrino.push(id);
  const primo=e.movimenti.map(v=>v.d).sort()[0];
  res.mancanti=S.tx.filter(t=>t.rid&&!t.cid&&t.met===conto&&t.d>=primo&&t.d<=res.last).length;
  return res;
}

/* ---------- incolla ---------- */
function incolla(S,testo,oggi=today()){ // più messaggi insieme
  const lines=testo.split(/\n+/).map(l=>l.trim()).filter(Boolean);
  const perLine=lines.length>1&&lines.every(l=>/\d[.,]?\d*\s*(€|eur)|(€|eur)\s*\d/i.test(l));
  const blocchi=(perLine?lines:testo.split(/\n\s*\n/)).map(b=>pulisci(b).trim()).filter(Boolean);
  const res={blocchi:blocchi.length,aggiunte:0,gia:0,dubbi:0,saltate:0,illeggibili:0}, conta={}, A=S.auto;
  for(const b of blocchi){
    const p=parseNotif(b,oggi), c=classifica({canale:'sms',titolo:'',corpo:b.replace(/\n+/g,' · '),d:oggi,banca:p.conto||'altro'});
    if(c.esito==='ignora'||c.esito==='rifiuto'||c.esito==='prova'){res.saltate++;continue}
    if(!c.amt){res.illeggibili++;continue}
    conta[b]=(conta[b]||0)+1; const rid='p'+impronta(b+'#'+conta[b]);
    if(A.seen[rid]){res.gia++;continue} A.seen[rid]='ok';
    const m=c.m||'Pagamento', tx={id:rid,d:p.d||oggi,amt:c.amt,m,cat:autoCat(m,S.rules),met:p.conto||'altro',note:'',src:'notifica'};
    const con=S.tx.find(t=>cents(t.amt)===cents(tx.amt)&&t.d===tx.d&&(t.met===tx.met||t.met==='altro'||tx.met==='altro')&&compatibili(t.m,tx.m)!=='no'&&!A.dub.some(d=>d.con===t.id));
    const tipo=con?'doppio':c.esito==='dubbio'?c.tipo:null;
    if(tipo){A.dub.push({id:'d'+rid,tipo,riga:b,tx:tipo==='negozio'?Object.assign(tx,{m:null}):tx,con:con?con.id:null,grezza:false});res.dubbi++}
    else {S.tx.push(tx);res.aggiunte++}
  }
  if(res.aggiunte) S.tx=S.tx.filter(t=>t.src!=='esempio');
  return res;
}

/* ---------- testi da copiare in Comandi (qui, così le prove li controllano) ---------- */
const TESTI={
  dataOra:"yyyy-MM-dd'T'HH:mm:ss.SSSZZZZZ",
  mese:'yyyy-MM',
  wallet:b=>'SP1|[Data formattata]|'+b+'|wallet|[Esercente]|[Importo]',
  fileWallet:b=>'Spese/[Data formattata]-'+b+'-wallet.txt',
  notifica:b=>b+'|notifica|[Titolo]|[Corpo]',
  sms:b=>b+'|sms|SMS|[Contenuto]',
  aCapo:'[\\r\\n]+', aCapoCon:' · ',
  carta:'[*•]+\\s?\\d{2,4}|\\b\\d{12,19}\\b', cartaCon:'*',
  filtro:'(?i)^(?!.*(\\bOTP\\b|codice (di )?(sicurezza|verifica|conferma|accesso)|usa il codice)).*(€|\\bEUR|[$£]|\\bUSD\\b|\\bGBP\\b|\\bCHF\\b)',
  riga:'SP1|[Data formattata]|[Testo aggiornato]',
  fileAvvisi:'Spese/[Data formattata]-avvisi.txt',
  indirizzo:(base,k)=>base+'#arrivi=1&k='+k+'&r=[Testo codificato]&fine=1'
};

const API={SOGLIE,BANCHE,CANALI,CATS,CAT,METS,MET,TESTI,pad,today,giornoDi,dataValida,cents,diffGiorni,impronta,pulisci,norm,mkey,autoCat,num,parseDate,cleanMerchant,parseNotif,leggiImporto,compatibili,
  vuoto,normalizza,copia,leggiCopia,leggiIndirizzo,leggiRighe,classifica,ricevi,tipoDubbio,rispondi,annullaRisposta,elimina,ripristina,annulla,rimetti,vaBene,separa,recuperaIgnorato,statoBanca,leggiEstratto,importa,incolla,oraDi};
if(typeof module==='object'&&module.exports) module.exports=API; else radice.Logica=API;
})(typeof window==='undefined'?globalThis:window);
