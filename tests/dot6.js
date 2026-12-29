/* Đợt 6: tách mã, ghép thành một file. Chỉ dùng số giả */
const A = require('assert'), fs = require('fs'), path = require('path'), G = path.join(__dirname, '..'), doc = f => fs.readFileSync(path.join(G, f), 'utf8');
/* Bộ đọc mã có sẵn trong playwright */
const phanTich = () => {
  const { babelParse, traverse } = require(path.join(path.dirname(require.resolve('playwright/package.json')), 'lib/transform/babelBundle'));
  return ma => { let o; traverse(babelParse("(function(){'use strict';" + ma + '\n})()', 'ma.js', false), { Program(p) { const f = p.get('body.0.expression.callee'); o = { p: f, ngoai: Object.keys(p.scope.globals), ten: f.scope.bindings }; } }); return o; };
};
/* Số giả nhiều loại: hai thẻ, một thẻ quá hạn, hai quỹ, khoản chi lớn, khoản định kỳ, chi rải sáu tháng */
const SO = () => {
  const M = 1e6, n = '2026-06-01T00:00:00.000Z', c = (id, no, card) => S.accounts.push({ id, type: 'credit', name: 'Thẻ ' + id, icon: '💳', openingBalance: -no * M, inTotal: true, archived: false, sortOrder: 5, createdAt: n, card: Object.assign({ stmtDay: 20, dueDay: 5, apr: 30, since: '2026-05-01', limit: 100 * M }, card) });
  c('Xanh', 11); c('Cam', 2, { stmtDay: 1, dueDay: 20 });
  S.funds.push({ id: 'tet', name: 'Quỹ Tết', kind: 'sinking', target: 30 * M, sortOrder: 2, archived: false, accountId: null, perCycle: 0, due: '2027-01-25' }, { id: 'kc', name: 'Quỹ khẩn cấp', kind: 'emergency', target: 0, sortOrder: 0, archived: false, accountId: null });
  S.fundMoves.push({ id: 'm1', fundId: 'kc', amount: 9 * M, date: '2026-12-01', source: 'manual', note: '', createdAt: n, deletedAt: null }, { id: 'm2', fundId: 'tet', amount: 7 * M, date: '2026-11-26', source: 'manual', note: '', createdAt: n, deletedAt: null });
  Object.assign(S.settings.forecast, { birth: '1988-03', retireAge: 60, raisePct: 5, inflPct: 4, bigs: [{ id: 'b1', name: 'Chi Tết', amount: 30 * M, ym: '2027-01', every: 12, fundId: 'tet' }, { id: 'b2', name: 'Điện thoại', amount: 20 * M, ym: '2028-02', every: 36, fundId: null }] });
  S.settings.recurring = [{ id: 'r', name: 'Học phí', amount: 5 * M, kind: 'expense', every: 'month', day: 30, start: '2026-10-01', fundId: null, categoryId: null, accountId: 'nh' }];
  const cs = S.categories.filter(c => c.kind === 'expense' && c.parentId); for (let i = 0; i < 120; i++) { const d = addDays('2026-06-26', Math.floor(i * 1.5)); S.transactions.push({ id: 't' + i, type: 'expense', amount: (37 + i * 53 % 900) * 1000, date: d, accountId: i % 3 ? 'nh' : 'the', categoryId: cs[i * 7 % cs.length].id, note: 'thử ' + i, createdAt: d + 'T03:00:00.000Z', deletedAt: null, synced: 1 }); } sortTx();
};
const TINH = () => { const mot = () => [metrics(), payGap(), flexReal(budgetStatus()), cardPlan().steps, cardSetAside(cardPlan(), 1), [12, 36, 120].map(n => forecast({ span: n })), liveFunds().map(f => [fundNeeds(f), fundState(f)]), netByMonth(0), recDue(), cards().map(a => cardStatus(a)), penPlan(), allocPlan(45e6), dueAlerts().map(x => dueTxt(x.s.due)), backupCheck(Object.assign(backupData(), { exportedAt: '' })) !== null];
  /* số lẻ so tới 10 chữ số: hai trình chạy mã làm tròn phép lũy thừa khác nhau ở chữ số thứ 16 */
  const a = mot(); CLOTS = null; S.transactions.filter(t => t.type === 'expense').slice(0, 30).forEach(t => { t.deletedAt = '2026-12-28T00:00:00.000Z'; }); S.accounts[0].openingBalance -= 3e6; const b = mot(); return JSON.stringify([a, b], (k, v) => v === Infinity ? 'vô hạn' : typeof v === 'number' && v % 1 ? Number(v.toPrecision(10)) : v); };
