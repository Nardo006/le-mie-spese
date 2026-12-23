/* Le mie spese: salvataggio sul telefono, in chiaro o cifrato con il PIN.
   Stesse chiavi e stessa cifratura della versione precedente. */
(function (radice) {
'use strict';
const L=typeof module==='object'&&module.exports?require('./logica.js'):radice.Logica;
const PK='spese.v1', EK='spese.enc.v1', ROTTO='spese.v1.rotto';
const b64=u=>{let s='';for(const c of new Uint8Array(u))s+=String.fromCharCode(c);return btoa(s)};
const ub64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(pin,sl){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:sl,iterations:250000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
class Bloccato extends Error{}
class Rovinato extends Error{}

/* mem: localStorage; blocchi: navigator.locks (se c'è) */
function crea(mem,blocchi){
  let S=null, key=null, salt=null, fila=Promise.resolve();
  const get=k=>{try{return mem.getItem(k)}catch(e){return null}};
  const del=k=>{try{mem.removeItem(k)}catch(e){}};
  const cifrato=()=>{const t=get(EK);if(!t)return null;try{const e=JSON.parse(t);ub64(e.s);ub64(e.i);ub64(e.c);if(!e.s||!e.i||!e.c)throw 0;return e}catch(e){throw new Rovinato()}};
  // una modifica alla volta, anche tra schede diverse
  const inFila=fn=>blocchi&&blocchi.request?blocchi.request('spese',fn):(fila=fila.then(fn,fn));

  async function decifra(k,e){
    let t; try{t=await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(e.i)},k,ub64(e.c))}catch(x){throw new Bloccato()}
    let s=null; try{s=L.normalizza(JSON.parse(new TextDecoder().decode(t)))}catch(x){}
    if(!s) throw new Rovinato(); return s;
  }
  async function leggi(k){ // l'archivio com'è adesso, comprese le modifiche di altre schede
    const e=cifrato();
    if(e){ if(!k) throw new Bloccato(); return {s:await decifra(k,e),k} }
    const t=get(PK); if(!t) return {s:null,k:null};
    let s=null; try{s=L.normalizza(JSON.parse(t))}catch(x){}
    if(!s) throw new Rovinato(); return {s,k:null};
  }
  async function scrivi(s,k,sl){
    if(k){ const iv=crypto.getRandomValues(new Uint8Array(12));
      const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(s)));
      mem.setItem(EK,JSON.stringify({s:b64(sl),i:b64(iv),c:b64(ct)})); del(PK);
    } else { mem.setItem(PK,JSON.stringify(s)); del(EK); }
  }
  const api={
    get S(){return S}, get protetto(){return !!key},
    /* 'pronto' | 'nuovo' | 'recuperato' (era illeggibile, copia messa da parte) | 'bloccato' | 'rovinato' */
    async apri(){ return inFila(async()=>{
      try{ if(cifrato()) return 'bloccato' }catch(e){ return 'rovinato' }
      const t=get(PK);
      if(t){ try{S=(await leggi(null)).s;return 'pronto'}catch(e){}
        // illeggibile: prima se ne tiene una copia, e solo dopo si ricomincia
        let n=ROTTO,i=2; while(get(n)!==null&&get(n)!==t) n=ROTTO+'.'+i++;
        try{mem.setItem(n,t)}catch(e){return 'rovinato'}
        if(get(n)!==t) return 'rovinato';
        S=L.vuoto(); try{await scrivi(S,null)}catch(e){} return 'recuperato'; }
      S=L.vuoto(); try{await scrivi(S,null)}catch(e){} return 'nuovo';
    }) },
    async sblocca(pin){ // true, false (PIN sbagliato) oppure 'rovinato'
      let e; try{e=cifrato()}catch(x){return 'rovinato'} if(!e){const r=await api.apri();return r==='pronto'}
      const sl=ub64(e.s), k=await derive(pin,sl);
      try{S=await decifra(k,e);key=k;salt=sl;return true}catch(x){return x instanceof Rovinato?'rovinato':false}
    },
    blocca(){ if(!key) return false; S=null;key=null;salt=null; return true },
    /* Rilegge, modifica una copia, salva. Se non riesce a salvare non cambia niente. */
    async muta(fn){ const k0=key, sl0=salt; return inFila(async()=>{
      let r; try{r=await leggi(k0)}catch(e){return {ok:false,motivo:e instanceof Bloccato?'bloccato':'rovinato'}}
      const s=r.s||L.normalizza(JSON.parse(JSON.stringify(S||L.vuoto())));
      const res=fn(s);
      try{await scrivi(s,r.k,sl0)}catch(e){return {ok:false,motivo:'pieno'}}
      if(k0&&!key) return {ok:true,res,chiuso:true};   // si è bloccata nel frattempo: salvato, ma non si mostra
      S=s; if(!r.k){key=null;salt=null}
      return {ok:true,res};
    }) },
    async ricarica(){ // un'altra scheda ha salvato
      if(!S) return 'bloccato';
      try{const r=await leggi(key);if(r.s)S=r.s;if(!r.k){key=null;salt=null}return 'pronto'}catch(e){return e instanceof Bloccato?'bloccato':'rovinato'}
    },
    async mettiPin(pin){ const k0=key; return inFila(async()=>{
      let r; try{r=await leggi(k0)}catch(e){return false}
      try{const sl=crypto.getRandomValues(new Uint8Array(16)),k=await derive(pin,sl),s=r.s||S;await scrivi(s,k,sl);S=s;key=k;salt=sl;return true}catch(e){return false}
    }) },
    async togliPin(){ const k0=key; return inFila(async()=>{
      try{const r=await leggi(k0);await scrivi(r.s,null);S=r.s;key=null;salt=null;return true}catch(e){return false}
    }) },
    copieRotte(){ const o=[];for(let n=ROTTO,i=2;get(n)!==null;n=ROTTO+'.'+i++)o.push(get(n));return o },
    dimenticaRotte(){ for(let n=ROTTO,i=2;get(n)!==null;n=ROTTO+'.'+i++)del(n) },
    grezzo(){ return get(EK)||get(PK)||'' }
  };
  return api;
}
const API={crea,PK,EK,ROTTO,derive,b64};
if(typeof module==='object'&&module.exports) module.exports=API; else radice.Archivio=API;
})(typeof window==='undefined'?globalThis:window);
