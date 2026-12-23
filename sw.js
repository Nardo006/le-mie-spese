// Fa aprire l'app anche senza internet. Cambia VERSIONE ogni volta che aggiorni i file.
const VERSIONE = 'spese-v2';
const FILE = ['./', './index.html', './installa.html', './stile.css', './logica.js', './archivio.js', './guida.js', './app.js', './installa.js',
  './manifest.webmanifest', './caratteri/red-hat-display-latin-wght-normal.woff2', './caratteri/red-hat-text-latin-wght-normal.woff2',
  './lib/xlsx.full.min.js', './lib/qrcode.js', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE)).then(() => self.skipWaiting()));
});
// Toglie solo le copie vecchie di questa app, non quelle di altri siti allo stesso indirizzo.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('spese-') && n !== VERSIONE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
// Prima prova la rete, per 3 secondi. Se manca internet o è lenta, usa la copia salvata.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSIONE);
    const salvata = () => c.match(e.request, { ignoreSearch: true });
    const rete = fetch(e.request).then(r => { if (r.ok && !r.redirected) c.put(e.request, r.clone()).catch(() => {}); return r; });
    rete.catch(() => {});
    const tempo = new Promise(ok => setTimeout(ok, 3000));
    const r = await Promise.race([rete.catch(() => null), tempo]);
    if (r && r.ok) return r;
    const s = await salvata();
    if (s) return s;
    if (e.request.mode === 'navigate') { const i = await c.match('./index.html'); if (i) return i; }
    return r || rete;
  })());
});
