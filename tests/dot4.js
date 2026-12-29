/* Đợt 4: Dự báo và chia tiền. Chỉ dùng số giả */
const A = require('assert'), M = 1e6;
const the = (p, id, no, card) => p.run(([id, no, card]) => { S.accounts = S.accounts.filter(a => a.id !== id).concat([{ id, type: 'credit', name: 'Thẻ ' + id, icon: '💳', openingBalance: -no * 1e6, inTotal: true, archived: false, sortOrder: 5, createdAt: '2026-06-01T00:00:00.000Z', card: Object.assign({ stmtDay: 20, dueDay: 5, apr: 30, since: '2026-05-01', limit: 100e6 }, card) }]); render(); }, [id, no, card || {}]);
const tien = (p, tr) => p.run(tr => { const a = S.accounts.find(x => x.id === 'nh'); a.openingBalance += tr * 1e6 - balances().nh; render(); }, tr);
const db = (p, f) => p.run(f => { Object.assign(S.settings.forecast, f); render(); }, f);
/* Quỹ: có tiền sẵn bal, mức nạp per */
const quy = (p, id, bal, x) => p.run(([id, bal, x]) => { S.funds = S.funds.filter(f => f.id !== id).concat([Object.assign({ id, name: 'Quỹ ' + id, kind: 'sinking', target: 0, sortOrder: 2, archived: false, accountId: null, perCycle: 0 }, x)]); S.fundMoves = S.fundMoves.filter(m => m.fundId !== id); if (bal) S.fundMoves.push({ id: 'm' + id, fundId: id, amount: bal, date: '2026-12-01', source: 'manual', note: '', createdAt: '2026-12-01T00:00:00.000Z', deletedAt: null }); render(); }, [id, bal, x || {}]);
const dk = (p, l) => p.run(l => { S.settings.recurring = l; render(); }, l.map(r => Object.assign({ kind: 'expense', every: 'month', day: 10, start: '2027-01-01', fundId: 'q', categoryId: null, accountId: 'nh' }, r)));
const chi = (p, x) => p.run(x => { S.transactions.push(Object.assign({ type: 'expense', accountId: 'nh', categoryId: null, createdAt: x.date + 'T03:00:00.000Z', deletedAt: null }, x)); sortTx(); render(); }, x);
const nhu = (p, q) => p.run(q => { const n = fundNeeds(fundById(q)); return n && { per: n.per, now: n.now, extra: n.extra, keep: n.keep }; }, q);
const chu = (p, sub) => p.run(s => { UI.tab = 'more'; UI.sub = s; render(); const b = document.body.cloneNode(true); b.querySelectorAll('script,style').forEach(x => x.remove()); return b.textContent; }, sub);
/* Lương hưu: người chính và vợ. cu: khoảng thời gian đã đóng */
const huu = (p, a, b, f) => p.run(([a, b, f]) => { Object.assign(S.settings.forecast, { birthY: a.by, retireAge: a.age, inflPct: 3 }, f, { pen: { a, b } }); render(); }, [a, b, f || {}]);
const nguoi = x => Object.assign({ sex: 'nam', bm: 6, w: 20 * M, mode: 's', segs: [{ f: '2010-01', t: '', w: 10 * M }] }, x);

