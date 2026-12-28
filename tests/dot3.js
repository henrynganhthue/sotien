/* Đợt 3: lời khuyên trả nợ và thẻ */
const A = require('assert'), M = 1e6;
/* Đặt lại khoản vay thử: b triệu còn nợ, thông tin L */
const vay = (p, b, L) => p.run(([b, L]) => { const a = S.accounts.find(x => x.id === 'vay'); a.openingBalance = -b * 1e6; a.loan = Object.assign({ principal: b * 1e6, rate: 12, termMonths: 24, monthly: 2e6, payDay: 5, startDate: '2026-12-06' }, L); render(); }, [b, L || {}]);
const so = (p, x) => p.run(x => { const c = prepayCompare(S.accounts.find(a => a.id === 'vay'), x); return JSON.parse(JSON.stringify(c, (k, v) => k === 'a' ? undefined : v)); }, x);
/* Thẻ: no = đang nợ (triệu, quẹt trước ngày sao kê), sk = số sao kê ngân hàng */
const the = (p, id, no, card, x) => p.run(([id, no, card, x]) => { S.accounts = S.accounts.filter(a => a.id !== id).concat([Object.assign({ id, type: 'credit', name: 'Thẻ ' + id, icon: '💳', openingBalance: -no * 1e6, inTotal: true, archived: false, sortOrder: 5, createdAt: '2026-06-01T00:00:00.000Z', card: Object.assign({ stmtDay: 20, dueDay: 5, apr: 30, since: '2026-05-01', limit: 100e6 }, card) }, x)]); render(); }, [id, no, card || {}, x || {}]);
const sk = (bal, due, min, date) => [{ date: date || '2026-12-20', bal: bal * M, due, min: min * M }];
const tien = (p, tr) => p.run(tr => { const a = S.accounts.find(x => x.id === 'nh'); a.openingBalance += tr * 1e6 - balances().nh; render(); }, tr);
/* Kế hoạch trả thẻ, gọn lại theo triệu đồng */
const ke = p => p.run(() => { const P = cardPlan(), t = v => Math.round(v / 1e3) / 1e3, g = {}; P.steps.forEach(s => { g[s.a.id] = t((g[s.a.id] || 0) * 1e6 + s.amount); }); return { tien: t(P.cash), tra: g, buoc: P.steps.map(s => s.a.id + ':' + s.kind), thieu: t(P.lack || 0), thieuMin: t(P.minLack || 0) }; });
const nganSach = (p, need, flex) => p.run(([a, b]) => { S.settings.budget.need = a * 1e6; S.settings.budget.flex = b * 1e6; }, [need, flex]);
const man = (p, sub) => p.run(s => { UI.tab = 'more'; UI.sub = s; UI.preOpen = true; render(); const b = document.body.cloneNode(true); b.querySelectorAll('script,style').forEach(x => x.remove()); return b.textContent; }, sub);
const gan = (x, y, lech, m) => A.ok(Math.abs(x - y) <= lech, (m || '') + ' ra ' + x + ', cần khoảng ' + y);
/* Cách tính khác để đối chiếu: đi từng ngày, lãi mỗi ngày = dư nợ × lãi tháng / số ngày của kỳ */
function tungNgay(bal, rate, pay, day, tu, traNgay, tra) {
  const D = s => new Date(s + 'T00:00:00Z'), F = d => d.toISOString().slice(0, 10), r = rate / 1200; let d = D(tu), b = bal, lai = 0, du = 0;
  const kySau = x => new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + (x.getUTCDate() < day ? 0 : 1), day)), kyTruoc = x => new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() - (x.getUTCDate() < day ? 1 : 0), day));
  let n = (kySau(d) - kyTruoc(d)) / 864e5; du = b * r * (d - kyTruoc(d)) / 864e5 / n; /* lãi đã chạy từ kỳ trước */
  for (let i = 0; i < 40000 && b > 0.5; i++) {
    if (d.getUTCDate() === day && F(d) !== tu) { lai += du; b = Math.max(0, b + du - pay); du = 0; n = (kySau(d) - d) / 864e5; }
    if (F(d) === traNgay) b = Math.max(0, b - tra);
    du += b * r / n; d = new Date(+d + 864e5);
  }
  return lai + du;
}

