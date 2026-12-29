/* Đợt 7: chi khi nghỉ hưu, chỉnh từng khoản. Chỉ dùng số giả */
const A = require('assert'), M = 1e6;
/* Nghỉ làm hết 6/2048. Điện thoại 3 năm một lần (2028, …, 2046, 2049), du lịch mỗi tháng 7, sửa nhà 10 năm một lần; hai quỹ */
const nen7 = (p, x) => p.run(x => {
  const M = 1e6; S.accounts = S.accounts.filter(a => a.type !== 'loan'); S.settings.budget = Object.assign({}, S.settings.budget, { need: 16 * M, flex: 8 * M });
  S.funds = [{ id: 'xe', name: 'Quỹ Xe', kind: 'sinking', target: 0, sortOrder: 1, archived: false, accountId: null, unk: 0, perCycle: 5e5 }, { id: 'hh', name: 'Quỹ Hiếu hỉ', kind: 'sinking', target: 0, sortOrder: 2, archived: false, accountId: null, unk: 5e5, perCycle: 5e5 }, { id: 'td', name: 'Quỹ Tự do', kind: 'sinking', target: 0, sortOrder: 3, archived: false, accountId: null, unk: 0, perCycle: 3e5 }];
  S.settings.recurring = [{ id: 'bh', name: 'Bảo hiểm xe', amount: 3 * M, kind: 'expense', every: 'year', day: 10, month: 3, start: '2026-03-10', fundId: 'xe', categoryId: null, accountId: 'nh' }];
  S.settings.forecast = Object.assign({ birthY: 1988, retireAge: 60, inflPct: 4, tet: 0, oth: 0, cycles: 12, span: 'life', bigs: [{ id: 'd', name: 'Điện thoại', amount: 20 * M, ym: '2028-02', every: 3, date: '2028-03-10', flex: false, fundId: '' }, { id: 'l', name: 'Du lịch', amount: 30 * M, ym: '2027-06', every: 1, date: '2027-07-10', flex: false, fundId: '' }, { id: 'n', name: 'Sửa nhà', amount: 60 * M, ym: '2030-04', every: 10, date: '2030-05-10', flex: false, fundId: '' }] }, x || {});
  S.settings.forecast.pen = Object.assign({ a: { sex: 'nam', bm: 6, w: 25 * M, mode: 'q', st: '2012-01', w0: 8 * M, gap: 0 }, med: 2 * M, spend: 0, end: 85 }, (x || {}).pen || {}); render();
}, x);
const chinh = (p, adj, them) => p.run(([adj, them]) => { S.settings.forecast.pen = Object.assign({}, S.settings.forecast.pen, { adj }, them); render(); }, [adj, them || {}]);
const nha = p => p.run(() => { const H = penHouse(0); return { out: H.out, need: H.need, rep: H.rep, last: H.N.last, n: H.sp.need, f: H.sp.flex, ys: H.ys.map(y => [y.y, y.out]) }; });
/* Các lần chi của một khoản trong Dự báo: [tháng, tiền giá hôm nay] */
const lan = (p, id) => p.run(id => forecast().rows.reduce((o, r) => o.concat(r.bigs.filter(b => b.id === id).map(b => [r.date.slice(0, 7), Math.round(b.amt / r.gr / 1e5) / 10])), []), id);
const mo = (p, s) => p.run(s => { UI.tab = 'more'; UI.sub = s; UI.penSpFrom = 'pension'; render(); }, s);
const chu = p => p.run(() => document.querySelector('#app').innerText);