module.exports = {
  'dự báo: khoản đã trả sớm không bị trừ thêm lần nữa khi có thưởng': async k => {
    const p = await k.open(); await quy(p, 'q', 5 * M); await tien(p, 100);
    /* khoản 10 triệu mỗi năm, hạn 01/03/2027, nhắc trước 75 ngày, đã trả hôm nay; thưởng Tết về 25/01, trước hạn */
    await dk(p, [{ id: 'r', name: 'Bảo hiểm', amount: 10 * M, every: 'cycle', n: 12, due: '2027-03-01', lead: 75 }]); await chi(p, { id: 'tr', amount: 10 * M, date: '2026-12-28' });
    const hoi = () => p.run(() => forecast({ n: 15 }).pts.reduce((o, x) => o.concat(x.dues.map(d => d.occ)), []));
    await db(p, { tet: 0 }); A.deepEqual(await hoi(), ['2028-03-01']); await db(p, { tet: 30 * M, tetMonth: 1 }); A.deepEqual(await hoi(), ['2028-03-01']); A.deepEqual(p.errs, []);
  },
  'dự báo: khoản chưa trả thì có thưởng hay không vẫn trừ đúng một lần': async k => {
    const p = await k.open(); await quy(p, 'q', 5 * M); await tien(p, 100); await dk(p, [{ id: 'r', name: 'Bảo hiểm', amount: 10 * M, every: 'cycle', n: 12, due: '2027-03-01', lead: 75 }]);
    for (const tet of [0, 30 * M]) { await db(p, { tet, tetMonth: 1 }); A.deepEqual(await p.run(() => forecast({ n: 15 }).pts.reduce((o, x) => o.concat(x.dues.map(d => d.occ)), [])), ['2027-03-01', '2028-03-01']); }
  },
  'quỹ: khoản đã trả sớm không bị tính hai lần trong mức cần nạp': async k => {
    const p = await k.open(); await quy(p, 'q', 0);
    await dk(p, [{ id: 'r', name: 'Bảo hiểm', amount: 10 * M, every: 'cycle', n: 12, due: '2027-01-20' }]); await chi(p, { id: 'tr', amount: 10 * M, date: '2026-12-28' });
    const o = await p.run(() => { const n = fundNeeds(fundById('q')); return { now: n.now, ev: n.ev.map(e => e.d), per: n.per }; });
    A.deepEqual(o.ev, ['2028-01-20']); A.equal(o.now, 0); A.ok(o.per < 1 * M, 'mỗi kỳ ' + o.per);
  },
  'dự báo: một người nghỉ hưu thì lương người kia vẫn tăng': async k => {
    const p = await k.open(); await p.run(() => { S.settings.budget.salary = 45e6; });
    await huu(p, nguoi({ by: 1966, age: 62 }), nguoi({ name: 'Vợ', sex: 'nu', by: 1980, age: 55, net: 15 * M, inB: true }), { raisePct: 10, raiseEvery: 1, raiseYm: '2027-07', tet: 0 });
    const r = await p.run(() => forecast({ n: 80 }).rows.map(r => ({ d: r.date.slice(0, 7), w: r.wage })));
    const o = {}; r.forEach(x => o[x.d] = x.w); A.equal(o['2027-01'], 45 * M);
    A.ok(Math.abs(o['2028-07'] - 15 * M * 1.21) < 2000, '07/2028 ' + o['2028-07']); A.ok(Math.abs(o['2029-07'] - 15 * M * 1.331) < 2000, '07/2029 ' + o['2029-07']); A.ok(Math.abs(o['2030-07'] - 15 * M * 1.4641) < 3000, '07/2030 ' + o['2030-07']);
    /* mốc tăng lương sau khi một người nghỉ chỉ ghi lương người còn làm */
    const z = await p.run(() => forecast({ n: 80 }).raises.map(x => [x.date.slice(0, 7), Math.round(x.from / 1e4) / 100, Math.round(x.to / 1e4) / 100])); const y = z.find(x => x[0] === '2029-07'); A.deepEqual(y.slice(1), [18.15, 19.97]);
  },
  'dự báo: cả hai nghỉ hưu, hoặc lương vợ chưa nằm trong ngân sách thì không báo tăng lương nữa': async k => {
    const p = await k.open(), lay = () => p.run(() => { const F = forecast({ n: 130 }); return { cuoi: F.raises.length ? F.raises[F.raises.length - 1].date.slice(0, 7) : '', w: F.rows.map(r => [r.date.slice(0, 7), r.wage]) }; });
    const g = { raisePct: 10, raiseEvery: 1, raiseYm: '2027-07', tet: 0 }, vo = { name: 'Vợ', sex: 'nu', by: 1978, age: 55, net: 15 * M };
    await huu(p, nguoi({ by: 1966, age: 62 }), nguoi(Object.assign({ inB: true }, vo)), g); let o = await lay(); A.equal(o.cuoi, '2032-07'); A.equal(o.w.find(x => x[0] === '2033-07')[1], 0);
    await huu(p, nguoi({ by: 1966, age: 62 }), nguoi(Object.assign({ inB: false }, vo)), g); o = await lay(); A.equal(o.cuoi, '2027-07');
    /* người vợ nghỉ trước: lương người chính vẫn tăng, không còn phần của vợ */
    await huu(p, nguoi({ by: 1974, age: 62 }), nguoi(Object.assign({}, vo, { inB: true, by: 1973 })), g); o = await lay(); A.ok(Math.abs(o.w.find(x => x[0] === '2029-08')[1] - 30 * M * 1.331) < 3000);
  },
  'dự báo theo giá hôm nay: khoản bị hoãn đổi đúng một lần': async k => {
    const p = await k.open(); await tien(p, 60); await db(p, { inflPct: 4, span: '120', cycles: 120, bigs: [{ id: 'b', name: 'Sửa nhà', amount: 400 * M, ym: '2027-03', every: 0, flex: true, fundId: '' }] });
    const x = await p.run(() => { UI.tab = 'more'; UI.sub = 'forecast'; render(); const F = FCV.F, o = []; F.rows.forEach(r => r.wait.forEach(w => o.push(w.amt))); const e = FCV.ev.find(e => /Hoãn/.test(e.t)); return { real: F.real, lo: Math.min(...o), hi: Math.max(...o), n: o.length, ten: F.raw.slice(-1)[0].wait.map(w => w.amt), v: e && e.v }; });
    A.equal(x.real, true); A.ok(x.n > 50); A.ok(Math.abs(x.lo - 400 * M) < 10 && Math.abs(x.hi - 400 * M) < 10, x.lo + ' tới ' + x.hi); A.match(x.v, /400/);
    /* xem tiền năm đó thì vẫn là số đã trượt giá */
    const y = await p.run(() => { UI.fcNom = true; render(); return FCV.F.rows.slice(-1)[0].wait[0].amt; }); A.ok(y > 560 * M); A.deepEqual(p.errs, []);
  },
  'dự báo theo giá hôm nay: khoản chi lớn về sau và khoản trả trước vay cũng đổi đúng': async k => {
    const p = await k.open(); await tien(p, 60); await db(p, { inflPct: 4, span: '120', cycles: 120, bigs: [{ id: 'b', name: 'Du lịch', amount: 10 * M, ym: '2033-03', every: 0, flex: false, fundId: '' }] });
    const x = await p.run(() => { UI.tab = 'more'; UI.sub = 'forecast'; render(); const e = FCV.ev.find(e => /Du lịch/.test(e.t)); return e.v + ' ' + e.s; }); A.match(x, /−10 tr/, x);
    const q = await p.run(() => { const F = forecast({ n: 80, pre: [{ id: 'vay', k: 5, amt: 5e6 }] }), G = fcReal(F), a = F.rows[5].paid[0], b = G.rows[5].paid[0]; return [a.amt, b.amt * F.rows[5].gr, a.fee, b.fee * F.rows[5].gr, F.rows[5].paid[0] === b]; }); A.ok(Math.abs(q[0] - q[1]) < 1); A.equal(q[4], false);
  },
  'chia thưởng: trả hết thẻ quá hạn rồi vẫn chia cho quỹ khẩn cấp': async k => {
    const p = await k.open({ now: '2027-01-06T05:00:00Z' }); await p.run(() => { S.funds.push({ id: 'em', name: 'Quỹ khẩn cấp', kind: 'emergency', target: 100e6, sortOrder: 0, archived: false, accountId: null }); }); await tien(p, 120);
    await the(p, 'a', 5, { stmts: [{ date: '2026-12-20', bal: 5 * M, due: '2027-01-05', min: 1 * M }] });
    const o = await p.run(() => { const hot = hotCard(), t = { amount: 40e6 }; const s = splitFill(t.amount - Math.min(hot, t.amount), true); return { hot, em: s.out.em || 0, tong: Object.values(s.out).reduce((a, b) => a + b, 0) }; });
    A.equal(o.hot, 5 * M); A.ok(o.em >= 15 * M, 'quỹ khẩn cấp ' + o.em); A.ok(o.tong + o.hot <= 40 * M);
  },
  'chia thưởng: chưa trả hết thẻ quá hạn thì chưa nạp quỹ khẩn cấp; chia lương vẫn như cũ': async k => {
    const p = await k.open({ now: '2027-01-06T05:00:00Z' }); await p.run(() => { S.funds.push({ id: 'em', name: 'Quỹ khẩn cấp', kind: 'emergency', target: 100e6, sortOrder: 0, archived: false, accountId: null }); S.settings.budget.emergency = 3e6; }); await tien(p, 120);
    await the(p, 'a', 30, { stmts: [{ date: '2026-12-20', bal: 30 * M, due: '2027-01-05', min: 1 * M }] });
    A.equal(await p.run(() => splitFill(20e6 - Math.min(hotCard(), 20e6), true).out.em || 0), 0); A.equal(await p.run(() => splitFill(45e6 - 30e6, false).out.em || 0), 0);
  },
  'chia thưởng: thử nhiều trường hợp, tổng không vượt số thưởng và câu về tiền trả thẻ đúng': async k => {
    const p = await k.open({ now: '2027-01-06T05:00:00Z' });
    const bad = await p.run(() => {
      let sd = 7; const R = n => { sd = (sd * 1103515245 + 12345) % 2147483648; return sd / 2147483648 * n; }, out = [];
      const nh = S.accounts.find(a => a.id === 'nh'), goc = nh.openingBalance - balances().nh; S.accounts = S.accounts.filter(a => a.id !== 'the');
      for (let i = 0; i < 200; i++) {
        const no = Math.round(R(30e6)), t = Math.round(R(60e6)) + 1; nh.openingBalance = goc + Math.round(R(140e6));
        S.accounts = S.accounts.filter(a => a.id !== 'a').concat([{ id: 'a', type: 'credit', name: 'Thẻ a', openingBalance: -no, inTotal: true, archived: false, sortOrder: 5, createdAt: '2026-06-01T00:00:00.000Z', card: { stmtDay: 20, dueDay: 5, apr: 30, since: '2026-05-01', limit: 100e6, stmts: [{ date: '2026-12-20', bal: Math.round(no * R(1)), due: i % 3 ? '2027-01-05' : '2027-02-05', min: 1e5 }] } }]);
        S.funds = [{ id: 'em', kind: 'emergency', name: 'KC', target: 90e6 }, { id: 'q', kind: 'sinking', name: 'Q1' }, { id: 'q2', kind: 'sinking', name: 'Q2' }, { id: 'q3', kind: 'sinking', name: 'Q3', target: 12345678 }].map((f, j) => Object.assign({ target: 0, sortOrder: j, archived: false, accountId: null, perCycle: j ? Math.round(R(2e6)) : 0 }, f));
        S.settings.recurring = i % 4 ? [{ id: 'r', name: 'r', kind: 'expense', amount: Math.round(R(15e6)) + 1, day: 10, every: 'month', start: '2027-01-01', fundId: 'q', accountId: 'nh' }, { id: 'r2', name: 'r2', kind: 'expense', amount: Math.round(R(9e6)) + 1, every: 'cycle', n: 12, due: '2027-05-11', fundId: 'q2', accountId: 'nh' }] : [];
        const hot = hotCard(), pay = Math.min(hot, t), s = splitFill(t - pay, true), tong = Object.values(s.out).reduce((a, b) => a + b, 0), gom = Object.values(s.part).reduce((a, b) => a + (b.gom || 0), 0);
        if (tong + pay > t) out.push(i + ' vượt ' + (tong + pay - t)); if (s.card > gom + 1) out.push(i + ' câu thẻ ' + s.card + ' gom ' + gom); if (Object.values(s.out).some(v => v < 0 || v % 1)) out.push(i + ' số lẻ');
      } return out;
    }); A.deepEqual(bad.slice(0, 5), [], bad.length + ' lần sai');
  },
  'quỹ dư: rút đúng phần báo dư thì không phải nạp thêm': async k => {
    const p = await k.open(); await quy(p, 'q', 40 * M);
    /* khoản mỗi năm gần, và khoản 3 năm một lần ở xa: trong lúc chờ khoản xa còn nhiều lần của khoản gần */
    await dk(p, [{ id: 'g', name: 'Gần', amount: 5 * M, every: 'cycle', n: 12, due: '2027-06-10' }, { id: 'x', name: 'Xa', amount: 10 * M, every: 'cycle', n: 36, due: '2029-12-10' }]);
    const o = await nhu(p, 'q'); A.equal(o.per, 0); A.equal(o.extra, 15 * M); await quy(p, 'q', 40 * M - o.extra); const z = await nhu(p, 'q'); A.equal(z.per, 0); A.equal(z.now, 0); A.equal(z.extra, 0);
  },
  'quỹ dư: thử nhiều trường hợp': async k => {
    const p = await k.open(); const bad = await p.run(() => {
      let sd = 11; const R = n => { sd = (sd * 1103515245 + 12345) % 2147483648; return Math.floor(sd / 2147483648 * n); }, out = [], f = S.funds[0]; let co = 0, nn; f.perCycle = 0;
      for (let i = 0; i < 150; i++) {
        S.settings.recurring = [0, 1, 2].slice(0, 1 + R(3)).map(j => ({ id: 'r' + j, name: 'r' + j, kind: 'expense', amount: 1e6 * (1 + R(12)), every: 'cycle', n: (nn = [12, 24, 36][R(3)]), due: (2027 + R(nn / 12)) + '-' + pad(1 + R(12)) + '-10', fundId: 'q', accountId: 'nh' })); f.unk = i % 3 ? 0 : 2e5;
        const dat = v => { S.fundMoves = [{ id: 'm', fundId: 'q', amount: v, date: '2026-12-01', source: 'manual', note: '', deletedAt: null }]; }; const b = 1e6 * (20 + R(120)); dat(b); const o = fundNeeds(f); if (!(o.extra > 0)) continue; co++;
        dat(b - o.extra); const z = fundNeeds(f); if (z.per || z.now) out.push(i + ': dư ' + o.extra + ' nạp ' + z.per + ' ngay ' + z.now); dat(b - o.extra - 5e6); const y = fundNeeds(f); if (!y.per && !y.now && y.extra > 0) out.push(i + ' báo dư ít quá');
      } return co < 40 ? ['ít trường hợp ' + co] : out; }); A.deepEqual(bad.slice(0, 4), [], bad.length + ' lần sai');
  },
  'quỹ dư: màn quỹ giải thích đúng số phải giữ lại': async k => {
    const p = await k.open(); await quy(p, 'q', 40 * M);
    await dk(p, [{ id: 'g', name: 'Gần', amount: 5 * M, every: 'cycle', n: 12, due: '2027-06-10' }, { id: 'x', name: 'Xa', amount: 10 * M, every: 'cycle', n: 36, due: '2029-12-10' }]);
    const t = await p.run(() => { UI.fundId = 'q'; UI.tab = 'more'; UI.sub = 'fund'; render(); return document.querySelector('#app,main,body').textContent; }); A.match(t, /40\.000\.000 − mục trên 25\.000\.000/); A.match(t, /15\.000\.000/); A.match(t, /vì tính cả các lần sau của khoản gần(?! và)/);
    /* phần tăng thêm chỉ do khoản chưa biết trước: không được nói là do lần sau của khoản gần */
    await quy(p, 'q', 60 * M, { unk: 1 * M }); await dk(p, []); await db(p, { bigs: [{ id: 'g', name: 'Gần', amount: 5 * M, ym: '2027-06', date: '2027-06-10', every: 0, fundId: 'q' }, { id: 'x', name: 'Xa', amount: 10 * M, ym: '2029-12', date: '2029-12-10', every: 0, fundId: 'q' }] });
    const v = await p.run(() => { render(); return document.body.innerText; }); A.match(v, /vì tính cả phần chưa biết trước tới ngày đó/); A.equal(await p.run(() => { const n = fundNeeds(fundById('q')); return n.keep - n.ps.length * 1e6; }), 15 * M); A.deepEqual(p.errs, []);
  },
  'lương hưu: người chính không có lương hưu thì mốc cả nhà theo người có': async k => {
    const p = await k.open(); await huu(p, nguoi({ by: 1985, bm: 12, age: 55, w: 0, segs: [{ f: '2020-01', t: '2021-12', w: 10 * M }] }), nguoi({ name: 'Vợ', sex: 'nu', by: 1985, bm: 12, age: 60, net: 0 }));
    const H = await p.run(() => { const H = penHouse(0, penSet()); return { full: H.full, a: H.N.cA.amt, b: H.N.cB.start, last: H.N.last, pen: H.pen }; });
    A.equal(H.a, 0); A.equal(H.full, '2046-01'); A.equal(H.b, '2046-01'); A.ok(H.pen > 0);
  },
  'lương hưu: tách mốc nhận đủ lương hưu và mốc đủ chi': async k => {
    const p = await k.open(); const lay = () => p.run(() => { const H = penHouse(0, penSet()); return { full: H.full, ok: H.okFrom, het: H.okTo, need: H.need, last: H.N.last, end: H.N.end, sa: H.N.cA.start, sb: H.N.cB && H.N.cB.start }; });
    const a = nguoi({ by: 1980, age: 55, w: 40 * M, segs: [{ f: '2005-01', t: '', w: 30 * M }] }), b = nguoi({ name: 'Vợ', sex: 'nu', by: 1985, age: 52, w: 40 * M, segs: [{ f: '2008-01', t: '', w: 30 * M }] });
    /* chi rất ít: đủ ngay từ khi một người nhận, sớm hơn mốc cả hai */
    await huu(p, a, b); await p.run(() => { S.settings.forecast.pen.spend = 5e6; }); let o = await lay(); A.equal(o.full, o.sb > o.sa ? o.sb : o.sa); A.ok(o.ok && o.ok < o.full, JSON.stringify(o));
    let t = await chu(p, 'pension'); A.match(t, /Cả hai đều nhận lương hưu/); A.match(t, /Lương hưu đủ chi/);
    /* chi quá nhiều: không lúc nào đủ, mốc nhận lương hưu vẫn vậy */
    await p.run(() => { S.settings.forecast.pen.spend = 200e6; }); const z = await lay(); A.equal(z.full, o.full); A.equal(z.ok, ''); t = await chu(p, 'pension'); A.match(t, /Chưa lúc nào/); A.deepEqual(p.errs, []);
  },
  'lương hưu: lúc đầu đủ chi, về sau giá cả tăng nhanh hơn thì phải nói rõ tới khi nào': async k => {
    const p = await k.open(); await huu(p, nguoi({ by: 1980, age: 62, w: 40 * M, segs: [{ f: '2005-01', t: '', w: 30 * M }] }), null);
    const o = await p.run(() => { let H = penHouse(0, penSet()); S.settings.forecast.pen.spend = Math.round(H.pen * 0.9); H = penHouse(0, penSet()); return { ok: H.okFrom, het: H.okTo, full: H.full, end: H.N.end }; });
    A.equal(o.ok, o.full); A.ok(o.het && o.het > o.ok && o.het < o.end, JSON.stringify(o)); A.match(await chu(p, 'pension'), /Tới \d+\/\d{4} lại thiếu/);
  },
  'lương hưu: thiếu một thời gian rồi người thứ hai có lương hưu thì đủ hẳn': async k => {
    const p = await k.open(); await huu(p, nguoi({ by: 1980, age: 62, w: 40 * M, segs: [{ f: '2005-01', t: '', w: 30 * M }] }), nguoi({ name: 'Vợ', sex: 'nu', by: 1997, age: 60, w: 40 * M, net: 0, segs: [{ f: '2020-01', t: '', w: 30 * M }] }));
    const o = await p.run(() => { let H = penHouse(0, penSet()); const g = Math.pow(1.03, ymDiff(ymNow(), H.N.cA.start) / 12); S.settings.forecast.pen.spend = Math.round(penAt(H.N.cA, H.N.cA.start) / g * 0.93); H = penHouse(0, penSet()); return { ok: H.okFrom, het: H.okTo, sa: H.N.cA.start, sb: H.N.cB.start, last: H.N.last, end: H.N.end }; });
    A.ok(o.sb > o.sa, JSON.stringify(o)); A.equal(o.ok, o.sb, JSON.stringify(o)); A.equal(o.het, '');
  },
  'lương hưu: không ai có lương hưu thì không báo đủ chi': async k => {
    const p = await k.open(); await huu(p, nguoi({ by: 1985, bm: 12, age: 55, w: 0, segs: [{ f: '2020-01', t: '2021-12', w: 10 * M }] }), null);
    A.equal(await p.run(() => { const b = budget(); b.need = 0; b.flex = 0; S.settings.forecast.pen.spend = 3e4; S.settings.recurring = []; S.settings.forecast.bigs = []; return penHouse(0, penSet()).okFrom; }), '');
  },
  'dự báo: người có lương nghỉ trước, người kia không có lương thì không còn dòng tăng lương': async k => {
    const p = await k.open(); const r = await p.run(() => { const s = budget().salary; return s; });
    await huu(p, nguoi({ by: 1985, bm: 12, age: 60 }), nguoi({ name: 'Vợ', sex: 'nu', by: 1985, bm: 12, age: 44, net: r, inB: true }), { raisePct: 5, raiseEvery: 1, raiseYm: '2027-07', tet: 0 });
    const o = await p.run(() => { const F = forecast(fcOpt({ n: 120 })); return F.raises.map(x => [x.date, x.from, x.to]); });
    A.ok(o.length > 0, 'phải có lần tăng lương trước khi nghỉ'); A.deepEqual(o.filter(x => !(x[2] > 0)), []);
  },
  'tới ngày tăng lương: không còn ai nhận lương thì không đề nghị sửa ngân sách': async k => {
    const p = await k.open(), g = { raisePct: 10, raiseEvery: 1, raiseYm: '2026-07', tet: 0 }, due = () => p.run(() => forecast({ n: 24 }).due.filter(x => x.k === 'raise').map(x => [x.from, x.to])); await p.run(() => { S.settings.budget.salary = 20e6; });
    /* cả lương là của vợ, vợ đã nghỉ, chồng còn trong tuổi làm nhưng không có lương */
    await huu(p, nguoi({ by: 1985, age: 60 }), nguoi({ name: 'Vợ', sex: 'nu', by: 1970, bm: 6, age: 56, net: 20 * M, inB: true }), g); A.deepEqual(await due(), []);
    /* vợ vẫn đi làm thì vẫn đề nghị */
    await huu(p, nguoi({ by: 1985, age: 60 }), nguoi({ name: 'Vợ', sex: 'nu', by: 1980, age: 56, net: 20 * M, inB: true }), g); A.deepEqual(await due(), [[20 * M, 22 * M]]);
  },
  'tới ngày tăng lương: bấm sửa ngân sách thì phần lương vợ trong đó tăng theo, dự báo không đổi': async k => {
    const p = await k.open(); await p.run(() => { S.settings.budget.salary = 45e6; });
    await huu(p, nguoi({ by: 1970, bm: 6, age: 58 }), nguoi({ name: 'Vợ', sex: 'nu', by: 1985, age: 55, net: 15 * M, inB: true }), { raisePct: 10, raiseEvery: 1, raiseYm: '2026-07', tet: 0 });
    const lay = () => p.run(() => forecast({ n: 36 }).rows.map(r => r.wage)), a = await lay();
    await p.run(async () => { fcDueAsk('raise'); document.querySelector('[data-m=fix]').click(); await new Promise(r => setTimeout(r, 400)); });
    const o = await p.run(() => ({ s: S.settings.budget.salary, n: S.settings.forecast.pen.b.net })); A.deepEqual(o, { s: 49.5 * M, n: 16.5 * M }); const b = await lay(); A.ok(a.every((v, i) => Math.abs(v - b[i]) < 5000), a[35] + ' ' + b[35]); A.deepEqual(p.errs, []);
  }
};
