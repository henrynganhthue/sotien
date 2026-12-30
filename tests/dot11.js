/* Bản 2.49.1: nút ghim không vừa hàng đầu thì xuống hàng thứ hai. Số giả */
const A = require('assert');
/* Ghim n hạng mục chi đầu tiên, ghi vài khoản vào 3 hạng mục cuối để có mục hay dùng, rồi mở màn ghi */
const mo = (p, n, dung = true) => p.run(([n, dung]) => {
  const l = S.categories.filter(c => c.kind === 'expense' && c.parentId && catLive(c.id)), cuoi = l.slice(-3);
  S.settings.quick = l.slice(0, n).map(c => ({ id: 'g' + c.id, icon: '🍜', label: c.name, categoryId: c.id, amount: 0, accountId: null }));
  if (dung) cuoi.forEach((c, i) => S.transactions.push({ id: 'd' + i, type: 'expense', amount: 1e5, date: addDays(todayStr(), -2), accountId: 'nh', categoryId: c.id, note: '', createdAt: nowIso(), deletedAt: null }));
  sortTx(); render(); openEntry(); }, [n, dung]);
const hang = p => p.run(() => [...document.querySelectorAll('#entry .epins')].map(r => ({ w: r.clientWidth, sw: r.scrollWidth, x: r.scrollLeft, id: [...r.children].map(b => b.dataset.id), thay: [...r.children].filter(b => b.getBoundingClientRect().right <= r.getBoundingClientRect().right + 1).map(b => b.dataset.id) })));
const ghim = p => p.run(() => livePins().map(x => x.id)), dung = p => p.run(() => entryTop().map(x => x.id));

module.exports = {
  'nút ghim: ít thì một hàng, hàng hai vẫn là mục hay dùng': async k => {
    const p = await k.open(); await mo(p, 2); const h = await hang(p); A.equal(h.length, 2); A.deepEqual(h[0].id, await ghim(p)); A.deepEqual(h[1].id, await dung(p)); A.equal(h[1].id.length, 3); A.deepEqual(p.errs, []);
  },
  'nút ghim: không vừa hàng đầu thì xuống hàng hai, đứng trước mục hay dùng': async k => {
    const p = await k.open(); await mo(p, 5); const h = await hang(p), g = await ghim(p); A.equal(h.length, 2); A.ok(h[0].sw <= h[0].w, 'hàng đầu không bị cắt');
    A.deepEqual(h[0].id.concat(h[1].id), g.concat(await dung(p))); A.ok(h[1].id[0].startsWith('g')); A.ok(h[1].thay.includes(h[1].id[0])); A.deepEqual(p.errs, []);
  },
  'nút ghim: 10 nút chia hai hàng, kéo hàng hai rồi chọn thì giữ chỗ, chọn đúng hạng mục': async k => {
    const p = await k.open(); await mo(p, 10, false); let h = await hang(p); A.equal(h.length, 2); A.deepEqual(h[0].id.concat(h[1].id), await ghim(p)); A.ok(Math.abs(h[0].sw - h[1].sw) < 200, h[0].sw + ' ' + h[1].sw);
    await p.run(() => { document.querySelector('#entry .etop').scrollLeft = 90; }); const id = h[1].id[2], truoc = h.map(x => x.id);
    await p.run(id => document.querySelector('#entry [data-id="' + id + '"]').click(), id); h = await hang(p);
    A.equal('g' + await p.run(() => E.categoryId), id); A.equal(h[1].x, 90); A.deepEqual(h.map(x => x.id), truoc); A.equal(await p.run(() => document.querySelectorAll('#entry .epins button.on').length), 1); A.deepEqual(p.errs, []);
  },
  'nút ghim: khoản thu và khoản đang sửa không có hàng nút': async k => {
    const p = await k.open(); await mo(p, 5); await p.run(() => { E.type = 'income'; renderEntry(); }); A.equal((await hang(p)).length, 0); await p.run(() => openEntry(S.transactions.find(t => t.type === 'expense'))); A.equal((await hang(p)).length, 0); A.deepEqual(p.errs, []);
  }
};
