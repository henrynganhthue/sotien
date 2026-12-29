/* Bản 2.48 phần hai: nút Không thường xuyên thay cho Thiết yếu / Linh hoạt ở màn ghi. Số giả */
const A = require('assert'), M = 1e6, { nen7, chinh, chu } = require('./dot7.js').dung;
/* 6 kỳ đã xong, mỗi kỳ Ăn 5 tr (Thiết yếu), Nhậu 2 tr (Linh hoạt). them: khoản thêm [id, hạng mục, triệu, tháng, phần khác] */
const nen9 = async (p, them) => { await nen7(p); await p.run(them => {
  const M = 1e6, n = new Date().toISOString(), T = (id, c, a, d, x) => Object.assign({ id, type: 'expense', amount: a * M, date: d, accountId: 'nh', categoryId: c, note: '', createdAt: n, updatedAt: n, synced: 1 }, x || {});
  S.transactions = S.transactions.filter(t => t.type !== 'expense'); S.categories.forEach(c => { if (c.kind === 'expense') c.archived = true; });
  [['an', 'Ăn uống', 'TY', 'TX'], ['nhau', 'Nhậu', 'LH', 'TX'], ['ao', 'Quần áo', 'LH', 'KTX']].forEach(z => S.categories.push({ id: z[0], name: z[1], kind: 'expense', need: z[2], freq: z[3], v2: true, archived: false, icon: '', group: '', parentId: null }));
  for (let i = 4; i <= 12; i++) { const m = '2026-' + String(i).padStart(2, '0'); S.transactions.push(T('a' + i, 'an', 5, m + '-15'), T('n' + i, 'nhau', 2, m + '-16')); }
  them.forEach(x => S.transactions.push(T(x[0], x[1], x[2], x[3] + '-17', x[4]))); render();
}, them || []); };
const that = p => p.run(() => { const u = realSpend(); return { n: u.n, t: u.TY + u.LH, r: u.rare, k: u.kind }; });
const quanAo = [5, 6, 7, 8, 9, 10, 11, 12].map(i => ['q' + i, 'ao', 1, '2026-' + String(i).padStart(2, '0')]);

