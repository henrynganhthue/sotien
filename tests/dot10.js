/* Bản 2.49: thu được nợ giữa kỳ thì nhắc nạp thêm quỹ hoặc giữ lại. Số giả */
const A = require('assert'), M = 1e6;
/* Quỹ khẩn cấp nạp 3 tr mỗi kỳ, quỹ để dành 2 tr. Thẻ nợ 30 tr hạn sau; tiền đang có tr triệu */
const nen10 = (p, tr, no) => p.run(([tr, no]) => {
  S.funds = [{ id: 'em', name: 'Quỹ khẩn cấp', kind: 'emergency', target: 100e6, sortOrder: 0, archived: false, accountId: null }, { id: 's', name: 'Quỹ để dành', kind: 'sinking', target: 0, perCycle: 2e6, sortOrder: 1, archived: false, accountId: null }]; S.fundMoves = [];
  S.settings.budget.emergency = 3e6; delete S.settings.collectSeen; S.transactions.forEach(t => { if (t.type === 'income') t.splitDone = true; });
  S.accounts.find(a => a.id === 'the').openingBalance = -(no == null ? 30 : no) * 1e6; const a = S.accounts.find(x => x.id === 'nh'); a.openingBalance += tr * 1e6 - balances().nh; UI.tab = 'home'; UI.sub = null; UI.noteAll = true; render(); }, [tr, no]);
const thu = (p, id, tr, x) => p.run(([id, tr, x]) => { S.transactions.push(Object.assign({ id, type: 'collect', amount: tr * 1e6, date: todayStr(), accountId: 'nh', categoryId: null, person: 'Bạn', note: '', createdAt: nowIso(), deletedAt: null }, x)); sortTx(); render(); }, [id, tr, x || {}]);
const top = p => p.run(() => { const c = collectTop(); return c && { k: c.k, amt: c.amt, sum: c.sum, lack: c.lack, out: c.p.out }; });
const bam = (p, a) => p.run(a => document.querySelector('[data-act="' + a + '"]').click(), a);
const chuTrang = p => p.run(() => document.querySelector('#app,main,body').innerText);
const cho = p => p.waitForTimeout(250);

