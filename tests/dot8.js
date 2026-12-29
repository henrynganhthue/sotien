/* Đợt 7 phần hai (2.48): chỉnh từng hạng mục trong Thiết yếu, Linh hoạt khi nghỉ hưu. Số giả */
const A = require('assert'), M = 1e6, d7 = require('./dot7.js').dung, { nen7, chinh, nha, chu } = d7;
/* Ngân sách giả: Thiết yếu 16 tr (Ăn 8, Điện 2), Linh hoạt 8 tr (Cà phê 2, Nhậu 4); hạng mục có sẵn của app thì ẩn hết cho gọn */
const nen8 = async (p, x) => { await nen7(p); await p.run(x => {
  const M = 1e6; S.transactions = S.transactions.filter(t => t.type !== 'expense'); S.categories.forEach(c => { if (c.kind === 'expense') c.archived = true; });
  [['an', 'Ăn uống', 'TY'], ['dien', 'Điện nước', 'TY'], ['cf', 'Cà phê', 'LH'], ['nhau', 'Nhậu', 'LH']].forEach(z => S.categories.push({ id: z[0], name: z[1], kind: 'expense', need: z[2], freq: 'TX', v2: true, archived: false, icon: '', group: '', parentId: null }));
  S.settings.budget = Object.assign({}, S.settings.budget, { items: Object.assign({ an: 8 * M, dien: 2 * M, cf: 2 * M, nhau: 4 * M }, (x || {}).items || {}) }); if ((x || {}).changes) S.settings.forecast.changes = x.changes; render();
}, x); };
const nhom = (p, g) => p.run(g => { const C = penSet(), N = penPlan(0, C), P = penGrp(C, g, penCap(ymAdd(N.last, 1))); return { t: Math.round(P.t), n: P.n, l: Object.fromEntries(P.l.map(x => [x.k, Math.round(x.v)])) }; }, g);
const gan = (a, b, s) => A.ok(Math.abs(a - b) < 2, (s || '') + ' ' + a + ' khác ' + b);
const dbao = p => p.run(() => forecast().rows.map(r => [r.date.slice(0, 7), Math.round(r.need / r.gr / 1e3), Math.round(r.flex / r.gr / 1e3)]));