module.exports = {
  'không thường xuyên: khoản có dấu không vào mức mỗi kỳ, gom thành số trung bình, bật thì cộng vào': async k => {
    const p = await k.open(); await nen9(p); const a = await that(p); A.equal(a.n, 6); A.equal(a.t, 7 * M); A.equal(a.r, 0);
    /* dấu bấm tay ở 4 trên 6 kỳ: trước đây mức ở giữa tăng lên 8 tr */
    await nen9(p, [7, 8, 9, 10].map(i => ['k' + i, 'nhau', 1.5, '2026-' + String(i).padStart(2, '0'), { freq: 'KTX' }])); let b = await that(p); A.equal(b.t, 7 * M); A.equal(b.r, 0.75 * M); /* 6 tr chia 8 kỳ đã xong */
    await p.run(() => { S.settings.forecast.rareOn = true; }); b = await that(p); A.equal(b.t, 7.75 * M); A.deepEqual(p.errs, []);
  },
  'không thường xuyên: theo hạng mục cũng tính, tự tắt dấu thì tính mỗi kỳ, lựa chọn ở Dự báo luôn thắng': async k => {
    const p = await k.open(); await nen9(p, quanAo); let b = await that(p); A.equal(b.t, 7 * M); A.equal(b.r, 1 * M);
    await nen9(p, quanAo.map(x => x.concat({ freq: 'TX' }))); b = await that(p); A.equal(b.t, 8 * M); A.equal(b.r, 0);
    await nen9(p, quanAo); await p.run(l => { S.settings.forecast.keepTx = l; }, quanAo.map(x => x[0])); b = await that(p); A.equal(b.t, 8 * M); A.equal(b.r, 0); await p.run(() => { S.settings.forecast.keepTx = []; });
    /* khoản lớn app tự đoán là bất thường, nhưng người dùng tắt dấu */
    await nen9(p, [['to', 'nhau', 9, '2026-09']]); A.equal((await that(p)).k.to, 'r'); await nen9(p, [['to', 'nhau', 9, '2026-09', { freq: 'TX' }]]); A.equal((await that(p)).k.to, undefined);
  },
  'không thường xuyên: đã tính ở khoản chi lớn, đã khai sẽ thay đổi, trả từ quỹ thì không tính hai lần': async k => {
    const p = await k.open(); await nen9(p, quanAo); await p.run(() => { S.settings.forecast.bigs = [{ id: 'b', name: 'Quần áo', amount: 6e6, ym: '2027-06', every: 1 }]; }); let b = await that(p); A.equal(b.t, 7 * M); A.equal(b.r, 0); A.equal(b.k.q9, 'd');
    await p.run(() => { S.settings.forecast.bigs = []; S.settings.forecast.changes = [{ id: 'x', name: 'Bớt quần áo', before: 1e6, after: 0, ym: '2030-01', cat: 'ao' }]; }); b = await that(p); A.equal(b.t, 8 * M); A.equal(b.r, 0);
    await nen9(p, quanAo.map(x => x.concat({ fundId: 'q' }))); await p.run(() => { S.settings.forecast.changes = []; }); b = await that(p); A.equal(b.t, 7 * M); A.equal(b.r, 0);
  },
  'không thường xuyên: khoản đóng một năm một lần chia cho 12 kỳ, không phải 6': async k => {
    const p = await k.open(); const cu = ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03'].map((m, i) => ['z' + i, 'an', 5, m]);
    for (const m of ['2026-10', '2026-04']) { await nen9(p, cu.concat([['bh', 'ao', 12, m]])); const b = await that(p); A.equal(b.n, 6); A.equal(b.t, 7 * M, m); A.equal(b.r, 1 * M, m); }
    await p.run(() => fcRealPick()); const c = await p.evaluate(() => document.querySelector('.modal').innerText); A.match(c, /1 khoản, chia đều 12 kỳ/); A.match(c, /Quần áo[\s\S]*Lâu lâu mới có/); A.deepEqual(p.errs, []);
  },
  'màn ghi: nút Không thường xuyên thay cho Thiết yếu, Linh hoạt; sáng theo hạng mục, bấm để đổi riêng': async k => {
    const p = await k.open(); await nen9(p); const mo = c => p.run(c => { openEntry(null, { type: 'expense' }); E.categoryId = c; E.accountId = 'nh'; E.amount = 200000; renderEntry(); }, c), nut = () => p.run(() => { const b = document.querySelector('#entry [data-act="e-freq"]'); return b.textContent + '|' + b.getAttribute('aria-pressed'); });
    const luu = async () => { await p.click('#entry [data-act="e-save"]'); await p.waitForFunction(() => !document.querySelector('#entry')); return p.run(() => { const t = S.transactions.find(t => t.amount === 200000); t.amount = 1; return { need: t.need, freq: t.freq, n: txNeed(t), c: t.categoryId }; }); };
    await mo('nhau'); A.equal(await p.run(() => document.querySelectorAll('#entry [data-act="e-need"]').length), 0); A.equal(await nut(), 'Không thường xuyên|false'); await p.click('#entry [data-act="e-freq"]'); A.equal(await nut(), '✓ Không thường xuyên|true'); A.deepEqual(await luu(), { need: null, freq: 'KTX', n: 'LH', c: 'nhau' });
    await mo('ao'); A.equal(await nut(), '✓ Không thường xuyên|true'); await p.click('#entry [data-act="e-freq"]'); A.equal(await nut(), 'Không thường xuyên|false'); A.deepEqual(await luu(), { need: null, freq: 'TX', n: 'LH', c: 'ao' });
    await mo('ao'); await p.click('#entry [data-act="e-freq"]'); await p.click('#entry [data-act="e-freq"]'); A.deepEqual(await luu(), { need: null, freq: null, n: 'LH', c: 'ao' }); A.deepEqual(p.errs, []);
  },
  'khoản cũ từng đổi nhóm: sửa khoản không làm mất nhóm cũ, có nhắc; danh sách đưa về được từng khoản và tất cả': async k => {
    const p = await k.open(); await nen9(p, [['c1', 'nhau', 1, '2026-12', { need: 'TY' }], ['c2', 'an', 2, '2026-12', { need: 'LH' }], ['c3', 'an', 3, '2026-12', { need: 'TY' }], ['c4', 'an', 4, '2026-12', { need: 'LH' }]]);
    A.deepEqual(await p.run(() => needOld().map(t => t.id)), ['c1', 'c2', 'c4']);
    await p.run(() => openEntry(S.transactions.find(t => t.id === 'c1'))); A.match(await p.evaluate(() => document.querySelector('#entry').innerText), /từng được đổi sang Thiết yếu, còn hạng mục thuộc Linh hoạt/);
    await p.click('#entry [data-act="e-save"]'); await p.waitForFunction(() => !document.querySelector('#entry')); A.equal(await p.run(() => S.transactions.find(t => t.id === 'c1').need), 'TY');
    await p.run(() => { UI.tab = 'more'; UI.sub = 'categories'; UI.cattab = 'expense'; render(); }); A.match(await chu(p), /3 khoản khác nhóm với hạng mục/); await p.click('[data-sub="needold"]'); A.match(await chu(p), /Đang tính vào Thiết yếu/);
    const tong = () => p.run(() => S.transactions.reduce((s, t) => s + t.amount, 0)), t0 = await tong();
    await p.click('[data-act="need-back"][data-id="c1"]'); await p.waitForFunction(() => /Đưa cả 2 khoản/.test(document.querySelector('#app').innerText)); await p.click('[data-act="need-all"]'); await p.click('#layers .btn.primary'); await p.waitForFunction(() => /Không còn khoản nào/.test(document.querySelector('#app').innerText));
    A.match(await chu(p), /Không còn khoản nào/); A.equal(await tong(), t0); A.deepEqual(await p.run(() => S.transactions.filter(t => /^c\d/.test(t.id)).sort((a, b) => a.id < b.id ? -1 : 1).map(t => [t.need || '', t.synced])), [['', 0], ['', 0], ['TY', 1], ['', 0]]);
    /* còn nguyên sau khi mở lại */
    A.deepEqual(await p.run(() => DBX.getAll('transactions').then(l => l.filter(t => /^c[124]$/.test(t.id)).map(t => t.need))), [null, null, null]); A.deepEqual(p.errs, []);
  },
  'nghỉ hưu, hạng mục: phần giảm tràn sang nhóm kia cũng được nhắc': async k => {
    const p = await k.open(); await nen9(p); await p.run(() => { S.settings.budget = Object.assign({}, S.settings.budget, { need: 16e6, flex: 8e6, items: { an: 20e6, nhau: 4e6 } }); S.settings.forecast.changes = [{ id: 'x', name: 'Hết khoản A', before: 20e6, after: 0, ym: '2030-01', cat: 'an' }]; });
    const xem = g => p.run(g => { UI.tab = 'more'; UI.sub = 'pengrp'; UI.penG = g; render(); return document.querySelector('#app').innerText; }, g); A.match(await xem('need'), /Hết khoản A 16 tr/); A.match(await xem('flex'), /Hết khoản A 4 tr/); A.deepEqual(p.errs, []);
  },
};
