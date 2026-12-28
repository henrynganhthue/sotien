/* Đợt 1: dữ liệu và số dư */
const A = require('assert'), M = 1e6;
const file = (p, d) => p.run(s => importJSON(new File([s], 'a.json')), typeof d === 'string' ? d : JSON.stringify(d));
const dongY = async p => { await p.waitForTimeout(150); await p.evaluate(() => { const b = [...document.querySelectorAll('#layers button')].filter(x => /^Khôi phục$/.test(x.textContent.trim())).pop(); if (b) b.click(); }); await p.waitForTimeout(500); };
const trongMay = p => p.run(() => Promise.all(['accounts', 'transactions', 'funds'].map(s => DBX.getAll(s))).then(r => r.map(x => x.map(y => y.id).sort().join())));
const banSao = p => p.run(() => new Promise(r => { const d0 = deliver; deliver = b => { deliver = d0; b.text().then(t => r(JSON.parse(t))); return Promise.resolve(true); }; exportJSON(); }));
const gd = (id, type, tr, date, x) => Object.assign({ id, type, amount: tr * M, date, accountId: 'nh', categoryId: null, createdAt: '2026-12-01T00:00:00.000Z', deletedAt: null }, x);
const them = (p, l) => p.run(l => { l.forEach(t => S.transactions.push(t)); sortTx(); return DBX.bulkPut('transactions', l); }, l);
const tieu = (p, need) => p.run(n => S.categories.find(c => c.kind === 'expense' && c.parentId && catAttr(c).need === n).id, need);

