/* Sổ Tiền – service worker. Đổi CACHE mỗi lần ra bản mới. Trang chính lấy từ mạng trước để nhận bản mới; mạng chậm quá CHO mili giây, mất mạng hoặc trả về trang lạ thì mở bản đã lưu. */
const CACHE = 'sotien-2.41.0', CHO = 3000;
const FILES = ['./manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
const APP = './index.html';
/* Tải trọn trang app. Chỉ nhận khi máy chủ báo tốt và đúng là trang của Sổ Tiền, đủ tới dòng cuối */
async function taiApp() {
  const res = await fetch(APP, { cache: 'no-cache' });
  const text = await res.text();
  if (!res.ok || !/var APP_VERSION='/.test(text) || !/<\/html>\s*$/.test(text)) throw new Error('Không phải trang của app');
  const moi = () => new Response(text, { headers: { 'content-type': 'text/html;charset=utf-8' } });
  await (await caches.open(CACHE)).put(APP, moi());
  return moi();
}
async function banLuu() { return (await caches.open(CACHE)).match(APP); }
async function moApp(tai) {
  const luu = await banLuu();
  if (!luu) return tai;
  return Promise.race([tai.catch(() => luu), new Promise(r => setTimeout(() => r(luu), CHO))]);
}
self.addEventListener('install', e => {
  e.waitUntil(Promise.all([taiApp(), caches.open(CACHE).then(c => c.addAll(FILES))]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('sotien-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url), goc = new URL(self.registration.scope);
  if (url.origin !== location.origin) return; // Google Sheets, thư viện Excel: đi thẳng ra mạng
  if (url.pathname === goc.pathname || url.pathname === goc.pathname + 'index.html') {
    const tai = taiApp();
    e.waitUntil(tai.catch(() => {})); // mạng chậm: tải nốt ở nền để lần mở sau có bản mới
    e.respondWith(moApp(tai));
    return;
  }
  if (req.mode === 'navigate') return;
  e.respondWith(caches.open(CACHE).then(c => c.match(req)).then(r => r || fetch(req)));
});