module.exports = {
  'thu nợ: chưa thu, thu chưa đủ, thu đủ': async k => {
    const p = await k.open(); await nen10(p, 50); A.equal(await top(p), null);
    await thu(p, 'a', 10); let c = await top(p); A.equal(c.k, 'keep'); A.equal(c.lack, await p.run(() => forecast({ n: 1 }).pre.card)); A.ok(c.lack > 5 * M); A.match(await chuTrang(p), /Đã thu nợ 10\.000\.000, nên giữ lại/);
    await thu(p, 'b', 40); c = await top(p); A.equal(c.k, 'can'); A.equal(c.amt, 50 * M); A.deepEqual(c.out, { em: 3 * M, s: 2 * M }); A.match(await chuTrang(p), /Đã thu nợ 50\.000\.000, có thể nạp thêm 5\.000\.000 vào quỹ/); A.deepEqual(p.errs, []);
  },
  'thu nợ: nạp rồi thì thôi nhắc, chỉ điền phần chưa nạp, không quá số vừa thu': async k => {
    const p = await k.open(); await nen10(p, 120); A.equal(await top(p), null); await thu(p, 'a', 4); let c = await top(p); A.equal(c.sum, 4 * M); A.equal(c.out.em, 3 * M);
    await p.run(() => { S.fundMoves.push({ id: 'm', fundId: 'em', amount: 2.5e6, date: todayStr(), source: 'manual', note: '', createdAt: nowIso(), deletedAt: null }); }); c = await top(p); A.deepEqual(c.out, { em: 0.5 * M, s: 2 * M });
    await p.run(() => render()); await bam(p, 'collect-open'); await cho(p); await p.locator('.modal button', { hasText: 'Nạp quỹ' }).click(); await cho(p);
    A.deepEqual(await p.run(() => [fundBalance(fundById('em')), fundBalance(fundById('s'))]), [3 * M, 2 * M]); A.equal(await top(p), null); await thu(p, 'b', 20); A.equal(await top(p), null); A.deepEqual(p.errs, []);
  },
  'thu nợ: Đã xem thì ẩn, khoản mới hoặc nay nạp được thì nhắc lại, sửa tăng chỉ tính phần tăng': async k => {
    const p = await k.open(); await nen10(p, 50); await thu(p, 'a', 10); await bam(p, 'collect-seen'); await cho(p); A.equal(await top(p), null);
    await thu(p, 'b', 1); A.equal((await top(p)).k, 'keep'); await bam(p, 'collect-seen'); await cho(p); A.equal(await top(p), null);
    await p.run(() => { S.accounts.find(a => a.id === 'the').openingBalance = 0; render(); }); A.equal((await top(p)).k, 'can'); await bam(p, 'collect-seen'); await cho(p); A.equal(await top(p), null);
    await p.run(() => collectMark()); await p.run(() => { S.transactions.find(t => t.id === 'b').amount += 3e6; render(); }); const c = await top(p); A.equal(c.amt, 3 * M); await bam(p, 'collect-seen'); await cho(p); A.equal(await top(p), null);
    /* xóa khoản thu thì không còn nhắc */
    await thu(p, 'c', 5); A.ok(await top(p)); await p.run(() => { S.transactions.find(t => t.id === 'c').deletedAt = nowIso(); render(); }); A.equal(await top(p), null); A.deepEqual(p.errs, []);
  },
  'thu nợ: lương chưa chia thì chờ, chia lương xong coi như đã tính': async k => {
    const p = await k.open(); await nen10(p, 120); await p.run(() => { const t = S.transactions.filter(t => t.type === 'income').sort((a, b) => a.date < b.date ? 1 : -1)[0]; t.splitDone = false; }); await thu(p, 'a', 20); A.equal(await top(p), null);
    await bam(p, 'split-open'); await cho(p); await p.locator('.modal button', { hasText: 'Nạp quỹ' }).click(); await cho(p); A.equal(await p.run(() => (S.settings.collectSeen.m.a || {}).d), 20 * M);
    /* dù xóa khoản nạp cũng không nhắc lại khoản thu đã tính */
    await p.run(() => { S.fundMoves = []; render(); }); A.equal(await top(p), null); A.deepEqual(p.errs, []);
  },
  'thu nợ: thẻ quá hạn thì trả trước; kỳ trước, ngày sau, vào thẻ thì không tính; chuyển từ Phải thu thì tính': async k => {
    const p = await k.open({ now: '2027-01-12T05:00:00Z' }); await nen10(p, 120); await p.run(() => { S.accounts.find(a => a.id === 'the').openingBalance = -30e6; render(); }); await thu(p, 'a', 20); A.ok(await p.run(() => hotCard()) > 0); A.equal((await top(p)).k, 'hot'); A.match(await chuTrang(p), /trả thẻ quá hạn trước/);
    const q = await k.open(); await nen10(q, 120); await thu(q, 'x', 9, { date: '2026-12-20' }); await thu(q, 'y', 9, { date: '2027-01-05' }); await thu(q, 'z', 9, { accountId: 'the' }); A.equal(await top(q), null);
    await q.run(() => S.accounts.push({ id: 'pt', type: 'receivable', name: 'Phải thu', icon: '🧾', openingBalance: 9e6, archived: false, sortOrder: 9, createdAt: '2026-06-01T00:00:00.000Z' })); await thu(q, 'w', 9, { type: 'transfer', accountId: 'pt', toAccountId: 'nh', person: null }); A.equal((await top(q)).amt, 9 * M); A.deepEqual(p.errs.concat(q.errs), []);
  },
  'thu nợ: khoản thu ghi thêm lúc đang mở màn vẫn được nhắc; ghi hỏng thì không nạp, không khép; nạp quá số thu thì chặn': async k => {
    const p = await k.open(); await nen10(p, 120); await thu(p, 'a', 4); await bam(p, 'collect-open'); await cho(p); await thu(p, 'b', 6);
    const luu = () => p.locator('.modal button', { hasText: 'Nạp quỹ' }).click(), quy = () => p.run(() => fundBalance(fundById('em')) + fundBalance(fundById('s')));
    await p.locator('.modal input.money').first().fill('9000000'); await luu(); await cho(p); A.equal(await quy(), 0);
    /* khoản thu bị sửa giảm lúc đang mở màn thì không ghi theo số cũ */
    await p.locator('.modal input.money').first().fill('2000000'); await p.run(() => { S.transactions.find(t => t.id === 'a').amount = 1e6; }); await luu(); await cho(p); A.equal(await quy(), 0); await p.run(() => { Object.assign(S.transactions.find(t => t.id === 'a'), { amount: 4e6, date: '2026-12-27' }); }); await luu(); await cho(p); A.equal(await quy(), 0); await p.run(() => { S.transactions.find(t => t.id === 'a').date = todayStr(); });
    await p.locator('.modal input.money').first().fill('2000000'); await p.run(() => { DBX._cu = DBX.multiPut; DBX.multiPut = () => Promise.reject(new Error('đầy bộ nhớ')); }); await luu(); await cho(p); A.equal(await quy(), 0); A.equal(await p.run(() => !!S.settings.collectSeen), false);
    await p.run(() => { DBX.multiPut = DBX._cu; }); await luu(); await cho(p); A.equal(await quy(), 3 * M); const c = await top(p); A.equal(c.amt, 6 * M); A.deepEqual(c.out, { em: 1 * M, s: 1 * M });
    await p.reload(); await p.waitForFunction(() => window.__e && window.__e('S.accounts.length>0')); A.equal(await p.run(() => S.settings.collectSeen.m.a.d), 4 * M); A.deepEqual(p.errs, []);
  },
  'thu nợ: nhiều tài khoản nhận tiền, quỹ gắn tài khoản khác thì cho chọn chuyển từ đâu': async k => {
    const p = await k.open(); await nen10(p, 120); await p.run(() => { const a = S.accounts.find(x => x.id === 'nh'); ['nb', 'nc'].forEach(id => S.accounts.push(Object.assign({}, a, { id, name: 'Ngân hàng ' + id, openingBalance: 0 }))); S.funds[1].accountId = 'nc'; });
    await thu(p, 'a', 3, { accountId: 'nb' }); await thu(p, 'b', 3, { accountId: 'nb' }); await thu(p, 'c', 5); await bam(p, 'collect-open'); await cho(p); const s = p.locator('.modal select'); A.equal(await s.inputValue(), 'nb'); /* tài khoản đã chọn không đủ tiền thì không ghi */
    await p.run(() => { S.accounts.find(x => x.id === 'nb').openingBalance = -5e6; }); await p.locator('.modal button', { hasText: 'Nạp quỹ' }).click(); await cho(p); A.equal(await p.run(() => S.fundMoves.length), 0); await p.run(() => { S.accounts.find(x => x.id === 'nb').openingBalance = 0; }); await s.selectOption('nh');
    await p.locator('.modal button', { hasText: 'Nạp quỹ' }).click(); await cho(p); A.deepEqual(await p.run(() => S.transactions.filter(t => t.type === 'transfer' && !t.deletedAt).map(t => [t.accountId, t.toAccountId, t.amount])), [['nh', 'nc', 2 * M]]); A.equal(await top(p), null); A.deepEqual(p.errs, []);
  }
};
