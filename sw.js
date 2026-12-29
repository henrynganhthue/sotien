/* Sổ Tiền – service worker. Đổi CACHE mỗi lần ra bản mới. Trang chính lấy từ mạng trước để nhận bản mới; mạng chậm quá CHO mili giây, mất mạng hoặc trả về trang lạ thì mở bản đã lưu. */
const CACHE = 'sotien-2.49.0', CHO = 3000, CHO_LAU = 20000;
const FILES = ['./manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
const APP = './index.html';
/* Số bản dạng 2.46.0 thành một số để so lớn nhỏ */
const soBan = v => v.split('.').reduce((a, x) => a * 1000 + Number(x), 0);
/* Tải trọn trang app. Chỉ nhận khi máy chủ báo tốt, đúng là trang của Sổ Tiền, đủ tới dòng cuối và không cũ hơn bản của file này (máy chủ có lúc phát sw.js mới kèm trang cũ). phaiLuu: lúc cài bắt buộc lưu được; lúc mở app thì máy đầy, không lưu được vẫn trả trang ra */
async function taiApp(phaiLuu) {
  const res = await fetch(APP, { cache: 'no-cache' });
  const text = await res.text();
  const ban = /var APP_VERSION='([\d.]+)'/.exec(text);
  if (!res.ok || !ban || soBan(ban[1]) < soBan(CACHE.slice(7)) || !/<\/html>\s*$/.test(text)) throw new Error('Không phải trang của app');
  const moi = () => new Response(text, { headers: { 'content-type': 'text/html;charset=utf-8' } });
  try { await (await caches.open(CACHE)).put(APP, moi()); } catch (e) { if (phaiLuu) throw e; }
  return moi();
}
async function banLuu() { try { return await (await caches.open(CACHE)).match(APP); } catch (e) { return undefined; } }
const doi = (ms, f) => new Promise(r => setTimeout(() => r(f()), ms));
/* Chưa có bản lưu mà mạng cũng không tới: báo rõ thay vì để màn hình trắng */
const loiMang = () => new Response('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sổ Tiền</title><body style="font:17px system-ui;padding:40px 24px;text-align:center"><h1 style="font-size:20px">Chưa tải được app</h1><p>Mạng đang yếu. Dữ liệu trong máy vẫn còn nguyên.</p><p><a href="./">Thử lại</a></p></body></html>', { status: 503, headers: { 'content-type': 'text/html;charset=utf-8' } });
async function moApp(tai) {
  const luu = await Promise.race([banLuu(), doi(CHO, () => undefined)]);
  if (!luu) return Promise.race([tai.catch(loiMang), doi(CHO_LAU, loiMang)]);
  return Promise.race([tai.catch(() => luu), doi(CHO, () => luu)]);
}
/* Cài bản mới: đủ mọi file mới chuyển. Thiếu file nào thì dọn phần tải dở, bản đang dùng giữ nguyên. Bộ lưu đã có từ trước (có thể đang được dùng) thì không xóa */
async function cai() {
  const coSan = await caches.has(CACHE), kq = await Promise.allSettled([taiApp(true), caches.open(CACHE).then(c => c.addAll(FILES))]), loi = kq.find(x => x.status === 'rejected');
  if (loi) { if (!coSan) await caches.delete(CACHE); throw loi.reason; }
  return self.skipWaiting();
}
self.addEventListener('install', e => { e.waitUntil(cai()); });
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
