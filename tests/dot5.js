/* Đợt 5: giao diện. Chỉ dùng số giả */
const A = require('assert'), M = 1e6;
const the = (p, id, no, card, x) => p.run(([id, no, card, x]) => { S.accounts = S.accounts.filter(a => a.id !== id).concat([Object.assign({ id, type: 'credit', name: id, icon: '💳', openingBalance: -no * 1e6, inTotal: true, archived: false, sortOrder: 5, createdAt: '2026-06-01T00:00:00.000Z', card: Object.assign({ stmtDay: 20, dueDay: 5, apr: 30, since: '2026-05-01', limit: 100e6 }, card) }, x)]); render(); }, [id, no, card || {}, x || {}]);
const tien = (p, tr) => p.run(tr => { const a = S.accounts.find(x => x.id === 'nh'); a.openingBalance += tr * 1e6 - balances().nh; render(); }, tr);
/* Khoản chi thuộc nhóm TY hoặc LH */
const chi = (p, id, amount, n) => p.run(([id, amount, n]) => { const c = S.categories.find(c => c.kind === 'expense' && txNeed({ type: 'expense', categoryId: c.id }) === n); S.transactions.push({ id, type: 'expense', amount, date: '2026-12-27', accountId: 'nh', categoryId: c.id, createdAt: '2026-12-27T03:00:00.000Z', deletedAt: null, synced: 1 }); sortTx(); render(); }, [id, amount, n]);
const man = (p, tab, sub) => p.run(([t, s]) => { UI.tab = t; UI.sub = s || null; render(); return document.querySelector('#app').innerText.replace(/\s+/g, ' '); }, [tab, sub]);
const khung = p => p.run(() => { UI.tab = 'home'; UI.sub = null; render(); return Array.from(document.querySelectorAll('#app .notice, #app .fgap')).map(x => x.innerText.replace(/\s+/g, ' ')); });
const thieu = async k => { const p = await k.open(); await the(p, 'Xanh', 11); await the(p, 'Đỏ', 6, { stmtDay: 10, dueDay: 30 }); await chi(p, 'x1', 880000, 'TY'); await chi(p, 'x2', 7.5 * M, 'LH'); await tien(p, 6); return p; };