module.exports = {
  'nghỉ hưu, hạng mục: chưa chỉnh thì vẫn trọn Thiết yếu và nửa Linh hoạt': async k => {
    const p = await k.open(); await nen8(p); const h = await nha(p); gan(h.n, 18 * M); gan(h.f, 4 * M);
    A.deepEqual(await nhom(p, 'need'), { t: 16 * M, n: 0, l: { 'c:an': 8 * M, 'c:dien': 2 * M, 'l:need': 6 * M } });
    A.deepEqual(await nhom(p, 'flex'), { t: 4 * M, n: 0, l: { 'c:cf': 1 * M, 'c:nhau': 2 * M, 'l:flex': 1 * M } }); A.deepEqual(p.errs, []);
  },
  'nghỉ hưu, hạng mục: Bỏ, Số khác, phần chưa chia ra đúng tổng ở Lương hưu và Dự báo': async k => {
    const p = await k.open(); await nen8(p); const a = await dbao(p), h0 = await nha(p);
    await chinh(p, { 'c:an': { m: 'num', a: 6 * M }, 'l:need': { m: 'num', a: 1 * M }, 'c:nhau': { m: 'off' }, 'c:cf': { m: 'num', a: 3 * M } });
    const h = await nha(p), b = await dbao(p); gan(h.n, (6 + 2 + 1 + 2) * M); gan(h.f, (3 + 0 + 1) * M); A.ok(h.need < h0.need);
    A.deepEqual(b.filter(r => r[0] <= '2048-06'), a.filter(r => r[0] <= '2048-06')); const s = b.filter(r => r[0] > '2048-06'); A.ok(s.length > 200); s.forEach(r => A.deepEqual(r.slice(1), [11000, 4000]));
  },
  'nghỉ hưu, hạng mục: cộng lại quá mức nhóm thì bớt đều, không chia cho 0': async k => {
    const p = await k.open(); await nen8(p, { items: { an: 24 * M, dien: 8 * M } }); let n = await nhom(p, 'need'); A.deepEqual(n.l, { 'c:an': 12 * M, 'c:dien': 4 * M, 'l:need': 0 }); A.equal(n.t, 16 * M);
    await chinh(p, { 'c:dien': { m: 'off' } }); A.equal((await nhom(p, 'need')).t, 12 * M);
    await p.run(() => { S.settings.budget.need = 0; render(); }); n = await nhom(p, 'need'); A.equal(n.t, 0); const h = await nha(p); gan(h.n, 2 * M);
  },
  'nghỉ hưu, hạng mục: chưa đặt mức thì lấy số thường chi, mức chỉnh không đổi theo': async k => {
    const p = await k.open(); await nen8(p, { items: { cf: 0 } }); await p.run(() => { for (let m = 1; m <= 12; m++) S.transactions.push({ id: 'cf' + m, type: 'expense', amount: 1.6e6, date: '2026-' + pad(m) + '-05', accountId: S.accounts[0].id, categoryId: 'cf' }); render(); });
    const n = await nhom(p, 'flex'); A.equal(n.l['c:cf'], 0.8 * M); A.equal(n.t, 4 * M); await chinh(p, { 'c:cf': { m: 'num', a: 5e5 } }); gan((await nhom(p, 'flex')).t, 3.7 * M);
    await p.run(() => { S.transactions = S.transactions.filter(t => t.categoryId !== 'cf'); render(); }); gan((await nhom(p, 'flex')).t, (0.5 + 2 + 2) * M);
  },
  'nghỉ hưu, hạng mục: một tổng cho cả nhóm thì mức từng hạng mục tạm nghỉ, bỏ tổng thì dùng lại': async k => {
    const p = await k.open(); await nen8(p); await chinh(p, { 'c:an': { m: 'off' }, need: { m: 'num', a: 10 * M } }); gan((await nha(p)).n, 12 * M);
    await p.run(() => { UI.tab = 'more'; UI.sub = 'pengrp'; UI.penG = 'need'; render(); }); A.match(await chu(p), /Đang dùng một tổng cho cả nhóm/); await p.click('[data-act="pen-grp-it"]'); await p.waitForFunction(() => /Ăn uống/.test(document.querySelector('#app').innerText));
    gan((await nha(p)).n, 10 * M); A.match(await chu(p), /Ăn uống/); A.deepEqual(p.errs, []);
  },
  'nghỉ hưu, hạng mục: ẩn, xóa hoặc chuyển sang chi từ quỹ thì mức đã chỉnh không tính': async k => {
    const p = await k.open(); await nen8(p); await chinh(p, { 'c:an': { m: 'num', a: 1 * M } }); gan((await nha(p)).n, 11 * M);
    await p.run(() => { catById('an').archived = true; render(); }); gan((await nha(p)).n, 18 * M); await p.run(() => { const c = catById('an'); c.archived = false; c.fundId = 'xe'; render(); }); gan((await nha(p)).n, 18 * M);
    await p.run(() => { S.categories = S.categories.filter(c => c.id !== 'an'); render(); }); gan((await nha(p)).n, 18 * M); A.deepEqual(p.errs, []);
  },
  'nghỉ hưu, hạng mục: khoản sẽ hết trước lúc nghỉ không bị trừ hai lần khi bỏ': async k => {
    const p = await k.open(); await nen8(p, { changes: [{ id: 'x', name: 'Hết', before: 6 * M, after: 0, ym: '2040-01', cat: 'an' }] }); let n = await nhom(p, 'need'); A.equal(n.t, 10 * M); A.equal(n.l['c:an'], 2 * M);
    await chinh(p, { 'c:an': { m: 'off' } }); A.equal((await nhom(p, 'need')).t, 8 * M); const s = (await dbao(p)).filter(r => r[0] > '2048-06'); s.forEach(r => A.equal(r[1], 10000));
    /* khoản hết sau khi đã nghỉ: chỉ bớt từ đúng tháng đó; số tự nhập dùng nguyên, có chữ báo */
    await p.run(() => { S.settings.forecast.changes[0].ym = '2055-01'; render(); }); await chinh(p, { 'c:dien': { m: 'off' } }); const z = await dbao(p); z.filter(r => r[0] > '2048-06').forEach(r => A.equal(r[1], r[0] < '2055-01' ? 16000 : 10000));
    await chinh(p, { 'c:an': { m: 'num', a: 5 * M } }); (await dbao(p)).filter(r => r[0] > '2055-01').forEach(r => A.equal(r[1], 5000 + 2000 + 6000 + 2000)); await p.run(() => { UI.tab = 'more'; UI.sub = 'pengrp'; UI.penG = 'need'; render(); }); A.match(await chu(p), /được dùng nguyên/);
  },
  'nghỉ hưu, hạng mục: nhắc khoản sẽ thay đổi tự nhập đã bớt sẵn; hạng mục đang có khoản sẽ thay đổi thì chưa cho xóa': async k => {
    const p = await k.open(); await nen8(p, { changes: [{ id: 'x', name: 'Học phí', before: 6 * M, after: 0, ym: '2040-01', cat: '' }, { id: 'y', name: 'Bớt nhậu', before: 4 * M, after: 1 * M, ym: '2040-01', cat: 'nhau' }] });
    const xem = g => p.run(g => { UI.tab = 'more'; UI.sub = 'pengrp'; UI.penG = g; render(); return document.querySelector('#app').innerText; }, g);
    A.match(await xem('need'), /đã bớt sẵn các khoản khai ở Dự báo: Học phí 6 tr/); A.doesNotMatch(await xem('flex'), /đã bớt sẵn/);
    /* chỉ Bỏ thì không nói về số tự nhập; hạng mục đã xóa từ trước thì nhắc ở Thiết yếu, đúng nhóm app trừ */
    await chinh(p, { 'c:dien': { m: 'off' }, flex: { m: 'off' } }); A.doesNotMatch(await xem('need'), /dùng nguyên/); A.doesNotMatch(await xem('flex'), /dùng nguyên/); await p.run(() => { UI.sub = 'penspend'; render(); }); A.match(await chu(p), /Bỏ cả nhóm, mức gốc/);
    await chinh(p, {}); await p.run(() => { S.settings.forecast.changes.push({ id: 'z', name: 'Cũ', before: 2e6, after: 0, ym: '2040-01', cat: 'mat' }); }); A.match(await xem('need'), /Học phí 6 tr, Cũ 2 tr/); A.doesNotMatch(await xem('flex'), /Cũ 2 tr/);
    await p.run(() => { catForm(catById('nhau')); }); await p.click('#layers .btn.danger'); await p.waitForTimeout(200); A.ok(await p.run(() => !!catById('nhau'))); A.match(await p.evaluate(() => document.body.innerText), /Khoản chi sẽ thay đổi ở Dự báo/); A.deepEqual(p.errs, []);
  },
  'nghỉ hưu, hạng mục: chỉnh trên màn hình, chữ và số đúng, trả về được': async k => {
    const p = await k.open(); await nen8(p); await p.run(() => { UI.tab = 'more'; UI.sub = 'penspend'; UI.penSpFrom = 'pension'; render(); }); await p.click('[data-act="pen-grp"][data-k="flex"]');
    let t = await chu(p); A.match(t, /Linh hoạt khi nghỉ hưu/); A.match(t, /Một nửa của 4 tr, mức ở Ngân sách/); A.match(t, /Phần chưa chia/);
    await p.click('[data-act="pen-adj"][data-k="c:nhau"]'); await p.click('.penadj [data-v="off"]'); await p.click('#layers .btn.primary'); await p.waitForFunction(() => /→/.test(document.querySelector('#app').innerText));
    t = await chu(p); A.match(t, /4 tr → 2 tr/); gan((await nha(p)).f, 2 * M); await p.click('[data-act="back"]'); A.match(await chu(p), /Đã chỉnh 1 hạng mục, mức gốc 4 tr/);
    const luu = await p.run(() => S.settings.forecast.pen.adj); A.deepEqual(Object.keys(luu), ['c:nhau']); A.deepEqual(p.errs, []);
  },
};