module.exports = {
  'khôi phục: file hỏng một dòng thì dữ liệu cũ còn nguyên': async k => {
    const p = await k.open(), truoc = await trongMay(p), d = await banSao(p);
    d.transactions = d.transactions.slice(0, 3); d.transactions[2] = { type: 'expense', amount: 1 };
    await file(p, d); await dongY(p); A.deepEqual(await trongMay(p), truoc);
  },
  'khôi phục: hỏng giữa chừng lúc ghi thì dữ liệu cũ còn nguyên': async k => {
    const p = await k.open(), truoc = await trongMay(p), d = await banSao(p); d.accounts = d.accounts.slice(0, 2);
    await p.evaluate(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (o) { if (this.name === 'funds' && this.transaction.db.name === 'sotien') throw new Error('hết chỗ'); return put.apply(this, arguments); }; });
    await file(p, d); await dongY(p); A.deepEqual(await trongMay(p), truoc);
  },
  'khôi phục: file đúng thì thay hết, giữ mã khóa và kết nối của máy': async k => {
    const p = await k.open(), d = await banSao(p); d.transactions = d.transactions.slice(0, 2); delete d.settings.forecast;
    await p.run(() => Promise.all([setSetting('pinHash', 'abc'), setSetting('token', 'bimat'), setSetting('scriptUrl', 'https://vi.du/exec')]));
    await file(p, d); await dongY(p);
    A.equal((await trongMay(p))[1].split(',').length, 2);
    A.deepEqual(await p.run(() => [S.settings.pinHash, S.settings.token, S.settings.scriptUrl, S.settings.forecast == null, S.settings.budget.salary]), ['abc', 'bimat', 'https://vi.du/exec', true, 45 * M]);
    A.deepEqual(p.errs, []);
  },
  'khôi phục: đọc được file bản cũ chưa có quỹ': async k => {
    const p = await k.open(), d = await banSao(p);
    await file(p, { app: 'sotien', version: 1, accounts: d.accounts, categories: d.categories, transactions: d.transactions, settings: {} }); await dongY(p);
    const r = await trongMay(p); A.equal(r[1].split(',').length, 7); A.ok(!r[2].split(',').includes('q')); A.deepEqual(p.errs, []);
  },
  'khôi phục: file của bản app mới hơn thì từ chối': async k => {
    const p = await k.open(), truoc = await trongMay(p), d = await banSao(p); d.schemaVersion = 99; d.transactions = [];
    await file(p, d); await dongY(p); A.deepEqual(await trongMay(p), truoc);
  },
  'khôi phục: có bản dự phòng để hoàn tác': async k => {
    const p = await k.open(), truoc = await trongMay(p), d = await banSao(p); d.transactions = d.transactions.slice(0, 2);
    await file(p, d); await dongY(p); A.notDeepEqual(await trongMay(p), truoc);
    await p.run(() => { undoImport(); }); await dongY(p); A.deepEqual(await trongMay(p), truoc);
  },
  'khôi phục: nhầm hai lần liền vẫn quay lại được bản gốc, lần hỏng không đẩy mất bản dự phòng': async k => {
    const p = await k.open(), truoc = await trongMay(p), d = await banSao(p), t = d.transactions;
    for (const n of [3, 2, 1]) { d.transactions = t.slice(0, n); await file(p, d); await dongY(p); }
    await p.run(() => { DBX.replaceAllGoc = DBX.replaceAll; DBX.replaceAll = () => Promise.reject(new Error('thử hỏng')); });
    for (let i = 0; i < 3; i++) { await file(p, d); await dongY(p); }
    await p.run(() => { DBX.replaceAll = DBX.replaceAllGoc; undoImport(); }); await p.waitForSelector('[name="i"]');
    A.equal(await p.evaluate(() => document.querySelectorAll('[name="i"] option').length), 3); /* đủ 3 bản cũ, ba lần hỏng không mất bản nào */
    await p.selectOption('[name="i"]', '2'); await dongY(p); A.deepEqual(await trongMay(p), truoc);
  },
  'khôi phục: số tiền âm thì từ chối, hoàn tác bỏ cả URL đồng bộ do file mang vào': async k => {
    const p = await k.open(), truoc = await trongMay(p), d = await banSao(p); d.settings.scriptUrl = 'https://vi.du/file'; d.settings.autoSync = true;
    const am = JSON.parse(JSON.stringify(d)); am.transactions[0].amount = -5; await file(p, am); await dongY(p); A.deepEqual(await trongMay(p), truoc);
    await file(p, d); await dongY(p); A.equal(await p.run(() => S.settings.scriptUrl), 'https://vi.du/file');
    await p.run(() => { undoImport(); }); await dongY(p); A.ok(!(await p.run(() => S.settings.scriptUrl || S.settings.autoSync))); A.deepEqual(await trongMay(p), truoc);
  },
  'khôi phục: đang thay dữ liệu thì che màn hình, không ghi thêm được': async k => {
    const p = await k.open(), d = await banSao(p); await p.run(() => { const g = BKDB.add; BKDB.add = v => new Promise(r => setTimeout(r, 1500)).then(() => g(v)); });
    await file(p, d); await p.evaluate(() => [...document.querySelectorAll('#layers .modal button')].pop().click()); await p.waitForTimeout(300);
    A.ok(await p.evaluate(() => !!document.elementFromPoint(195, 800).closest('#layers'))); await p.waitForTimeout(2000); A.equal(await p.evaluate(() => document.querySelectorAll('#layers .modal').length), 0);
  },
  'khôi phục: tab khác ghi thêm giữa chừng thì dừng lại, khoản đó không mất': async k => {
    const p = await k.open(), truoc = await trongMay(p), d = await banSao(p); d.transactions = d.transactions.slice(0, 1);
    await p.run(() => { const g = BKDB.add; BKDB.add = v => g(v).then(k => DBX.put('transactions', { id: 'tabB', type: 'expense', amount: 5e6, date: '2026-12-28', accountId: 'nh' }).then(() => k)); });
    await file(p, d); await dongY(p); const sau = await trongMay(p); A.ok(sau[1].split(',').includes('tabB')); A.equal(sau[1].split(',').length, truoc[1].split(',').length + 1); A.equal(await p.run(() => BKDB.all().then(l => l.length)), 0);
  },
  'khôi phục: tab khác vừa đổi cài đặt thì cũng dừng lại': async k => {
    const p = await k.open(), truoc = await trongMay(p), d = await banSao(p); d.transactions = d.transactions.slice(0, 1);
    await p.run(() => { const g = BKDB.add; BKDB.add = v => g(v).then(k => DBX.put('settings', { key: 'budget', value: { salary: 1 } }).then(() => k)); });
    await file(p, d); await dongY(p); A.deepEqual(await trongMay(p), truoc); A.equal(await p.run(() => DBX.getAll('settings').then(l => l.find(x => x.key === 'budget').value.salary)), 1);
  },
  'khôi phục: tab khác vừa nhập URL đồng bộ thì giữ URL đó': async k => {
    const p = await k.open(), d = await banSao(p); d.settings.scriptUrl = 'https://vi.du/file';
    await p.run(() => { S.settings.scriptUrl = ''; return DBX.put('settings', { key: 'scriptUrl', value: 'https://vi.du/tabB' }); });
    await file(p, d); await dongY(p); A.equal(await p.run(() => S.settings.scriptUrl), 'https://vi.du/tabB');
  },
  'khôi phục: đang đồng bộ thì chưa cho khôi phục': async k => {
    const p = await k.open(), truoc = await trongMay(p), d = await banSao(p); d.transactions = d.transactions.slice(0, 2);
    await p.run(() => { syncing = true; }); await file(p, d); await dongY(p); A.deepEqual(await trongMay(p), truoc);
  },
  'sao lưu: có số phiên bản định dạng và đủ mọi cài đặt': async k => {
    const p = await k.open(); await p.run(() => setSetting('payGapSeen', 'x')); const d = await banSao(p);
    A.ok(d.schemaVersion >= 3); A.equal(d.settings.payGapSeen, 'x'); A.ok(!('token' in d.settings) && !('pinHash' in d.settings));
  },
  'sao lưu: quá 30 ngày thì Trang chủ nhắc, vừa sao lưu thì thôi': async k => {
    const p = await k.open(), co = () => p.run(() => { UI.tab = 'home'; UI.sub = null; render(); return /sao lưu/i.test(document.querySelector('#app').innerText); });
    await p.run(() => setSetting('lastBackup', '2026-11-20T00:00:00.000Z')); A.equal(await co(), true);
    await p.run(() => setSetting('lastBackup', '2026-12-20T00:00:00.000Z')); A.equal(await co(), false);
  },
  'mã khóa: không hứa lấy lại dữ liệu từ Google Sheets': async k => {
    const p = await k.open(); A.ok(!/khôi phục từ bản sao lưu hoặc Google Sheets/.test(await p.run(() => subPin())));
  },
  'đối chiếu: thẻ trả dư, bấm Lưu không đổi số thì không ghi gì': async k => {
    const p = await k.open(); await them(p, [gd('d1', 'transfer', 2, '2026-12-27', { toAccountId: 'the' })]);
    const n = await p.run(() => { reconOneForm(accById('the')); return S.transactions.length; });
    await p.fill('#layers [name="r"]', 'thử'); await p.evaluate(() => [...document.querySelectorAll('#layers .modal button')].filter(b => /Lưu/.test(b.textContent)).pop().click()); await p.waitForTimeout(300);
    A.equal(await p.run(() => S.transactions.length), n); A.equal(await p.run(() => balances().the), 2 * M);
  },
  'đối chiếu: tài khoản đang âm, bấm Lưu không đổi số thì không ghi gì': async k => {
    const p = await k.open(); await them(p, [gd('d1', 'expense', 50.2, '2026-12-27')]);
    const n = await p.run(() => { reconOneForm(accById('nh')); return S.transactions.length; });
    await p.fill('#layers [name="r"]', 'thử'); await p.evaluate(() => [...document.querySelectorAll('#layers .modal button')].filter(b => /Lưu/.test(b.textContent)).pop().click()); await p.waitForTimeout(300);
    A.equal(await p.run(() => S.transactions.length), n);
  },
  'đối chiếu nhiều tài khoản: thẻ dư 2 tr, nhập đúng 2 tr thì không ghi gì': async k => {
    const p = await k.open(); await them(p, [gd('d1', 'transfer', 2, '2026-12-27', { toAccountId: 'the' })]);
    const n = await p.run(() => { UI.tab = 'more'; UI.sub = 'recon'; render(); return S.transactions.length; });
    await p.fill('.recon[data-id="the"] .rc-v', '2000000'); await p.fill('.recon[data-id="the"] .rc-r', 'thử'); await p.run(() => reconSave()); await p.waitForTimeout(300);
    A.equal(await p.run(() => S.transactions.length), n);
  },
  'Sheet: số có dấu chấm trong sao kê, góp mỗi kỳ bị báo lỗi': async k => {
    const p = await k.open();
    for (const note of ['{"stmts":[{"date":"2026-12-20","bal":500.000}]}', '{"stmts":[{"date":"2026-12-20","bal":5000000,"min":250.000}]}', '{"instPer":500.000,"instLeft":3}'])
      A.equal((await p.run(n => applyCardRow({ account: 'Thẻ thử', note: n }), note)).ok, false, note);
    A.equal((await p.run(n => applyCardRow({ account: 'Thẻ thử', note: n }), '{"apr":29.5,"stmts":[{"date":"2026-12-20","bal":5000000,"min":250000}]}')).ok, true);
  },
  'khoản ngày sau: chưa vào số dư, quỹ, tài sản hôm nay; tới ngày thì vào': async k => {
    const p = await k.open(); await them(p, [gd('s1', 'expense', 10, '2027-01-10'), gd('s2', 'income', 3, '2027-01-11')]);
    const so = () => p.run(() => [balances().nh, metrics().net, netByMonth(0).pop().liquid]);
    const r = await so(); A.equal(r[0], 50 * M); A.equal(r[2], 50 * M);
    await p.clock.setFixedTime(new Date('2027-01-11T05:00:00Z')); const s = await so(); A.equal(s[0], 43 * M); A.equal(s[1], r[1] - 7 * M);
  },
  'khoản ngày sau: chi từ quỹ thì quỹ cũng chưa giảm': async k => {
    const p = await k.open(); await p.run(() => { S.fundMoves.push({ id: 'm', fundId: 'q', amount: 8e6, date: '2026-12-26', source: 'manual', createdAt: '2026-12-26T00:00:00.000Z', deletedAt: null }); });
    const a0 = await p.run(() => metrics().available); await them(p, [gd('s1', 'expense', 5, '2027-01-10', { fundId: 'q' })]);
    A.deepEqual(await p.run(() => [fundBalance(S.funds[0]), metrics().available]), [8 * M, a0]);
  },
  'khoản ngày sau: Dự báo trừ đúng kỳ, không trừ sớm, không mất': async k => {
    const p = await k.open(), c = await tieu(p, 'TY'), kq = () => p.run(() => forecast().pts.map(r => Math.round(r.cash)));
    const g = await kq(); await them(p, [gd('s1', 'expense', 30, '2027-03-28', { categoryId: c })]); const s = await kq();
    /* kỳ lương 25/03: chi 30 tr, ngân sách Thiết yếu 25 tr đã gồm sẵn, chỉ thêm phần vượt 5 tr */
    A.deepEqual(s.slice(0, 3), g.slice(0, 3)); A.equal(g[3] - s[3], 5 * M); A.equal(g[8] - s[8], 5 * M);
  },
  'khoản ngày sau: khoản thu xa chưa có trong các kỳ trước đó': async k => {
    const p = await k.open(), kq = () => p.run(() => forecast().pts.map(r => Math.round(r.cash)));
    const g = await kq(); await them(p, [gd('s1', 'income', 20, '2027-03-28')]); const s = await kq();
    A.deepEqual(s.slice(0, 3), g.slice(0, 3)); A.equal(s[3] - g[3], 20 * M); A.equal(s[8] - g[8], 20 * M);
  },
  'khoản ngày sau trong kỳ này: Dự báo vẫn trừ trước ngày lương': async k => {
    const p = await k.open(), c = await tieu(p, 'TY'), kq = () => p.run(() => { const F = forecast(); return [F.pre.start, F.pre.cash, F.pts[3].cash].map(Math.round); });
    const g = await kq(); await them(p, [gd('s1', 'expense', 10, '2027-01-10', { categoryId: c })]); const s = await kq();
    A.deepEqual(s, g); /* 10 tr nằm trong ngân sách còn lại nên số cuối kỳ không đổi, số đầu là tiền thật hôm nay */
  },
  'khoản ngày sau: trả vay sớm ghi trước không bị trừ hai lần': async k => {
    const p = await k.open(), kq = () => p.run(() => { const r = forecast().pts[4]; return [r.cash, r.loans].map(Math.round); });
    const g = await kq(); await them(p, [gd('s1', 'transfer', 1.7, '2027-02-05', { toAccountId: 'vay' })]); const s = await kq();
    A.ok(Math.abs(s[0] - g[0]) < 0.4 * M, g + ' / ' + s); A.ok(Math.abs(s[1] - g[1]) < 0.1 * M, g + ' / ' + s);
  },
  'khoản ngày sau: nạp quỹ ghi trước không làm trừ hai lần cho khoản chi từ quỹ đó': async k => {
    const p = await k.open(), kq = () => p.run(() => { const o = cardSetAside(cardPlan()); return [o.short, o.max]; }), big = f => p.run(f => { S.settings.forecast.bigs = [{ id: 'b', name: 'Đặt cọc', amount: 8e6, ym: '2027-01', date: '2027-01-10', fundId: f }]; }, f);
    const g = await kq(); await big('q'); const thieu = await kq(); A.equal(thieu[0], 8 * M); A.equal(g[1] - thieu[1], 8 * M);
    await p.run(() => S.fundMoves.push({ id: 'm1', fundId: 'q', amount: 10e6, date: '2027-01-20', createdAt: '2026-12-01T00:00:00.000Z' })); const s = await kq(); A.equal(s[0], 0); A.equal(g[1] - s[1], 10 * M);
    A.equal(await p.run(() => fundBalance(fundById('q'))), 0);
  },
  'khoản ngày sau: nạp quỹ xa hơn ngày lương không che chỗ thiếu trước ngày lương': async k => {
    const p = await k.open(); await p.run(() => { S.settings.forecast.bigs = [{ id: 'b', name: 'Đặt cọc', amount: 8e6, ym: '2027-01', date: '2027-01-10', fundId: 'q' }]; S.fundMoves.push({ id: 'm1', fundId: 'q', amount: 10e6, date: '2027-03-20', createdAt: '2026-12-01T00:00:00.000Z' }); });
    A.equal(await p.run(() => cardSetAside(cardPlan()).short), 8 * M);
  },
  'khoản ngày sau: dời khoản nạp quỹ ra sau ngày đã chi thì bị chặn, dời mà quỹ vẫn đủ thì được': async k => {
    const p = await k.open(); await p.run(() => { S.fundMoves.push({ id: 'm1', fundId: 'q', amount: 10e6, date: '2026-12-20', createdAt: 'x' }, { id: 'm2', fundId: 'q', amount: -8e6, date: '2027-01-10', createdAt: 'x' }); });
    const thu = v => p.run(v => fundLow(fundById('q'), S.fundMoves[0], v), v);
    A.equal(await thu({ amount: 10e6, date: '2027-01-20' }), -8 * M); A.equal(await thu({ amount: 10e6, date: '2027-01-05' }), 0); A.equal(await thu({ amount: 5e6, date: '2026-12-20' }), -3 * M); A.equal(await thu(null), -8 * M);
    A.deepEqual(await p.run(() => [S.fundMoves.length, S.fundMoves[0].amount, S.fundMoves[0].date, S.fundMoves[0].deletedAt || '']), [2, 10 * M, '2026-12-20', '']);
    A.equal(await p.run(() => fundLow(fundById('q'), { amount: 0, date: '' }, { amount: -3e6, date: '2026-12-28' })), -1 * M);
    /* quỹ đã âm sẵn ở ngày xa thì chỗ âm mới ở ngày gần vẫn phải bị chặn */
    await p.run(() => S.fundMoves.push({ id: 'm3', fundId: 'q', amount: -22e6, date: '2027-05-01', createdAt: 'x' })); A.equal(await thu({ amount: 10e6, date: '2027-01-20' }), -8 * M);
  },
  'khoản ngày sau: nạp quỹ ghi trước thay cho mức nạp của kỳ đó, không nạp hai lần': async k => {
    const p = await k.open(), kq = () => p.run(() => forecast().pts.slice(0, 6).map(r => [r.cash, r.fb].map(Math.round))); await p.run(() => { S.funds[0].perCycle = 2e6; });
    const g = await kq(); A.ok(g[5][1] > 0, 'quỹ có nạp: ' + g); await p.run(() => S.fundMoves.push({ id: 'm1', fundId: 'q', amount: 2e6, date: '2027-03-01', createdAt: '2026-12-01T00:00:00.000Z' }));
    A.deepEqual((await kq())[5], g[5]);
  },
  'khoản ngày sau: thưởng ghi trước nhiều hơn mức dự báo thì cộng phần hơn': async k => {
    const p = await k.open(); await p.run(() => { S.settings.forecast = { tet: 0, tetMonth: 1, oth: 20e6, othMonth: 8, cycles: 12, bigs: [] }; }); const kq = () => p.run(() => Math.round(forecast().pts[10].cash)), g = await kq();
    const c = await p.run(() => S.categories.find(c => c.role === 'bonus').id); await them(p, [gd('s1', 'income', 35, '2027-08-28', { categoryId: c })]); A.equal(await kq() - g, 15 * M);
  },
  'khoản ngày sau: đổi khoản chuyển sang tài khoản ngoài quỹ thì không bị chặn nhầm': async k => {
    const p = await k.open(); await p.run(() => { S.fundMoves.push({ id: 'm1', fundId: 'q', amount: 10e6, date: '2027-01-20', xferId: 'x1', createdAt: 'x' }, { id: 'm2', fundId: 'q', amount: -12e6, date: '2027-01-25', createdAt: 'x' }); });
    A.equal(await p.run(() => xferBlock('x1', 'nh', 'vay', { type: 'transfer', accountId: 'nh', toAccountId: 'the', amount: 10e6, date: '2027-01-30' })), '');
    A.match(await p.run(() => xferBlock('x1', 'nh', 'vay', { type: 'transfer', accountId: 'nh', toAccountId: 'vay', amount: 10e6, date: '2027-01-30' })), /âm/);
  },
  'khoản ngày sau: lương chưa tới ngày thì chưa mở Chia lương': async k => {
    const p = await k.open(); await p.run(() => { const c = S.categories.find(c => c.role === 'salary').id; openSalarySplit({ id: 'z', type: 'income', amount: 45e6, date: '2027-02-25', accountId: 'nh', categoryId: c }); });
    A.equal(await p.evaluate(() => document.querySelectorAll('#layers .modal').length), 0);
  },
  'sang ngày mới: mở lại app thì vẽ lại': async k => {
    const p = await k.open(); await them(p, [gd('s1', 'expense', 10, '2026-12-29')]);
    const so = () => p.evaluate(() => document.querySelector('#app').innerText); await p.run(() => { UI.tab = 'home'; UI.sub = null; render(); }); const a = await so();
    await p.clock.setFixedTime(new Date('2026-12-28T17:30:00Z')); /* 0 giờ 30 ngày 29 ở Việt Nam */
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(200); A.notEqual(await so(), a);
  },
  'mạng treo: mở được bản đã lưu trong vài giây': async k => {
    for (const mode of ['treo', 'nghen', 'loi500', 'trangla']) {
      k.st.mode = 'ok'; const p = await k.open({ sw: true, now: null });
      await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400); await p.goto(k.url); await p.waitForTimeout(300);
      k.st.mode = mode; const t = Date.now();
      await p.goto(k.url, { timeout: 9000, waitUntil: 'domcontentloaded' }).catch(e => { throw new Error(mode + ': ' + e.message); });
      A.ok(await p.evaluate(() => !!document.querySelector('#app')), mode); A.ok(Date.now() - t < 6000, mode + ' ' + (Date.now() - t));
      k.st.mode = 'ok'; await p.context().setOffline(true); await p.goto(k.url); A.ok(await p.evaluate(() => !!document.querySelector('#app')), mode + ', rồi mất mạng'); await p.context().close();
    }
  },
  'service worker: có bản mới thì nhận, trang khác không ghi đè app, không xóa cache lạ': async k => {
    const p = await k.open({ sw: true, now: null }); await p.evaluate(() => caches.open('cua-app-khac'));
    await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500);
    k.st.body = s => s.replace('<title>', '<title>MOI '); await p.goto(k.url); A.match(await p.title(), /MOI/);
    await p.goto(k.url + 'khac/'); await p.waitForTimeout(200); await p.context().setOffline(true); await p.goto(k.url); A.match(await p.title(), /MOI/);
    A.ok((await p.evaluate(() => caches.keys())).includes('cua-app-khac'));
  },
  'service worker: chưa có bản lưu mà mất mạng thì báo rõ, không trắng màn hình': async k => {
    const p = await k.open({ sw: true, now: null }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500); await p.reload();
    await p.evaluate(async () => { for (const c of await caches.keys()) await (await caches.open(c)).delete('./index.html'); }); await p.context().setOffline(true); await p.goto(k.url);
    A.match(await p.evaluate(() => document.body.innerText), /Chưa tải được app/);
  }
};
