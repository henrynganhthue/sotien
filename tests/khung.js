/* Khung chạy thử app trong trình duyệt. Chỉ dùng số giả. APP=thư mục khác để thử bản cũ. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.env.APP || path.join(__dirname, '..');
const { sheet } = require('./sheet-gia');
const TYPES = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
/* Mở lối gọi hàm bên trong app cho bài thử (chỉ có trong bản do máy chủ thử phát ra) */
const page = () => fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace('function metrics(){', 'window.__e=function(s){return eval(s)};function metrics(){');
async function start() {
  const st = { mode: 'ok', body: null, gs: null, chan: null, thay: null, hong: null };
  const srv = http.createServer((q, r) => {
    const u = q.url.split('?')[0], f = u === '/' ? 'index.html' : u.slice(1), app = f === 'index.html';
    if (u === '/exec') { let b = ''; q.setEncoding('utf8'); q.on('data', x => b += x).on('end', async () => { const o = JSON.parse(b); if (st.chan) await st.chan(o); const t = st.gs.post(o); if (st.mat && await st.mat(o)) return r.destroy(); r.writeHead(200, { 'content-type': 'application/json' }); r.end(t); }); return; }
    if (st.mode === 'treo' && app) return; /* không bao giờ trả lời */
    if (st.mode === 'nghen' && app) { r.writeHead(200, { 'content-type': TYPES['.html'] }); r.write('<!DOCTYPE html>'); return; } /* gửi dở rồi đứng */
    if (st.mode === 'loi500' && app) { r.writeHead(500, { 'content-type': TYPES['.html'] }); return r.end('<h1>Loi may chu</h1>'); }
    if (st.mode === 'trangla' && app) { r.writeHead(200, { 'content-type': TYPES['.html'] }); return r.end('<h1>Dang nhap wifi</h1>'); }
    if (f === 'khac/' || f === 'khac.html') { r.writeHead(200, { 'content-type': TYPES['.html'] }); return r.end('<h1>Trang khac</h1>'); }
    const p = path.join(ROOT, f);
    if (st.hong && st.hong.test(f)) { r.writeHead(404); return r.end(''); } /* file này máy chủ chưa có */
    if (!fs.existsSync(p) || !fs.statSync(p).isFile()) { r.writeHead(404); return r.end(''); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain', 'cache-control': 'no-store' });
    const moi = app ? (st.body ? st.body(page()) : page()) : fs.readFileSync(p); /* thay: phát bản khác của index.html, sw.js để thử lúc lên bản mới */
    r.end(st.thay && /^(index\.html|sw\.js)$/.test(f) ? st.thay(f, String(moi)) : moi);
  });
  await new Promise(k => srv.listen(0, k));
  const browser = await chromium.launch(), url = 'http://localhost:' + srv.address().port + '/';
  return {
    st, url, browser, sheet: src => (st.chan = st.mat = null, st.gs = sheet(src || fs.readFileSync(path.join(ROOT, 'Code.gs'), 'utf8'))),
    async open(o = {}) {
      const c = await browser.newContext({ serviceWorkers: o.sw ? 'allow' : 'block', viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Ho_Chi_Minh' });
      const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
      if (o.now !== null) await p.clock.setFixedTime(new Date(o.now || '2026-12-28T05:00:00Z'));
      await p.goto(url); await p.waitForFunction(() => window.__e && window.__e('S.accounts.length>0'));
      p.run = (fn, a) => p.evaluate(([s, a]) => window.__e('(' + s + ')')(a), [fn.toString(), a]);
      await p.run(nen);
      return p;
    },
    ngatMang() { srv.closeAllConnections(); }, /* cắt các kết nối đang treo, như khi mạng rớt hẳn */
    async stop() { await browser.close(); srv.closeAllConnections(); srv.close(); }
  };
}
/* Dữ liệu nền: 1 ngân hàng 50 tr, 1 thẻ, 1 khoản vay, 1 quỹ; có lương 6 kỳ. Ghi cả xuống bộ nhớ */
function nen() {
  const M = 1e6, now = '2026-06-01T00:00:00.000Z';
  S.transactions = []; S.fundMoves = [];
  const A = (id, type, name, ob, x) => Object.assign({ id, type, name, icon: '🏦', openingBalance: ob * M, inTotal: true, archived: false, sortOrder: 1, createdAt: now }, x);
  S.accounts = [A('nh', 'bank', 'Ngân hàng thử', 50), A('the', 'credit', 'Thẻ thử', 0, { card: { stmtDay: 20, dueDay: 5, apr: 30, since: '2026-05-01', limit: 100 * M } }), A('vay', 'loan', 'Vay thử', -30, { loan: { principal: 30 * M, rate: 12, termMonths: 24, monthly: 2 * M, payDay: 5, startDate: '2026-11-20' } })];
  S.funds = [{ id: 'q', name: 'Quỹ thử', kind: 'sinking', target: 0, sortOrder: 1, archived: false, accountId: null }];
  S.settings.v2start = '2026-06-25'; S.settings.budget = { salary: 45 * M, debt: 0, need: 25 * M, flex: 14 * M, emergency: 0, payDay: 25, phase: 'payoff', groups: { nhau: 3 * M, anngoai: 3 * M, khac: 8 * M, phithe: 0 }, items: {} };
  S.settings.forecast = { tet: 0, tetMonth: 1, oth: 0, cycles: 12, bigs: [] };
  const sal = S.categories.find(c => c.role === 'salary');
  const w = ['2026-06-25', '2026-07-25', '2026-08-25', '2026-09-25', '2026-10-25', '2026-11-25', '2026-12-25'].map((d, i) => ({ id: 'l' + i, type: 'income', amount: 45 * M, date: d, accountId: 'nh', categoryId: sal.id, createdAt: d + 'T03:00:00.000Z', deletedAt: null, splitDone: true, synced: 1 }));
  S.transactions = w; S.accounts[0].openingBalance = (50 - 45 * 7) * M; sortTx();
  return Promise.all(['accounts', 'transactions', 'funds', 'fundmoves'].map(s => DBX.clear(s))).then(() => Promise.all([DBX.bulkPut('accounts', S.accounts), DBX.bulkPut('transactions', S.transactions), DBX.bulkPut('funds', S.funds)].concat(['v2start', 'budget', 'forecast'].map(k => setSetting(k, S.settings[k]))))).then(() => render());
}
module.exports = { start, ROOT };