module.exports = {
  'trả trước vay: chờ hết phí phải tính lãi những ngày chờ': async k => {
    const p = await k.open({ now: '2027-01-06T05:00:00Z' }); await vay(p, 100, { rate: 7.5, monthly: 3 * M, fullOnly: true, feePct: 0.3, feeAfter: 0, feeUntil: '2027-02-03' });
    const c = await so(p, 100 * M); A.equal(c.feeNow, 300000); A.ok(c.wait.net < c.netNow, 'chờ vẫn lợi hơn ' + (c.wait.net - c.netNow));
    gan(c.netNow - c.wait.net, 290000, 40000); /* 29 ngày lãi khoảng 590.000, phí 300.000 */ A.match(await man(p, 'debtplan'), /Trả ngay lợi hơn chờ/); A.deepEqual(p.errs, []);
  },
  'trả trước vay: phí cao hơn lãi những ngày chờ thì vẫn khuyên chờ': async k => {
    const p = await k.open(); await vay(p, 100, { rate: 7.5, monthly: 3 * M, fullOnly: true, feePct: 3, feeAfter: 0, feeUntil: '2027-01-27' });
    const c = await so(p, 100 * M); gan(c.wait.net - c.netNow, 3 * M - 625000, 40000);
  },
  'trả trước vay: số lãi đỡ được khớp với cách tính từng ngày': async k => {
    const p = await k.open();
    for (const [b, rate, pay, x, het] of [[100, 7.5, 3, 40, '2027-01-27'], [300, 12, 8, 100, '2027-03-01'], [30, 18, 2, 10, '2027-01-04']]) {
      await vay(p, b, { rate, monthly: pay * M, feePct: 2, feeAfter: 1, feeUntil: het }); const c = await so(p, x * M), g = tungNgay(b * M, rate, pay * M, 5, '2026-12-28', '', 0), w = c.wait.date;
      gan(c.saveNow, g - tungNgay(b * M, rate, pay * M, 5, '2026-12-28', '2026-12-28', x * M), 3000, 'ngay'); gan(c.wait.save, g - tungNgay(b * M, rate, pay * M, 5, '2026-12-28', w, x * M), 3000, 'chờ ' + w);
    }
  },
  'trả trước vay theo Dự báo: chờ tới ngày giảm phí cũng phải chịu lãi': async k => {
    const p = await k.open(); await tien(p, 300); await vay(p, 100, { rate: 12, monthly: 3 * M, feePct: 3, feeAfter: 0, feeUntil: '2027-02-19' });
    const r = await p.run(() => { const F = forecast({ n: 60, pre: [{ k: 0, id: 'vay', amt: 50e6 }] }), G = forecast({ n: 60, pre: [] }), q = F.rows[0].paid[0]; return { d: q.d, gain: F.rows[59].net - G.rows[59].net, fee: q.fee, cash: G.rows[0].cash - F.rows[0].cash }; });
    A.equal(r.d, '2027-02-20'); A.equal(r.fee, 0); const goc = tungNgay(100 * M, 12, 3 * M, 5, '2026-12-28', '', 0) - tungNgay(100 * M, 12, 3 * M, 5, '2026-12-28', '2027-02-20', 50 * M);
    gan(r.gain, goc, 60000); /* Dự báo coi tiền lãi những ngày lẻ là trả ngay lúc trả trước nên lệch chút */ A.ok(r.cash > 50 * M);
  },
  'trả trước vay theo Dự báo: trả trước rồi mới tới ngày trả góp thì lãi bớt được trừ vào nợ, tiền mặt không tự tăng': async k => {
    const p = await k.open(); await tien(p, 300);
    for (const pd of [5, 15, 24]) {
      await vay(p, 100, { rate: 12, monthly: 3 * M, payDay: pd });
      const r = await p.run(() => { const F = forecast({ n: 4, pre: [{ k: 1, id: 'vay', amt: 50e6 }] }), G = forecast({ n: 4, pre: [] }), i = F.rows.findIndex(x => x.paid.length), q = F.rows[i].paid[0]; return { cash: G.rows[i].cash - F.rows[i].cash, no: [G.rows[i].lb.vay, F.rows[i].lb.vay], q, end: F.rows[i].end }; });
      const n = new Date(r.end.slice(0, 7) + '-01T00:00:00Z'), l = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), pd), pv = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - 1, pd), bot = Math.round(50 * M * 0.01 * Math.min(1, (l - new Date(r.q.d + 'T00:00:00Z')) / (l - pv)));
      A.equal(r.cash, 50 * M, 'ngày trả ' + pd + ' ' + JSON.stringify(r)); gan(r.no[0] - r.no[1], 50 * M + bot, 2, 'ngày trả ' + pd);
    }
  },
  'trả trước vay theo Dự báo: lãi bớt được nhiều hơn nợ còn lại thì phần dư không bị mất': async k => {
    const p = await k.open(); await tien(p, 300); await vay(p, 100, { rate: 12, monthly: 3 * M, payDay: 24 });
    const r = await p.run(() => { const G = forecast({ n: 4, pre: [] }), b = G.rows[1].lb.vay; const f = amt => { const F = forecast({ n: 4, pre: [{ k: 1, id: 'vay', amt }] }); return { no: F.rows[1].lb.vay, tong: G.rows[1].cash - F.rows[1].cash + F.rows[1].lb.vay, full: F.rows[1].paid[0].full }; }; return [f(b), f(b - 100e3), f(b - 5e6)]; });
    A.equal(r[0].no, 0); A.equal(r[1].no, 0); A.ok(r[1].full); A.ok(r[2].no > 0); gan(r[1].tong, r[0].tong, 1500); gan(r[2].tong, r[0].tong, 60000);
  },
  'trả trước vay: khoản vay quá 50 năm thì nói rõ còn nợ, không báo rút ngắn 0 tháng': async k => {
    const p = await k.open(); await vay(p, 1000, { rate: 12, monthly: 10.01 * M });
    const t = await man(p, 'debtplan'); A.match(t, /trong 50 năm\. Không trả trước thì lúc đó vẫn còn nợ/); A.ok(!/sớm 0 tháng/.test(t));
    A.match(await p.run(() => { UI.tab = 'more'; UI.sub = 'loan'; UI.loanId = 'vay'; const c = prepayCompare(S.accounts.find(a => a.id === 'vay'), 5e7); return 'left' in c && c.left > 0 ? 'còn' : ''; }), /còn/); A.deepEqual(p.errs, []);
  },
  'trả trước vay: khoản vay 20 năm vẫn báo hết nợ sớm mấy tháng': async k => {
    const p = await k.open(); await nganSach(p, 10, 5); await tien(p, 200); await vay(p, 500, { rate: 10, monthly: 4.9 * M });
    const r = await p.run(() => { const P = prepayPlan(); return P.pay ? { less: P.less, amt: P.pay.amt, far: P.far } : null; }); A.ok(r, 'không có lần trả nào'); A.ok(r.less > 12, 'báo sớm ' + r.less + ' tháng'); A.ok(r.far);
    const t = await man(p, 'debtplan'); A.ok(!/chưa đủ lịch trả/.test(t), (t.match(/.{80}chưa đủ lịch trả.{20}/) || []).join()); A.deepEqual(p.errs, []);
  },
  'trả trước vay: số tháng hết nợ sớm khớp với lịch trả, ngày trả nào trong tháng cũng vậy': async k => {
    const p = await k.open(); await nganSach(p, 10, 5); await tien(p, 200);
    for (const pd of [5, 24, 25, 28]) {
      await vay(p, 500, { rate: 10, monthly: 4.9 * M, payDay: pd }); const r = await p.run(() => { const P = prepayPlan(); return { less: P.less, amt: P.pay.amt, d: P.pay.d, far: P.far, bal: loanInfo(P.a).bal, next: loanInfo(P.a).next }; }); A.ok(r.far);
      const n = x => { let b = r.bal, d = new Date(r.next + 'T00:00:00Z'), c = 0, tr = !x; const y = d.getUTCDate(); while (b > 0 && c < 2000) { const s = d.toISOString().slice(0, 10); let it = b * 10 / 1200; if (!tr && s >= r.d) { const pv = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, y)); it -= x * 10 / 1200 * Math.min(1, (d - new Date(r.d + 'T00:00:00Z')) / (d - pv)); b -= x; tr = true; } b = b + it - 4.9 * M; c++; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, y)); } return c; };
      A.equal(r.less, n(0) - n(r.amt), 'ngày trả ' + pd + ' ' + JSON.stringify([r, n(0), n(r.amt)]));
    }
  },
  'trả trước vay: chờ lâu mà lợi hơn thì không khuyên trả ngay chịu phí': async k => {
    const p = await k.open(); await nganSach(p, 10, 5); await tien(p, 300); await vay(p, 200, { rate: 8, monthly: 3 * M, feePct: 12, feeAfter: 0, feeUntil: '2028-02-28' });
    /* chi thật các kỳ gần đây khác ngân sách để app thử cả hai cách tính */
    await p.run(() => { const c = S.categories.find(x => x.id !== S.categories.find(y => y.role === 'salary').id && (x.kind || x.type) !== 'income'); ['07', '08', '09', '10', '11', '12'].forEach(m => [1, 10].forEach(g => S.transactions.push({ id: 'c' + m + g, type: 'expense', amount: 8e6, date: '2026-' + m + '-' + (g < 10 ? '0' : '') + g, accountId: 'nh', categoryId: c.id, createdAt: '2026-' + m + '-01T00:00:00.000Z', deletedAt: null }))); const a = S.accounts.find(x => x.id === 'nh'); a.openingBalance += 96e6; sortTx(); });
    const r = await p.run(() => { const P = prepayPlan(); return { X: !!P.X, n: P.st.map(x => x.pays[0].k + ':' + Math.round(x.gain / 1e5) / 10), best: P.st[0].pays[0].k, pay: P.pay && P.pay.k, first: P.first.k }; }); A.ok(r.X, 'chưa có mức chi thật'); A.ok(r.best >= 12, JSON.stringify(r));
    A.equal(r.first, r.best, JSON.stringify(r)); A.ok(r.pay == null, 'vẫn khuyên trả ở kỳ ' + r.pay);
  },
  'lãi thẻ: hôm nay không nợ thì Dự báo vẫn tính lãi phần thiếu': async k => {
    const p = await k.open(); await nganSach(p, 40, 30); await tien(p, 5);
    const lai = () => p.run(() => forecast({ n: 12 }).cardInt), a = await lai(); A.ok(a > 0, 'lãi ' + a);
    await p.run(() => { S.accounts.find(x => x.id === 'the').openingBalance = -1e5; render(); }); const b = await lai(); gan(a, b, b * 0.05); /* nợ thêm 100.000 không làm số nhảy vọt */
  },
  'lãi thẻ: lấy thẻ hay quẹt nhất, chưa quẹt thẻ nào thì lấy thẻ lãi cao nhất, thẻ ẩn không tính': async k => {
    const p = await k.open(); await the(p, 'b', 0, { apr: 20 }); await the(p, 'c', 0, { apr: 40 }); await the(p, 'an', 0, { apr: 60 }, { archived: true });
    const r = () => p.run(() => { const x = cardRates(balances()); return cardInterest(x, 12e6, 30); });
    A.equal(await r(), 400000);
    await p.run(() => { S.transactions.push({ id: 'q1', type: 'expense', amount: 3e6, date: '2026-12-01', accountId: 'b', categoryId: null, createdAt: '2026-12-01T00:00:00.000Z', deletedAt: null }, { id: 'q2', type: 'transfer', amount: 3e6, date: '2026-12-02', accountId: 'nh', toAccountId: 'b', createdAt: '2026-12-02T00:00:00.000Z', deletedAt: null }); sortTx(); });
    A.equal(await r(), 200000);
  },
  'kế hoạch trả thẻ: chừa khoản tới hạn trước ngày lương mà quỹ không đủ': async k => {
    const p = await k.open(); await nganSach(p, 10, 5); await vay(p, 0); await tien(p, 38); await the(p, 'b', 20, { stmts: sk(20, '2027-01-15', 1), dueDay: 15 });
    A.equal((await ke(p)).tra.b, 20);
    await p.run(() => { S.settings.recurring = [{ id: 'r', name: 'Học phí', kind: 'expense', amount: 8e6, day: 10, every: 'month', start: '2027-01-01', fundId: 'q', categoryId: null, accountId: 'nh' }]; });
    const r = await ke(p); A.equal(r.tien, 15); /* 38 − 15 chi tiêu − 8 học phí */
  },
  'kế hoạch trả thẻ: khoản tới hạn không bị lấy để trả thẻ, thiếu bao nhiêu ghi bấy nhiêu': async k => {
    const p = await k.open(); await nganSach(p, 0, 0); await vay(p, 0); await tien(p, 20); await the(p, 'b', 20, { stmts: sk(20, '2027-01-15', 1), dueDay: 15 });
    await p.run(() => { S.settings.recurring = [{ id: 'r', name: 'Học phí', kind: 'expense', amount: 6e6, day: 10, every: 'month', start: '2027-01-01', fundId: 'q', categoryId: null, accountId: 'nh' }]; });
    const r = await ke(p); A.equal(r.tra.b, 14); A.equal(r.thieu, 6); A.match(await man(p, 'debtplan'), /còn thiếu 6\.000\.000/);
  },
  'kế hoạch trả thẻ: thẻ đã ẩn mà còn nợ vẫn tính và vẫn nhắc hạn': async k => {
    const p = await k.open(); await nganSach(p, 0, 0); await vay(p, 0); await tien(p, 40); await the(p, 'b', 20, { stmts: sk(20, '2026-12-31', 1) }, { archived: true });
    A.equal((await ke(p)).tra.b, 20); A.match(await man(p, 'debtplan'), /đã ẩn/); A.match(await p.run(() => homeDueNotice()), /đã ẩn/);
    await tien(p, 40); await the(p, 'b', 0, {}, { archived: true }); A.equal(await p.run(() => homeDueNotice()), ''); A.deepEqual((await ke(p)).tra, {});
  },
  'thứ tự trả: tối thiểu của mọi thẻ trước, rồi thẻ quá hạn lãi cao, rồi thẻ còn lại': async k => {
    const p = await k.open(); await nganSach(p, 0, 0); await vay(p, 0); await tien(p, 25);
    await the(p, 'han', 20, { apr: 20, stmts: sk(20, '2027-01-15', 1), dueDay: 15 }); await the(p, 'qua', 15, { apr: 30, stmts: sk(15, '2026-12-26', 2) }); await the(p, 'qua2', 10, { apr: 40, stmts: sk(10, '2026-12-27', 1) });
    const r = await ke(p); A.deepEqual(r.tra, { han: 1, qua: 14, qua2: 10 }); A.equal(r.thieu, 20); A.equal(r.thieuMin, 0);
  },
  'thứ tự trả: không trả đủ sao kê chưa tới hạn trong khi thẻ khác đang quá hạn lãi cao': async k => {
    const p = await k.open(); await nganSach(p, 0, 0); await vay(p, 0); await tien(p, 20);
    await the(p, 'han', 18, { apr: 20, stmts: sk(18, '2027-01-15', 1), dueDay: 15 }); await the(p, 'qua', 50, { apr: 45, stmts: sk(50, '2026-12-26', 3) });
    const r = await ke(p); A.deepEqual(r.tra, { han: 1, qua: 19 });
  },
  'thứ tự trả: chưa nhập số tối thiểu của ngân hàng thì vẫn chừa ước tính 5%': async k => {
    const p = await k.open(); await nganSach(p, 0, 0); await vay(p, 0); await tien(p, 10);
    await the(p, 'han', 20, { apr: 20, dueDay: 15 }); await the(p, 'qua', 50, { apr: 45, stmts: sk(50, '2026-12-26', 3) });
    const r = await ke(p); A.deepEqual(r.tra, { han: 1, qua: 9 }); A.match(await man(p, 'debtplan'), /ước tính 5%/);
  },
  'thứ tự trả: không đủ cả tối thiểu thì ghi thiếu bao nhiêu': async k => {
    const p = await k.open(); await nganSach(p, 0, 0); await vay(p, 0); await tien(p, 2); await the(p, 'b', 30, { stmts: sk(30, '2026-12-31', 5) });
    const r = await ke(p); A.equal(r.tra.b, 2); A.equal(r.thieuMin, 3); A.match(await man(p, 'debtplan'), /thiếu 3\.000\.000 tiền trả tối thiểu/);
  },
  'thứ tự trả: tổng các bước không vượt tiền có, không vượt nợ (200 lần thử)': async k => {
    const p = await k.open(); await vay(p, 0); let s = 7; const R = n => (s = (s * 16807) % 2147483647) % n;
    for (let i = 0; i < 200; i++) {
      const co = R(80), nd = R(20), T = [0, 1, 2].map(j => ({ id: 't' + j, no: R(40), apr: 15 + R(30), min: R(4), due: ['2026-12-24', '2026-12-31', '2027-01-15', '2027-02-05'][R(4)], an: R(4) === 0 }));
      const r = await p.run(([co, nd, T]) => {
        S.settings.budget.need = nd * 1e6; S.settings.budget.flex = 0; S.accounts = S.accounts.filter(a => !/^t\d/.test(a.id)).concat(T.map(t => ({ id: t.id, type: 'credit', name: t.id, icon: '', openingBalance: -t.no * 1e6, inTotal: true, archived: t.an, card: { stmtDay: 20, dueDay: 5, apr: t.apr, limit: 5e7, stmts: [{ date: '2026-12-20', bal: t.no * 1e6, due: t.due, min: Math.min(t.min, t.no) * 1e6 }] } })));
        const a = S.accounts.find(x => x.id === 'nh'); a.openingBalance += co * 1e6 - balances().nh; const P = cardPlan(), g = {}; P.steps.forEach(q => { g[q.a.id] = (g[q.a.id] || 0) + q.amount; });
        return { g, sum: P.steps.reduce((x, q) => x + q.amount, 0), used: P.spendUsed, lack: P.lack, over: P.list.filter(x => x.overLeft > 0).map(x => [x.a.id, x.apr]), at: P.list.map(x => [x.a.id, x.paid, x.minShort || 0]), late: P.list.filter(x => x.later).length, left: P.left, cong: P.cash + P.spendUsed - P.left };
      }, [co, nd, T]);
      A.ok(r.sum <= co * M, 'trả ' + r.sum + ' khi có ' + co); A.ok(r.left >= 0); gan(r.cong, r.sum, 3, 'tiền rảnh cộng tiền chi tiêu đã dùng'); T.forEach(t => A.ok((r.g[t.id] || 0) <= t.no * M));
      if (r.over.length) T.filter(t => t.due > '2026-12-28').forEach(t => { const m = Math.min(t.min, t.no) || t.no * 0.05; if (!r.used) A.ok((r.g[t.id] || 0) <= m * M + 1000, 'thẻ chưa tới hạn được trả ' + r.g[t.id] + ' khi còn thẻ quá hạn'); });
    }
  },
  'thứ tự trả: thẻ hết hạn mức thì được nhường tiền rảnh, số lấy từ tiền chi tiêu ghi đủ': async k => {
    const p = await k.open(); await vay(p, 0); await nganSach(p, 0, 0); await tien(p, 0); const giu = async (need, co) => { await nganSach(p, need, 0); await tien(p, co); };
    await giu(5, 8); const r0 = await p.run(() => cycleReserveParts().spend); A.equal(r0, 5 * M);
    await the(p, 'an', 6, { apr: 35, stmts: [{ date: '2026-12-20', bal: 6e6, due: '2027-01-15', min: 1 }], dueDay: 15 }, { archived: true });
    await the(p, 'b', 4, { apr: 25, limit: 1e7, stmts: [{ date: '2026-12-20', bal: 4e6, due: '2027-01-15', min: 1 }], dueDay: 15 });
    const r = await ke(p); A.equal(r.tra.b, 4); A.equal(r.tra.an, 3); A.equal(r.thieu, 3); A.equal(await p.run(() => cardPlan().spendFull), 4 * M);
    /* thẻ thứ hai chỉ trả đủ được khi thẻ thứ nhất nhường tiền rảnh: phải trả đủ cả hai */
    const s1 = b => [{ date: '2026-12-20', bal: b, due: '2027-01-15', min: 1 }]; await the(p, 'an', 3, { apr: 25, stmts: s1(3e6), dueDay: 15 }, { archived: true }); await the(p, 'b', 4, { apr: 35, limit: 1e7, stmts: s1(4e6), dueDay: 15 });
    await giu(5, 8); const q = await ke(p); A.deepEqual(q.tra, { an: 3, b: 4 }); A.equal(q.thieu, 0); A.ok(await p.run(() => cardPlan().list.filter(x => x.a.id === 'an' || x.a.id === 'b').every(x => x.full)));
    /* tiền đã trả tối thiểu cho thẻ trả đủ cũng nhường được */
    const s2 = (b, m) => [{ date: '2026-12-20', bal: b, due: '2027-01-15', min: m }]; await the(p, 'an', 3, { apr: 25, stmts: s2(3e6, 1), dueDay: 15 }, { archived: true }); await the(p, 'b', 10, { apr: 35, limit: 5e7, stmts: s2(10e6, 3e6), dueDay: 15 });
    await giu(10, 13); const q2 = await ke(p); A.deepEqual(q2.tra, { an: 3, b: 10 }); A.equal(q2.thieu, 0);
    await the(p, 'an', 0); await the(p, 'b', 5, { limit: 1e7, stmts: sk(5, '2027-01-15', 0.5), dueDay: 15 }); await giu(5, 5.2);
    const w = await p.run(() => cardPlan().steps.map(x => x.kind + x.amount + x.why)); A.equal(w.length, 1); A.match(w[0], /^full5000000.*gồm 4\.800\.000 lấy từ tiền giữ cho chi tiêu/);
    await the(p, 'b', 0.4, { stmts: sk(0.4, '2027-01-15', 0.4), dueDay: 15 }); await giu(5, 7); const x = await p.run(() => { const P = cardPlan(); return [P.steps[0].kind, P.steps[0].why, P.list[0].full]; }); A.equal(x[0], 'full'); A.match(x[1], /^Trả đủ sao kê/); A.ok(x[2]);
  },
  'thứ tự trả: tiền được nhường phải trả phần quá hạn trước, thẻ vượt hạn mức không bị dồn thêm chi tiêu': async k => {
    const p = await k.open(); await vay(p, 0); const dat = async (need, co) => { await nganSach(p, need, 0); await tien(p, need + co); }, s = (b, due, m) => ({ stmts: [{ date: '2026-12-20', bal: b * M, due, min: m * M }], dueDay: 15 });
    await the(p, 'b', 4.2, Object.assign(s(4.2, '2026-12-26', 0.2), { apr: 35 })); await the(p, 'a', 10.5, Object.assign(s(10.5, '2027-01-15', 0.5), { apr: 25, limit: 2e7 })); await the(p, 'c', 2.1, Object.assign(s(2.1, '2027-01-15', 0.1), { apr: 20 }), { archived: true });
    await dat(10.5, 1); const r = await ke(p); A.deepEqual(r.tra, { b: 0.9, a: 10.5, c: 0.1 }, JSON.stringify(r)); /* thẻ a nhường 0,5 tr tiền rảnh cho phần quá hạn 35% của b, không cho c */
    A.deepEqual(r.buoc.filter(x => x === 'b:interest').length, 1);
    /* thẻ vượt hạn mức: hạn mức trống sau khi trả đủ chỉ 1 tr, đã dồn 1 tr ở bước tối thiểu thì không dồn thêm */
    await the(p, 'b', 0); await the(p, 'c', 0); await the(p, 'a', 5.5, Object.assign(s(1.5, '2027-01-15', 1), { limit: 5e6 })); await dat(5, 0);
    const q = await ke(p); A.equal(q.tra.a, 1, JSON.stringify(q)); A.equal(q.thieu, 0.5);
  },
  'quỹ thiếu qua nhiều kỳ: khoản nạp ghi trước cho kỳ sau chưa trừ vào đâu nên không che số thiếu': async k => {
    const p = await k.open(); const r = await p.run(() => {
      S.fundMoves.push({ id: 'm1', fundId: 'q', date: '2026-12-01', amount: 1e6, source: 'salary', deletedAt: null }, { id: 'm2', fundId: 'q', date: '2027-01-30', amount: 4e6, source: 'salary', deletedAt: null });
      S.settings.recurring = [{ id: 'a', name: 'a', kind: 'expense', amount: 1e6, day: 3, every: 'month', start: '2027-01-01', fundId: 'q', accountId: 'nh' }, { id: 'b', name: 'b', kind: 'expense', amount: 4e6, day: 5, every: 'month', start: '2027-02-01', fundId: 'q', accountId: 'nh' }];
      S.fundMoves[S.fundMoves.length - 1].date = '2027-02-10'; const base = fundBalance(S.funds ? S.funds.find(f => f.id === 'q') : fundById('q')), f = fundShortFn(); return [base, f('', '2027-01-24'), f('2027-01-25', '2027-02-24')]; });
    A.equal(r[1], 0, JSON.stringify(r)); A.equal(r[2], 5e6, JSON.stringify(r)); /* tháng 2 cần 5 tr, khoản nạp 4 tr mãi ngày 10/02 và vẫn phải lấy từ lương */
  },
  'quỹ thiếu: khoản nạp ghi trước sau ngày chi trong cùng kỳ không bị trừ hai lần': async k => {
    const p = await k.open(); await tien(p, 50); await nganSach(p, 0, 0); const r = await p.run(() => {
      S.settings.recurring = [{ id: 'a', name: 'a', kind: 'expense', amount: 5e6, day: 5, every: 'month', start: '2027-01-01', fundId: 'q', accountId: 'nh' }];
      const f = () => withHz(planLim(), () => { const s = fundShortFn()('', '2027-01-24'), m = metrics(); return [s, m.liquid - m.funds - s]; }); const a = f();
      S.fundMoves.push({ id: 'm9', fundId: 'q', date: '2027-01-10', amount: 5e6, source: 'salary', deletedAt: null }); return [a, f(), fundBalance(fundById('q'))]; });
    A.equal(r[0][1], r[1][1], JSON.stringify(r)); /* có ghi trước khoản nạp hay không thì tiền còn lại vẫn như nhau */
  },
  'thứ tự trả: thẻ đã quá hạn mà chưa nhập số tối thiểu cũng được chừa ước tính 5%': async k => {
    const p = await k.open(); await nganSach(p, 0, 0); await vay(p, 0); await tien(p, 1.5);
    await the(p, 'qa', 20, { apr: 45, stmts: sk(20, '2026-12-26', 0) }); await the(p, 'qb', 20, { apr: 20, stmts: sk(20, '2026-12-24', 0) });
    const r = await ke(p); A.deepEqual(r.tra, { qb: 1, qa: 0.5 }); A.equal(r.thieuMin, 0.5);
    await tien(p, 12); A.deepEqual((await ke(p)).tra, { qb: 1, qa: 11 });
  },
  'trả trước vay: trả hằng tháng chưa đủ lãi thì vẫn nói trả trước sẽ ra sao': async k => {
    const p = await k.open(); await vay(p, 100, { rate: 12, monthly: 0.8 * M }); const c = await so(p, 50 * M); A.ok(c.bad && c.ok); A.ok(c.monthsNow > 90 && c.monthsNow < 105, c.monthsNow + ' tháng');
    A.match(await man(p, 'debtplan'), /Trả trước ngay 50\.000\.000 thì hết nợ sau \d+ tháng/);
    const d = await so(p, 10 * M); A.ok(!d.ok); A.ok(d.min >= 20 * M && d.min < 21.5 * M, d.min); A.ok((await so(p, d.min)).ok); A.ok(!(await so(p, d.min - 1e5)).ok); await vay(p, 100, { rate: 12, monthly: 0.1 * M, feePct: 3 }); A.match(await man(p, 'debtplan'), /vẫn chưa đủ, cần khoảng 9\d\.\d00\.000 trở lên, cộng phí khoảng 2\.\d{3}\.000, thì nợ mới giảm/); await vay(p, 60, { rate: 12, monthly: 0.51 * M }); A.ok((await so(p, 10 * M)).ok); A.deepEqual(p.errs, []);
  },
  'ngày nhắc trả: bỏ qua cuối tuần và ngày lễ, hạn ngân hàng giữ nguyên': async k => {
    const p = await k.open(), by = d => p.run(d => payByDate(d), d);
    A.equal(await by('2027-01-05'), '2026-12-31'); /* 1/1 thứ Sáu, 2–3/1 cuối tuần, 4/1 là ngày làm việc thứ nhất */
    A.equal(await by('2027-02-10'), '2027-02-02'); /* Tết Đinh Mùi nghỉ 4/2 tới 10/2 */
    A.equal(await by('2027-02-12'), '2027-02-03'); A.equal(await by('2027-09-07'), '2027-09-01'); /* 11/2 và 1/9/2027 vẫn làm việc */
    A.equal(await by('2027-04-19'), '2027-04-14'); /* Giỗ Tổ 16/4/2027 thứ Sáu */
    A.equal(await by('2027-05-05'), '2027-04-29'); /* 30/4 thứ Sáu, 1/5 thứ Bảy nên nghỉ bù thứ Hai 3/5 */
    A.equal(await by('2027-07-28'), '2027-07-23'); A.equal(await by('2027-11-25'), '2027-11-22'); A.equal(await by('2027-03-18'), '2027-03-16');
    A.equal(await p.run(() => { const a = S.accounts.find(x => x.id === 'the'); return dueOf(a.card, '2027-01-20'); }), '2027-02-05');
  },
  'ngày nhắc trả: hạn rơi vào Tết thì Trang chủ nhắc từ trước Tết, có ghi hạn ngân hàng': async k => {
    const p = await k.open({ now: '2027-01-31T05:00:00Z' }); await the(p, 'b', 20, { dueDay: 10, stmts: sk(20, '2027-02-10', 1, '2027-01-20') });
    const t = await p.run(() => homeDueNotice()); A.match(t, /nên trả chậm nhất 02\/02/); A.match(t, /hạn ngân hàng 10\/02/);
    A.match(await p.run(() => recurringEvent(S.accounts.find(x => x.id === 'b'))), /DTSTART:20270202T090000/); A.match(await p.run(() => periodEvent(S.accounts.find(x => x.id === 'b'))), /TRIGGER:-P8D/);
  },
};
