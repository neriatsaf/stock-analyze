// שכבת האפליקציה: שומרת את האתר עצמו כדי שייפתח גם בלי רשת.
// בקשות לספקי הנתונים (שבכתובת שלהן יש את המפתח האישי) לא עוברות כאן ולא נשמרות.
const VERSION = '__VERSION__';
const CACHE = 'stock-analyzer-' + VERSION;
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-192.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('stock-analyzer-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // רק קבצים של האתר עצמו. נתונים מבחוץ, וגם קבצי הנתונים במאגר, תמיד מהרשת
  if (url.origin !== self.location.origin || url.search) return;
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  if (req.mode === 'navigate') {
    // הדף עצמו: קודם מהרשת, כדי שגרסה חדשה תגיע מיד. בלי רשת, מהשמור
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', cp)); } return r; })
      .catch(() => caches.match('./index.html').then(r => r || caches.match('./'))));
    return;
  }
  const rel = './' + url.pathname.slice(scope.pathname.length);
  if (!SHELL.includes(rel)) return;
  e.respondWith(caches.match(req).then(r => r || fetch(req)));
});
