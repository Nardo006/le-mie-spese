(function(){
'use strict';
const $=id=>document.getElementById(id), ua=navigator.userAgent;
const ios=/iphone|ipad|ipod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1), android=/android/i.test(ua);
const installata=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
$(installata?'gia':ios?'iphone':android?'android':'pc').hidden=false;
if(!ios&&!android){ try{ const q=qrcode(0,'M'); q.addData(location.href.split('#')[0].split('?')[0]); q.make(); const i=new Image(); i.src=q.createDataURL(6,8); i.alt='Codice QR con l\'indirizzo di questa pagina'; i.style.maxWidth='100%'; $('qr').appendChild(i) }catch(e){ $('pc').hidden=true } }
let evt=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();evt=e});
$('installa').addEventListener('click',async()=>{
  if(!evt){ $('andmsg').textContent='Se il pulsante non funziona, apri il menu con i tre puntini di Chrome e scegli "Installa app" o "Aggiungi a schermata Home".'; return }
  evt.prompt(); const r=await evt.userChoice; evt=null;
  $('andmsg').textContent=r.outcome==='accepted'?'Installata. Trovi l\'icona "Spese" nella schermata Home.':'Installazione annullata. Puoi riprovare quando vuoi.';
});
addEventListener('appinstalled',()=>{ $('android').hidden=true; $('gia').hidden=false });
})();
