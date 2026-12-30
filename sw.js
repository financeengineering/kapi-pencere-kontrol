// Site dosyalarını saklar ki uygulama sahada bağlantı yokken de açılsın.
const AD = 'site-9';
const TEMEL = ['./', 'index.html', 'stil.css', 'app.js', 'depo.js', 'dil.js', 'pdf.js', 'config.js', 'manifest.webmanifest', 'ikon.svg',
  'vendor/supabase.js', 'vendor/write-excel-file.min.js', 'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs', 'vendor/pdfjs/pdf.renderer.min.mjs',
  'vendor/pdfjs/wasm/openjpeg.wasm', 'vendor/pdfjs/wasm/jbig2.wasm', 'vendor/pdfjs/wasm/qcms_bg.wasm'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(AD).then(c => c.addAll(TEMEL))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== AD).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const kutuphane = u.pathname.includes('/vendor/');
  e.respondWith((async () => {
    const c = await caches.open(AD), eski = await c.match(e.request, { ignoreSearch: true });
    if (kutuphane && eski) return eski;
    try { const y = await fetch(e.request); if (y.ok && y.status === 200) c.put(e.request, y.clone()); return y; }
    catch (h) { if (eski) return eski; throw h; }
  })());
});