module.exports = {
  'nghỉ hưu: bỏ điện thoại, du lịch thưa hơn thì chi và tiền cần để dành giảm đúng': async k => {
    const p = await k.open(); await nen7(p); const a = await nha(p); A.equal(a.last, '2048-06');
    await chinh(p, { 'b:d': { m: 'off' }, 'b:l': { m: 'num', a: 15 * M, e: 2 } }); const b = await nha(p);
    A.ok(Math.abs(a.out - b.out - (20 / 36 + 30 / 12 - 15 / 24) * M) < 1, 'chi ' + (a.out - b.out));
    const n = await p.run(() => { const N = penPlan(0); return ymDiff(N.last, N.end); }); A.ok(a.need > b.need && a.need - b.need <= (a.out - b.out) * n + 1);
    A.deepEqual(b.ys.filter(y => y[0] < '2048'), a.ys.filter(y => y[0] < '2048')); A.deepEqual(p.errs, []);
  },
  'nghỉ hưu: Dự báo giữ lịch cũ trước lúc nghỉ, bỏ và đổi nhịp đúng từ lúc nghỉ': async k => {
    const p = await k.open(); await nen7(p); const d0 = await lan(p, 'd'), l0 = await lan(p, 'l'), n0 = await lan(p, 'n');
    await chinh(p, { 'b:d': { m: 'off' }, 'b:l': { m: 'num', a: 15 * M, e: 2 } });
    A.deepEqual(await lan(p, 'd'), d0.filter(x => x[0] < '2048-06')); A.deepEqual(await lan(p, 'n'), n0);
    const l = await lan(p, 'l'); A.deepEqual(l.filter(x => x[0] < '2048-06'), l0.filter(x => x[0] < '2048-06'));
    /* lần cuối trước khi nghỉ 7/2047, hai năm một lần: 7/2049, 7/2051… (kỳ lương tháng 6) */
    A.deepEqual(l.filter(x => x[0] >= '2048-06').slice(0, 3), [['2049-06', 15], ['2051-06', 15], ['2053-06', 15]]);
  },
  'nghỉ hưu: đổi nhịp khi lần cũ đã lâu thì lấy đúng tháng đó ở lần đầu từ khi nghỉ': async k => {
    const p = await k.open(); await nen7(p); const hoi = (c, e, last) => p.run(([c, e, last]) => { const N = { last, C: { adj: { 'b:x': { m: 'num', a: 1, e } } } }, o = []; for (let n = 0; n < 40; n++) if (penBigOn(c, n, N)) o.push(penBigMon(c, n)); return o.filter(m => m > last).slice(0, 3); }, [c, e, last]);
    const c = { id: 'x', every: 10, amount: 1, ym: '2030-08', date: '2030-09-10' };
    A.deepEqual(await hoi(c, 2, '2045-02'), ['2045-09', '2047-09', '2049-09']); /* 2040 + 2 đã qua nên lấy 9/2045, không phải 9/2046 */
    A.deepEqual(await hoi(c, 7, '2045-02'), ['2047-09', '2054-09', '2061-09']);
    A.deepEqual(await hoi(c, 2, '2045-09'), ['2046-09', '2048-09', '2050-09']);
    A.deepEqual(await hoi(c, 10, '2045-02'), ['2050-09', '2060-09']); /* giữ nhịp thì lịch y như cũ */
    A.deepEqual(await hoi(c, 3, '2029-12'), ['2030-09', '2033-09', '2036-09']); /* chưa có lần nào trước khi nghỉ */
    A.deepEqual(await hoi({ id: 'x', every: 5, amount: 1, ym: '2039-12', date: '2040-01-10' }, 2, '2048-01'), ['2049-01', '2051-01', '2053-01']); /* kỳ lương tháng 12, ngày cần tiền sang năm sau */
    A.deepEqual(await hoi(Object.assign({}, c, { date: '' }), 2, '2045-02'), ['2045-08', '2047-08', '2049-08']);
  },
  'nghỉ hưu: khoản chỉ một lần không bị biến thành lặp lại': async k => {
    const p = await k.open(); const bigs = [{ id: 'm', name: 'Mua đất', amount: 100 * M, ym: '2050-03', every: 0, date: '', flex: false, fundId: '' }, { id: 't', name: 'Cưới con', amount: 80 * M, ym: '2040-03', every: 0, date: '', flex: false, fundId: '' }];
    await nen7(p, { bigs }); const a = await nha(p); await chinh(p, { 'b:m': { m: 'num', a: 40 * M, e: 2 }, 'b:t': { m: 'off' } });
    A.deepEqual(await lan(p, 'm'), [['2050-03', 40]]); A.deepEqual(await lan(p, 't'), [['2040-03', 80]]); const b = await nha(p); A.ok(Math.abs(a.need - b.need - 60 * M) < 1); A.equal(a.out, b.out);
    await chinh(p, { 'b:m': { m: 'off' } }); A.deepEqual(await lan(p, 'm'), []); A.ok(Math.abs(a.need - (await nha(p)).need - 100 * M) < 1);
  },
  'nghỉ hưu: khoản đầu tháng 1 nằm trong kỳ lương tháng 12 năm trước vẫn lấy đúng mức đã chỉnh': async k => {
    const p = await k.open(), K = (id, date, every) => ({ id, name: id, amount: 100 * M, date, ym: date.slice(0, 7), every, flex: false, fundId: '' });
    await nen7(p, { bigs: [K('m', '2049-01-10', 0), K('l', '2045-01-10', 4)] }); await chinh(p, { 'b:m': { m: 'num', a: 50 * M }, 'b:l': { m: 'num', a: 50 * M } });
    A.deepEqual(await lan(p, 'm'), [['2048-12', 50]]); A.deepEqual((await lan(p, 'l')).slice(0, 3), [['2044-12', 100], ['2048-12', 50], ['2052-12', 50]]);
  },
  'nghỉ hưu: khoản của quỹ và mức nạp quỹ giảm theo, trước lúc nghỉ vẫn nạp như cũ': async k => {
    const p = await k.open(); await nen7(p); await p.run(() => { S.accounts[0].openingBalance += 9e9; });
    const lay = () => p.run(() => forecast().rows.map(r => ({ d: r.date.slice(0, 7), nap: Object.fromEntries(r.sinks.map(s => [s.id, s.want])), due: r.dues.map(d => d.r.amount), unk: r.bigs.filter(b => b.unk).map(b => Math.round(b.amt / r.gr)) })));
    const a = await lay(); await chinh(p, { 'r:bh': { m: 'num', a: 1.5 * M }, 'u:hh': { m: 'off' }, 'p:td': { m: 'num', a: 1e5 } }); const b = await lay(), sau = b.filter(r => r.d > '2048-06');
    A.deepEqual(b.filter(r => r.d <= '2048-06'), a.filter(r => r.d <= '2048-06')); A.ok(sau.length > 200);
    A.ok(sau.every(r => r.nap.xe === 250000 && r.nap.hh === 0 && r.nap.td === 1e5), JSON.stringify(sau[0])); A.ok(sau.every(r => r.due.every(x => x === 1.5 * M)) && sau.some(r => r.due.length)); A.ok(sau.every(r => !r.unk.length));
    A.ok(Math.abs((await nha(p)).rep - (20 / 36 + 30 / 12 + 60 / 120 + 1.5 / 12) * M) < 1);
  },
  'nghỉ hưu: quỹ trả khoản chi lớn thì mức nạp theo cả đổi nhịp; khoản một lần không vào tỷ lệ': async k => {
    const p = await k.open(); await nen7(p); await p.run(() => { S.settings.forecast.bigs.forEach(b => b.fundId = 'td'); S.settings.forecast.bigs.push({ id: 'z', name: 'Một lần', amount: 500e6, ym: '2050-01', every: 0, fundId: 'td' }); });
    const per = () => p.run(() => penFundPer(fundById('td'), 3e5, penPlan(0))); A.equal(await per(), 3e5);
    await chinh(p, { 'b:l': { m: 'num', a: 15 * M, e: 2 }, 'b:d': { m: 'off' }, 'b:z': { m: 'off' }, 'p:td': { m: 'off' } }); A.equal(await per(), Math.round(3e5 * (7.5 + 6) / (20 / 3 + 30 + 6)));
  },
  'nghỉ hưu: chỉnh Thiết yếu, Linh hoạt; tổng tự nhập vẫn dùng và chia hai dòng không đổi tổng': async k => {
    const p = await k.open(); await nen7(p); await chinh(p, { need: { m: 'num', a: 12 * M }, flex: { m: 'off' } }); let a = await nha(p); A.equal(a.n, 14 * M); A.equal(a.f, 0);
    const r = await p.run(() => { const x = forecast().rows.filter(r => r.date > '2050')[0]; return [x.need / x.gr, x.flex]; }); A.ok(Math.abs(r[0] - 14 * M) < 5); A.equal(r[1], 0);
    await chinh(p, { need: { m: 'num', a: 1 * M } }, { spend: 15 * M }); a = await nha(p); A.ok(Math.abs(a.n + a.f - 17 * M) < 1);
    await p.run(() => penSplit()); const b = await nha(p); A.ok(Math.abs(b.n + b.f - 17 * M) < 1); A.ok(Math.abs(b.out - a.out) < 1); A.equal(await p.run(() => penSet().spend), 0); A.equal((await p.run(() => penSet().adj.need.a)) + (await p.run(() => penSet().adj.flex.a)), 15 * M);
  },
  'nghỉ hưu: hai vợ chồng thì chỉ đổi khi cả hai đã nghỉ': async k => {
    const p = await k.open(), ng = { sex: 'nam', bm: 6, w: 20 * M, mode: 's', segs: [{ f: '2010-01', t: '', w: 10 * M }] };
    await nen7(p, { birthY: 1974, retireAge: 60, pen: { a: ng, b: Object.assign({}, ng, { name: 'Vợ', sex: 'nu', by: 1980, age: 58, net: 15 * M, inB: true }) } });
    A.deepEqual(await p.run(() => [penPlan(0).first, penPlan(0).last]), ['2034-06', '2038-06']); const l0 = await lan(p, 'l'); await chinh(p, { 'b:l': { m: 'off' } }); A.deepEqual(await lan(p, 'l'), l0.filter(x => x[0] < '2038-06')); A.ok(l0.some(x => x[0] > '2034-07' && x[0] < '2038-06'));
    await mo(p, 'penspend'); A.match(await chu(p), /từ tháng 7\/2038, khi cả nhà đã nghỉ làm/);
  },
  'nghỉ hưu: khoản một lần có ngày trước khi nghỉ thì không thuộc phần chỉnh, cả ở Dự báo, tiền cần để dành và màn chỉnh': async k => {
    const p = await k.open(), ng = { sex: 'nam', bm: 6, w: 20 * M, mode: 's', segs: [{ f: '2010-01', t: '', w: 10 * M }] };
    /* chồng nghỉ 6/2034, vợ nghỉ 6/2038, mua xe 3/2036 nhưng không đủ tiền nên hoãn qua cả 2038 */
    await nen7(p, { birthY: 1974, retireAge: 60, bigs: [{ id: 'h', name: 'Đổi xe', amount: 90000 * M, ym: '2036-03', every: 0, date: '', flex: true, fundId: '' }], pen: { a: ng, b: Object.assign({}, ng, { name: 'Vợ', sex: 'nu', by: 1980, age: 58, net: 15 * M, inB: true }) } });
    const hoi = () => p.run(() => JSON.stringify([forecast().rows.map(r => [r.cash, r.wait.length]), penHouse(0).need])); const a = await hoi(); await chinh(p, { 'b:h': { m: 'off' } }); A.equal(await hoi(), a); await mo(p, 'penspend'); A.doesNotMatch(await chu(p), /Đổi xe/);
  },
  'nghỉ hưu: khoản lặp lại đang hoãn mà đã chọn bỏ thì thôi, không treo mãi': async k => {
    const p = await k.open(); await nen7(p, { bigs: [{ id: 'h', name: 'Đổi xe', amount: 90000 * M, ym: '2047-03', every: 10, date: '', flex: true, fundId: '' }] });
    const cho = () => p.run(() => forecast().rows.filter(r => r.wait.length).map(r => r.date.slice(0, 7))); const a = await cho(); A.ok(a[a.length - 1] > '2060'); await chinh(p, { 'b:h': { m: 'off' } }); const b = await cho(); A.equal(b[b.length - 1], '2048-06');
    const t = await p.run(() => { UI.tab = 'more'; UI.sub = 'forecast'; render(); return FCV.ev.filter(e => /Hoãn/.test(e.t)).map(e => e.s).join(); }); A.match(t, /đã chọn bỏ/); A.deepEqual(p.errs, []);
  },
  'nghỉ hưu: phần chỉnh lạ, hỏng hay của khoản đã xóa thì bỏ qua': async k => {
    const p = await k.open(); await nen7(p); const goc = await p.run(() => JSON.stringify([forecast().rows.map(r => [r.cash, r.net]), penHouse(0).need]));
    for (const adj of [null, [], 'x', { 'b:khongco': { m: 'off' }, 'r:mat': { m: 'num', a: 5 }, 'u:mat': { m: 'off' } }, { 'b:l': null, 'b:d': { m: 'la', a: 3 } }]) { await chinh(p, adj); A.equal(await p.run(() => JSON.stringify([forecast().rows.map(r => [r.cash, r.net]), penHouse(0).need])), goc); }
    A.deepEqual(p.errs, []);
  },
  'màn Chi khi nghỉ hưu: bấm Bỏ, Số khác, Giữ và trả về như cũ; khoản gốc không đổi': async k => {
    const p = await k.open(); await nen7(p); const goc = await p.run(() => JSON.stringify(fcSettings().bigs)); await mo(p, 'pension'); await p.click('[data-act="pen-sp"]');
    let t = await chu(p); A.match(t, /Chi khi nghỉ hưu/); A.match(t, /Áp dụng từ tháng 7\/2048, khi anh đã nghỉ làm/); A.match(t, /Chưa chỉnh khoản nào/); A.doesNotMatch(t, /Trả tất cả về như cũ/);
    const mo1 = async (id, v) => { await p.click('[data-k="' + id + '"]'); await p.click('.penadj [data-v="' + v + '"]'); }, luu = async () => { await p.click('[data-m="save"]'); await p.waitForSelector('.modal', { state: 'detached' }); };
    await mo1('b:d', 'off'); A.equal(await p.isVisible('[name="a"]'), false); await luu(); A.match(await chu(p), /Bỏ/); A.match(await chu(p), /Giảm được/);
    await mo1('b:l', 'num'); A.equal(await p.inputValue('[name="a"]'), '30.000.000'); await p.fill('[name="a"]', '15000000'); await p.selectOption('[name="e"]', '2'); A.match(await p.innerText('.modal-box'), /Lần cuối trước khi nghỉ là 7\/2047, lần tới là 7\/2049/); await luu();
    t = await chu(p); A.match(t, /15 tr/); A.match(t, /2 năm một lần/); A.match(t, /Đang là 30 tr, mỗi năm/); A.deepEqual(await p.run(() => penSet().adj), { 'b:d': { m: 'off', a: 0, e: 0 }, 'b:l': { m: 'num', a: 15 * M, e: 2 } });
    await p.click('[data-k="b:l"]'); await p.fill('[name="a"]', '0'); await p.click('[data-m="save"]'); A.match(await p.innerText('#toast'), /Nhập số tiền, hoặc chọn Bỏ/); await p.click('[data-m="cancel"]');
    await mo1('b:l', ''); await luu(); A.deepEqual(Object.keys(await p.run(() => S.settings.forecast.pen.adj)), ['b:d']); await mo1('b:n', 'num'); await luu(); A.deepEqual(Object.keys(await p.run(() => S.settings.forecast.pen.adj)), ['b:d']); /* Số khác mà giống mức gốc thì coi như Giữ */
    A.equal(await p.run(() => JSON.stringify(fcSettings().bigs)), goc); await p.click('[data-act="pen-reset"]'); await p.click('[data-m="ok"]'); await p.waitForFunction(() => /Chưa chỉnh khoản nào/.test(document.querySelector('#app').innerText)); A.equal(await p.run(() => penSet().med), 2 * M); A.deepEqual(p.errs, []);
  },
  'màn Chi khi nghỉ hưu: khoản đã xong trước lúc nghỉ thì không hiện, khoản đã chỉnh hiện cả mức gốc mới': async k => {
    const p = await k.open(); await nen7(p); await p.run(() => { S.settings.forecast.bigs.push({ id: 'c', name: 'Cưới con', amount: 5e6, ym: '2040-01', every: 0 }, { id: 'e', name: 'Mua đất', amount: 7e6, ym: '2050-01', every: 0 }); }); await chinh(p, { 'b:l': { m: 'num', a: 15 * M } });
    await p.run(() => { S.settings.forecast.bigs.find(b => b.id === 'l').amount = 45e6; }); await mo(p, 'penspend'); const t = await chu(p); A.doesNotMatch(t, /Cưới con/); A.match(t, /Mua đất/); A.match(t, /Đang là 45 tr, mỗi năm/); A.match(t, /15 tr/); A.match(t, /Chưa biết trước/); A.match(t, /Tiền nạp mỗi tháng/);
    await p.click('.back'); A.equal(await p.run(() => UI.sub), 'pension'); await p.run(() => { UI.sub = 'forecast'; render(); }); await p.click('[data-act="pen-sp"]'); await p.click('.back'); A.equal(await p.run(() => UI.sub), 'forecast'); A.deepEqual(p.errs, []);
  },
};
Object.defineProperty(module.exports, 'dung', { enumerable: false, value: { nen7, chinh, nha, lan, mo, chu } }); /* cho dot8.js */