module.exports = {
  'lời khuyên: không bảo bớt Thiết yếu nhiều hơn số còn lại': async k => {
    const p = await thieu(k), q = await p.run(() => { const st = budgetStatus(), q = flexReal(st); return { more: q.more, con: st.cap.need - st.need }; });
    A.ok(q.more > 0 && q.more <= q.con, 'bớt ' + q.more + ', còn ' + q.con); const t = await man(p, 'home'); A.doesNotMatch(t, /bớt 24,2/); A.match(t, /Thiết yếu còn 24,1 tr/); A.deepEqual(p.errs, []);
  },
  'lời khuyên: còn bớt được thì ghi đúng số cần bớt': async k => {
    const p = await k.open(); await the(p, 'Xanh', 11, { dueDay: 1 }); await tien(p, 25); const q = await p.run(() => { const st = budgetStatus(), g = payGap(), q = flexReal(st, g); return { more: q.more, all: q.all, max: g.max, plan: g.plan, bot: q.cut }; });
    A.ok(q.more > 0 && q.more < 25 * M && !q.all, JSON.stringify(q)); A.ok(Math.abs(q.plan - q.max - q.bot) < 1e5); A.match(await man(p, 'home'), /Thiết yếu cũng cần bớt/);
  },
  'cảnh báo thiếu tiền: nói còn thiếu bao nhiêu khi không chi gì, và quỹ nào dùng được': async k => {
    const p = await thieu(k); /* có 6, thẻ 17, vay 4 (quá hạn 05/12 và kỳ 05/01): thiếu 15 */ const a = (await khung(p))[0]; A.match(a, /không chi gì thì vẫn thiếu 15 tr/); A.match(a, /không quỹ nào có phần thừa/i);
    await p.run(() => { S.funds.push({ id: 'kc', name: 'Quỹ khẩn cấp', kind: 'emergency', target: 0, sortOrder: 0, archived: false, accountId: null }); S.fundMoves.push({ id: 'm1', fundId: 'kc', amount: 3e6, date: '2026-12-01', source: 'manual', note: '', createdAt: '2026-12-01T00:00:00.000Z', deletedAt: null }); }); await tien(p, 9);
    const b = (await khung(p))[0]; A.match(b, /quỹ khẩn cấp \(đang có 3 tr, lấy hết vẫn thiếu 12 tr\)/);
    await tien(p, 20.96); A.match((await khung(p))[0], /đang có 3 tr, lấy hết vẫn thiếu một ít\)/);
    await p.run(() => { S.funds.push({ id: 'du', name: 'Quỹ dư', kind: 'sinking', target: 1, sortOrder: 1, archived: false, accountId: null }); const g = fundNeeds; fundNeeds = f => f.id === 'du' ? { extra: Math.round(payGap().rest) - 40000 } : g(f); }); const c = (await khung(p))[0]; A.match(c, /Quỹ dư đang thừa 3 tr, có thể rút phần này trước\. Rút hết vẫn thiếu một ít, dưới 100\.000 đ/); A.doesNotMatch(c, /khẩn cấp/);
  },
  'cảnh báo thiếu tiền: không chi gì thì vừa đủ thì không báo còn thiếu': async k => {
    const p = await thieu(k); await tien(p, 21.05); const a = (await khung(p))[0]; A.match(a, /gần như không chi gì thì mới vừa đủ/); A.doesNotMatch(a, /vẫn thiếu/);
  },
  'cảnh báo thiếu tiền: có thẻ quá hạn thì ghi luôn cách ưu tiên': async k => {
    const p = await thieu(k); await the(p, 'Cam', 2, { stmtDay: 1, dueDay: 20 }); const a = (await khung(p))[0]; A.match(a, /Không đủ tiền/); A.match(a, /trả đủ mức tối thiểu của các thẻ, rồi ưu tiên thẻ Cam đang quá hạn 2 tr/);
  },
  'cảnh báo thiếu tiền: kể đủ các quỹ có phần thừa': async k => {
    const p = await thieu(k); await tien(p, 18); await p.run(() => { fundNeeds = f => ({ extra: { q: 2e6, b: 1.5e6 }[f.id] || 0 }); S.funds.push({ id: 'b', name: 'Quỹ B', kind: 'sinking', target: 0, sortOrder: 2, archived: false, accountId: null }); });
    const a = (await khung(p))[0]; A.match(a, /vẫn thiếu 3 tr/); A.match(a, /Quỹ thử đang thừa 2 tr, Quỹ B đang thừa 1,5 tr/); A.doesNotMatch(a, /còn thiếu/i);
  },
  'lời khuyên: phần giữ thêm cho Thiết yếu không tính là phần phải bớt': async k => {
    const p = await k.open(); const r = await p.run(() => { const st = budgetStatus(); st.flexLeft = 0; st.need = st.cap.need - 1e6; const f = max => { const q = flexReal(st, { lv: 1, plan: 3e6, max }); return [q.more, q.all]; }; const o = [f(2.5e6), f(0.4e6), f(0)]; st.need = st.cap.need - 1.05e6; o.push(f(0.4e6)); st.need = st.cap.need - 2e6; st.flexLeft = 1.95e6; o.push(f(0.4e6)); return o; }); A.deepEqual(r, [[0, false], [600000, false], [1e6, true], [650000, false], [650000, false]]);
  },
  'không có thưởng mà hết tiền trước ngày lương thì nói cả hai chỗ thiếu': async k => {
    const p = await k.open(); const t = await p.run(() => flexReal(budgetStatus(), { lv: 0, plan: 39e6, max: 39e6, bonus: [{ n: 'thưởng Tết', amt: 30e6, d: '2027-01-20' }], no: { lv: 2, cash: true, short: 0.91e6, later: 1e6, plan: 39e6, max: 0 } }).no); A.match(t, /hết tiền trước ngày lương, thiếu 1 tr; kỳ sau thiếu thêm 1 tr tiền thẻ/);
    A.match(await p.run(() => flexReal(budgetStatus(), { lv: 2, cash: true, short: 0.2e6, later: 0.1e6, plan: 39e6, max: 0, bonus: [{ n: 'thưởng Tết', amt: 30e6, d: '2027-01-20' }], no: { lv: 2, cash: true, short: 1.2e6, later: 0.3e6, plan: 39e6, max: 0 } }).no), /thiếu 1,2 tr; kỳ sau thiếu thêm 0,3 tr/);
    const n = await p.run(() => flexReal(budgetStatus(), { lv: 2, cash: true, short: 0.5e6, later: 0, plan: 39e6, max: 0, bonus: [{ n: 'thưởng Tết', amt: 30e6, d: '2027-01-20' }], no: { lv: 2, cash: true, short: 0.55e6, later: 0, plan: 39e6, max: 0 } }).no); A.match(n, /Nếu không có thưởng, thiếu thêm một ít/); A.doesNotMatch(n, /thiếu 0|tiền thẻ/);
  },
  'Dự báo: thẻ vừa có phần quá hạn vừa có phần chưa tới hạn thì ghi riêng từng hạn, không lẫn ngày': async k => {
    const p = await k.open(); await tien(p, 200); await the(p, 'Xanh', 4, { stmtDay: 28, dueDay: 23 }); await p.run(() => { cardLots(); UI.tab = 'more'; UI.sub = 'forecast'; render(); const r = FCV.F.pts[0], a = accById('Xanh'); r.cardL = [{ a, amt: 4e6, by: '2026-12-28', due: '2026-12-20', hot: true, ex: 1 }, { a, amt: 2e6, by: '2027-01-18', due: '2027-01-20', ex: 1 }, { a, amt: 3e6, by: '2027-01-02', due: '2027-01-05', ex: 1 }]; r.cardPay = 9e6; });
    const t = await p.run(() => fcRead(FCV.F, 0)); A.match(t, /Xanh, đã quá hạn 4 tr, nên trả ngay, hạn ngân hàng 20\/12/); A.match(t, /Xanh 2 tr, nên trả chậm nhất 18\/01, hạn ngân hàng 20\/01/); A.match(t, /Xanh 3 tr, nên trả chậm nhất 31\/12, hạn ngân hàng 05\/01/);
  },
  'thẻ quá hạn: màn thẻ, Dự báo và Kế hoạch trả nợ đều ghi hạn ngân hàng và trả ngay': async k => {
    const p = await k.open(); await tien(p, 200); await the(p, 'Xanh', 5, { stmtDay: 1, dueDay: 20 }); await p.run(() => { UI.cardId = 'Xanh'; });
    A.match(await man(p, 'more', 'card'), /Nên trả Ngay hôm nay Hạn ngân hàng 20\/12\/2026/); A.match(await man(p, 'more', 'forecast'), /nên trả ngay, hạn ngân hàng 20\/12/); A.match(await man(p, 'more', 'debtplan'), /đang bị tính lãi, hạn ngân hàng 20\/12/); A.deepEqual(p.errs, []);
  },
  'Trang chủ: chỉ mở một cảnh báo, chạm mới thấy các việc còn lại': async k => {
    const p = await thieu(k); await p.run(() => { S.transactions.find(t => t.id === 'l6').splitDone = false; }); const a = await khung(p); A.equal(a.length, 1, a.join(' | ')); A.match(a[0], /Không đủ tiền/);
    const d = await p.evaluate(() => document.querySelector('.nmore').innerText); A.match(d, /Còn \d+ việc/); A.match(d, /thẻ Đỏ hạn 30\/12, 6 tr/); A.match(d, /chia lương/); const n = Number(d.match(/Còn (\d+)/)[1]);
    await p.click('.nmore'); const b = await p.evaluate(() => Array.from(document.querySelectorAll('#app .notice, #app .fgap')).map(x => x.innerText)); A.equal(b.length, n + 1); A.ok(b.some(x => /Lương 45/.test(x)) && b.some(x => /Đỏ/.test(x))); await p.click('.nmore'); A.equal((await khung(p)).length, 1); A.deepEqual(p.errs, []);
  },
  'Trang chủ: không có việc gì thì không hiện dòng gom': async k => {
    const p = await k.open(); await tien(p, 200); await p.run(() => { S.settings.plans = { seen: cycleAt().from }; const c = cycleAt(addDays(cycleAt().from, -1)); S.settings.closings = { [c.from]: closeSnap(c) }; S.settings.backupSnooze = '2027-02-01'; render(); }); A.deepEqual(await khung(p), []); A.equal(await p.locator('.nmore').count(), 0);
  },
  'Trang chủ: thẻ quá hạn đứng trước, chỉ sau thiếu tiền trả nợ': async k => {
    const p = await k.open(); await tien(p, 200); await the(p, 'Xanh', 5, { stmtDay: 1, dueDay: 20 }); const a = await khung(p); A.equal(a.length, 1); A.match(a[0], /Thẻ Xanh quá hạn 8 ngày, nên trả ngay, hạn ngân hàng 20\/12/);
  },
  'Trang chủ: quỹ đã bấm Đã xem thì không tính là việc, vẫn mở lại được': async k => {
    const p = await k.open(); await tien(p, 200); await p.run(() => { S.fundMoves.push({ id: 'am', fundId: 'q', amount: -5e6, date: '2026-12-01', source: 'manual', note: '', createdAt: '2026-12-01T00:00:00.000Z', deletedAt: null }); render(); });
    const ten = () => p.run(() => homeNotes(budgetStatus()).map(x => x.n)); A.ok((await ten()).includes('1 quỹ cần xử lý')); await p.run(() => fundSeenSet('q', true)); A.ok(!(await ten()).some(x => /quỹ/.test(x))); const t = await man(p, 'home'); A.match(t, /Đã ẩn 1 quỹ/); A.equal(await p.locator('.fgap').count(), 1);
  },
  'ngày trả thẻ: chỗ nào cũng ghi cả ngày nên trả và hạn ngân hàng': async k => {
    const p = await k.open(); await the(p, 'Xanh', 11); await tien(p, 100); const m = /nên trả chậm nhất 31\/12, hạn ngân hàng 05\/01/i;
    for (const [t, s] of [['home'], ['more'], ['more', 'cards']]) A.match(await man(p, t, s), m, t + ' ' + s); await p.run(() => { UI.cardId = 'Xanh'; }); A.match(await man(p, 'more', 'card'), /Nên trả chậm nhất 31\/12\/2026 Hạn ngân hàng 05\/01\/2027/);
    A.match(await p.run(() => fcRead(FCV ? FCV.F : (UI.sub = 'forecast', render(), FCV.F), 0)), m); A.match(await p.run(() => cardPlan().steps.map(x => x.why).join()), m);
  },
  'ngày trả thẻ: đúng câu khi tới hạn, sát hạn và quá hạn': async k => {
    const p = await k.open(); A.deepEqual(await p.run(() => ['2026-12-27', '2026-12-28', '2026-12-29', '2027-01-05'].map(dueTxt)), ['quá hạn 1 ngày, nên trả ngay, hạn ngân hàng 27/12', 'phải trả hôm nay, đúng hạn ngân hàng', 'nên trả hôm nay, hạn ngân hàng 29/12', 'nên trả chậm nhất 31/12, hạn ngân hàng 05/01']);
  },
  'màn thẻ: có tổng nợ, kể cả thẻ đã ẩn, và số phải trả kỳ này': async k => {
    const p = await k.open(); await the(p, 'Xanh', 11); await the(p, 'Cũ', 2, {}, { archived: true }); await p.run(() => { S.transactions.push({ id: 'm', type: 'expense', amount: 4e6, date: '2026-12-26', accountId: 'Xanh', categoryId: null, createdAt: '2026-12-26T03:00:00.000Z', deletedAt: null }); sortTx(); });
    const t = await man(p, 'more', 'cards'); A.match(t, /Tổng nợ thẻ 17\.000\.000 Phải trả kỳ này 13\.000\.000/); A.match(t, /Còn 4\.000\.000 chưa tới hạn/);
  },
  'Dự báo: số thiếu chỉ giải thích một lần, phần trả nợ gấp lại': async k => {
    const p = await thieu(k); await man(p, 'more', 'forecast'); const o = await p.evaluate(() => { const d = document.querySelector('.fcdf'); return { mo: d.open, t: d.textContent, dau: document.querySelector('#fc-read').innerText }; });
    A.equal(o.mo, false); A.doesNotMatch(o.dau, /= Thiếu tiền/); A.match(o.t, /= Thiếu tiền/); A.doesNotMatch(o.t.slice(o.t.indexOf('= Thiếu tiền')), /−\d/); /* chữ đã ghi Thiếu thì số không có dấu trừ */
    await p.run(() => { UI.fcHl = 'must'; render(); }); A.equal(await p.evaluate(() => document.querySelector('.fcdf').open), true);
  },
  'chữ giải thích dài: gấp lại mà không mất chữ nào, mở rồi vẽ lại thì vẫn mở': async k => {
    const p = await k.open(); for (const s of ['recurring', 'budget', 'cards', 'net', 'funds', 'debtplan']) {
      const o = await p.run(s => { UI.tab = 'more'; UI.sub = s; const g = foldHints; foldHints = () => {}; render(); const c = () => Array.from(document.querySelectorAll('#app .hint')).map(x => x.textContent).join('').replace(/\s+/g, ''); const a = c(); foldHints = g; render(); return { a, b: c(), n: document.querySelectorAll('.hmore').length }; }, s); A.equal(o.b, o.a, s); if (s === 'recurring') A.ok(o.n > 0); }
    await man(p, 'more', 'recurring'); await p.click('.hmore summary'); await p.waitForTimeout(50); await p.run(() => render()); A.equal(await p.evaluate(() => document.querySelector('.hmore').open), true); A.equal(await p.innerText('.hmore summary'), 'Thu gọn'); await p.click('.hmore summary'); await p.waitForTimeout(50); A.equal(await p.innerText('.hmore summary'), 'Xem thêm'); A.deepEqual(p.errs, []);
  },
  'Báo cáo: gọi là Chênh lệch thu chi': async k => { const p = await k.open(), t = await man(p, 'reports'); A.match(t, /Chênh lệch thu chi/); A.doesNotMatch(t, /Còn lại ›/); await p.click('.k-rem'); A.match(await p.evaluate(() => document.querySelector('.drill-h').innerText), /Chênh lệch thu chi/); },
  'màn Khác: đủ 18 mục, không trùng': async k => { const p = await k.open(); await man(p, 'more'); const l = await p.evaluate(() => Array.from(document.querySelectorAll('.menu .row')).map(x => x.dataset.sub)); A.equal(l.length, 18); A.equal(new Set(l).size, 18); },
  'chữ xám đủ đậm trên mọi nền, cả hai chế độ sáng tối': async k => {
    const p = await k.open(); for (const colorScheme of ['light', 'dark']) { await p.emulateMedia({ colorScheme }); const r = await p.evaluate(() => { const g = getComputedStyle(document.documentElement), L = v => { const c = g.getPropertyValue(v).trim().slice(1).match(/../g).map(x => parseInt(x, 16) / 255).map(x => x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }, a = L('--ink3'); return ['--bg', '--surface', '--surface2'].map(v => { const b = L(v); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }); }); r.forEach(x => A.ok(x >= 4.5, colorScheme + ' ' + r)); }
  },
  'nút trong các màn cao ít nhất 40px': async k => {
    const p = await thieu(k); for (const s of ['home', 'cards', 'categories', 'forecast', 'debtplan', 'recurring', 'history', 'reports']) { const tab = /home|history|reports/.test(s) ? s : 'more'; await man(p, tab, tab === s ? null : s); const l = await p.evaluate(() => Array.from(document.querySelectorAll('#app button,#app summary')).filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height < 39.5; }).map(b => b.className + ' ' + b.dataset.act + ' ' + b.getBoundingClientRect().height)); A.deepEqual(l, [], s); }
  },
  'cân tài sản và nợ: ghi phần trăm hai bên, không còn kim': async k => { const p = await thieu(k); await man(p, 'more', 'net'); const t = await p.evaluate(() => document.querySelector('.ntg').textContent); A.match(t, /Tài sản 1\d%/); A.match(t, /Nợ 8\d%/); A.equal(await p.locator('.ntg path[stroke="var(--ink)"]').count(), 0); }
};