const doiBan = (t, ban) => t.replace(/var APP_VERSION='[\d.]+'/, "var APP_VERSION='" + ban + "'").replace(/const CACHE = 'sotien-[^']+'/, "const CACHE = 'sotien-" + ban + "'");
const ban = p => p.evaluate(() => window.__e('APP_VERSION'));

module.exports = {
  'index.html và sw.js đúng bằng bản ghép từ src/': async () => { const r = require('../ghep').ghep(); for (const f of ['index.html', 'sw.js']) A.ok(doc(f) === r[f], f + ' lệch, chạy node ghep.js'); A.ok(r['sw.js'].includes("'sotien-" + r.ban + "'")); },
  'src/tinh.js: không gọi giao diện, không đụng trình duyệt, không tạo HTML': async () => {
    const o = phanTich()(doc('src/tinh.js')); A.deepEqual(o.ngoai.filter(x => !['String', 'Number', 'Boolean', 'Array', 'Object', 'Date', 'Math', 'JSON', 'Promise', 'Infinity', 'undefined', 'isNaN', 'isFinite'].includes(x)), []);
    const h = []; o.p.traverse({ StringLiteral(p) { if (/<\/?[a-z]/i.test(p.node.value)) h.push(p.node.value); }, TemplateElement(p) { if (/<\/?[a-z]/i.test(p.node.value.raw)) h.push(p.node.value.raw); } }); A.deepEqual(h, []);
  },
  'app chỉ đăng ký bộ giữ trang, không trao đổi gì thêm, nên bản cũ của nó vẫn chạy được với app mới': async () => {
    const m = doc('src/tinh.js') + doc('src/logo.js') + doc('src/giao-dien.js'), sw = doc('sw.js'); A.equal(m.split('navigator.serviceWorker').length, 2); A.ok(m.includes("navigator.serviceWorker.register('./sw.js')")); A.ok(!/\bcaches\b/.test(m)); A.ok(!/addEventListener\('message'|postMessage/.test(sw));
  },
  'ghép lại: không trùng tên, giao diện chỉ gán lại hai biến của phần tính (S là kho chung, sửa bên trong là bình thường)': async () => {
    const f = phanTich(), t = f(doc('src/tinh.js')), u = f(doc('src/logo.js') + doc('src/giao-dien.js')); A.deepEqual(Object.keys(t.ten).filter(x => u.ten[x]), []);
    const ghi = new Set(), la = u.p.scope.getProgramParent().globals, w = f(doc('src/tinh.js') + doc('src/logo.js') + doc('src/giao-dien.js')), moc = doc('src/tinh.js').length;
    Object.keys(t.ten).forEach(x => w.ten[x].constantViolations.forEach(v => { if (v.node.start > moc + 50) ghi.add(x); })); A.deepEqual([...ghi].sort(), ['CLOTS', 'E']); A.ok(la.S);
    for (const [x, b] of Object.entries(w.ten)) A.ok(b.path.isFunctionDeclaration() || b.kind === 'var', x + ' phải là var hoặc function'); A.deepEqual(Object.entries(w.ten).filter(([, b]) => b.constantViolations.some(v => v.isFunctionDeclaration() || v.isVariableDeclarator())).map(x => x[0]), []);
  },
  'phần tính chạy riêng trong Node ra đúng như trong app, kể cả sau khi sửa dữ liệu': async k => {
    const mui = process.env.TZ; process.env.TZ = 'Asia/Ho_Chi_Minh';
    try { for (const now of ['2026-12-28T05:00:00Z', '2027-02-28T16:59:30Z', '2028-02-29T03:00:00Z']) {
      const p = await k.open({ now }); await p.run(SO); const s = await p.run(() => JSON.stringify(S)), app = await p.run(TINH), run = require('./tinh-node')(now);
      run(s => { S = JSON.parse(s); }, s); const n = run(TINH); A.ok(app.length > 20000); A.ok(n === app, now + ': khác nhau'); A.deepEqual(p.errs, []);
    } } finally { if (mui === undefined) delete process.env.TZ; else process.env.TZ = mui; }
  },
  'ngày chốt tạm: lồng nhau hay lỗi giữa chừng đều trả về như cũ; bộ nhớ tạm thẻ tự xóa': async k => {
    const p = await k.open(); A.deepEqual(await p.run(() => { const o = []; withHz('2027-01-01', () => { o.push(HZ); try { withHz('2027-02-02', () => { o.push(HZ); withHz('2027-03-03', () => { o.push(HZ); throw new Error('thử'); }); }); } catch (e) { o.push(HZ); } }); o.push(HZ); return o; }), ['2027-01-01', '2027-02-02', '2027-03-03', '2027-01-01', '']);
    A.deepEqual(await p.run(async () => { const a = cardLots(), b = a === cardLots(); await Promise.resolve(); await Promise.resolve(); return [b, CLOTS]; }), [true, null]);
  },
  'lên bản mới: mạng đứt lúc nào thì app cũng mở được trọn một bản, không nửa cũ nửa mới': async k => {
    k.st.thay = (f, t) => doiBan(t, '1.0.0'); const p = await k.open({ sw: true, now: null }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400); await p.goto(k.url); A.equal(await ban(p), '1.0.0');
    const matMang = async cho => { await p.context().setOffline(true); await p.goto(k.url); await p.waitForFunction(() => window.__e && window.__e('S.accounts.length>0')); A.equal(await ban(p), cho); await p.context().setOffline(false); };
    /* trang mới tới dở rồi đứng */
    k.st.thay = null; k.st.mode = 'nghen'; await p.goto(k.url, { timeout: 9000 , waitUntil: 'domcontentloaded' }); A.equal(await ban(p), '1.0.0'); k.ngatMang(); await matMang('1.0.0');
    /* trang mới bị cắt mất đoạn cuối */
    k.st.mode = 'ok'; k.st.thay = (f, t) => f === 'index.html' ? t.slice(0, t.length >> 1) : t; k.st.hong = /icon-512/; await p.goto(k.url); A.equal(await ban(p), '1.0.0'); await matMang('1.0.0');
    /* trang đã đủ nhưng một hình chưa tải được: vẫn mở trọn bản mới, bộ lưu cũ chưa bị xóa */
    k.st.thay = null; await p.goto(k.url); const moi = await ban(p); A.notEqual(moi, '1.0.0'); await p.waitForTimeout(400); A.deepEqual((await p.evaluate(() => caches.keys())).filter(x => /^sotien/.test(x)), ['sotien-1.0.0'], 'phần tải dở phải được dọn'); await matMang(moi);
    /* lúc này app mới chạy cùng bộ giữ trang cũ: mất mạng vẫn ghi, đóng mở lại vẫn còn */
    A.ok(await p.evaluate(async v => (await (await (await caches.open('sotien-1.0.0')).match('./index.html')).text()).includes("var APP_VERSION='" + v + "'"), moi), 'bộ giữ trang cũ phải đang phục vụ trang mới');
    await p.context().setOffline(true); await p.run(() => DBX.bulkPut('transactions', [{ id: 'mat-mang', type: 'expense', amount: 45000, date: '2026-12-28', accountId: S.accounts[0].id, categoryId: S.categories.find(c => c.kind === 'expense' && c.parentId).id, note: 'ghi lúc mất mạng', createdAt: '2026-12-28T03:00:00.000Z', deletedAt: null }]));
    await matMang(moi); A.equal(await p.run(() => S.transactions.find(t => t.id === 'mat-mang').amount), 45000); A.deepEqual(p.errs, []);
    /* đủ mọi file: chuyển hẳn, dọn bộ lưu cũ */
    k.st.hong = null; await p.goto(k.url); await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); let c; for (let i = 0; i < 25; i++) { await p.waitForTimeout(200); c = (await p.evaluate(() => caches.keys())).filter(x => /^sotien/.test(x)); if (c.length === 1) break; } A.deepEqual(c, ['sotien-' + moi]); await matMang(moi); A.deepEqual(p.errs, []);
  },
  'máy chủ phát sw.js mới mà trang còn cũ: giữ nguyên bản cũ, chờ đủ cặp mới chuyển; lùi về bản trước vẫn được': async k => {
    const ca = (h, s) => (f, t) => doiBan(t, f === 'index.html' ? h : s), kho = async p => (await p.evaluate(() => caches.keys())).filter(x => /^sotien/.test(x)).sort(), toi = async (p, c) => { let r; for (let i = 0; i < 25; i++) { r = await kho(p); if (String(r) === c) break; await p.waitForTimeout(200); } A.equal(String(r), c); };
    const doiSw = p => p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).catch(() => {}));
    k.st.thay = ca('2.9.0', '2.9.0'); const p = await k.open({ sw: true, now: null }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400); await p.goto(k.url); await toi(p, 'sotien-2.9.0');
    k.st.thay = ca('2.9.0', '2.10.0'); await p.goto(k.url); await doiSw(p); await p.waitForTimeout(800); A.equal(await ban(p), '2.9.0'); A.ok((await kho(p)).includes('sotien-2.9.0'));
    await p.context().setOffline(true); await p.goto(k.url); A.equal(await ban(p), '2.9.0'); await p.context().setOffline(false);
    k.st.thay = ca('2.10.0', '2.10.0'); await p.goto(k.url); await doiSw(p); await toi(p, 'sotien-2.10.0'); A.equal(await ban(p), '2.10.0');
    /* đang ở bản mới mà máy chủ trả trang cũ: mở bản đã lưu */
    k.st.thay = ca('2.9.0', '2.10.0'); await p.goto(k.url); A.equal(await ban(p), '2.10.0');
    /* lùi hẳn về bản trước: file này cũng lùi theo */
    k.st.thay = ca('2.9.0', '2.9.0'); await doiSw(p); await toi(p, 'sotien-2.9.0'); await p.goto(k.url); A.equal(await ban(p), '2.9.0'); A.deepEqual(p.errs, []);
  },
  'máy đầy, không lưu được trang: vẫn mở được bản mới khi có mạng, mất mạng mở bản đã lưu': async k => {
    k.st.thay = (f, t) => doiBan(t, '1.0.0'); const p = await k.open({ sw: true, now: null }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400); await p.goto(k.url);
    await p.context().serviceWorkers()[0].evaluate(() => { Cache.prototype.put = () => Promise.reject(new Error('đầy')); });
    k.st.thay = (f, t) => f === 'index.html' ? t : doiBan(t, '1.0.0'); await p.goto(k.url); A.notEqual(await ban(p), '1.0.0');
    await p.context().setOffline(true); await p.goto(k.url); A.equal(await ban(p), '1.0.0'); A.deepEqual(p.errs, []);
  },
  'máy đầy đúng lúc cài bản mới: không chuyển, dọn phần tải dở, bản cũ còn nguyên; có chỗ trống thì chuyển': async k => {
    const kho = async p => (await p.evaluate(() => caches.keys())).filter(x => /^sotien/.test(x)), day = "Cache.prototype.put=function(){return Promise.reject(new Error('đầy'))};";
    k.st.thay = (f, t) => doiBan(t, '1.0.0'); const p = await k.open({ sw: true, now: null }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400); await p.goto(k.url);
    const capNhat = () => p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).then(r => new Promise(x => { const w = r.installing; if (!w) return x('không có'); w.onstatechange = () => { if (w.state === 'redundant' || w.state === 'activated') x(w.state); }; })).catch(e => 'lỗi ' + e.message));
    k.st.thay = (f, t) => f === 'sw.js' ? day + doiBan(t, '2.0.0') : doiBan(t, '2.0.0');
    A.equal(await capNhat(), 'redundant', 'bản mới phải thử cài rồi thất bại'); await p.waitForTimeout(300); A.deepEqual(await kho(p), ['sotien-1.0.0']);
    await p.context().setOffline(true); await p.goto(k.url); A.equal(await ban(p), '1.0.0'); await p.context().setOffline(false);
    k.st.thay = (f, t) => doiBan(t, '2.0.0'); await p.goto(k.url); await capNhat(); let c; for (let i = 0; i < 25; i++) { c = await kho(p); if (String(c) === 'sotien-2.0.0') break; await p.waitForTimeout(200); } A.deepEqual(c, ['sotien-2.0.0']); A.deepEqual(p.errs, []);
  }
};
