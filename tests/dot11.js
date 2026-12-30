/* Bản 2.49.1: 6 nút ghi nhanh xếp hai hàng, không phải kéo ngang. Số giả */
const A = require('assert');
/* Ghim n hạng mục chi đầu tiên, ghi vài khoản vào 7 hạng mục cuối để có mục hay dùng, rồi mở màn ghi */
const mo = (p, n, dung = true) => p.run(([n, dung]) => {
  const l = S.categories.filter(c => c.kind === 'expense' && c.parentId && catLive(c.id)), cuoi = l.slice(-7);
  S.settings.quick = l.slice(0, n).map(c => ({ id: 'g' + c.id, icon: '🍜', label: c.name, categoryId: c.id, amount: 0, accountId: null }));
  if (dung) cuoi.forEach((c, i) => S.transactions.push({ id: 'd' + i, type: 'expense', amount: 1e5, date: addDays(todayStr(), -2), accountId: 'nh', categoryId: c.id, note: '', createdAt: nowIso(), deletedAt: null }));
  sortTx(); render(); openEntry(); }, [n, dung]);
/* tran: phần bị cắt trong hàng nút hoặc trong từng nút; hang: số hàng */
const xem = p => p.run(() => { const r = document.querySelector('#entry .epins'); if (!r) return null; const b = [...r.children], k = r.getBoundingClientRect();
  return { id: b.map(x => x.dataset.id), hang: new Set(b.map(x => x.offsetTop)).size, tran: r.scrollWidth > r.clientWidth || b.some(x => { const y = x.getBoundingClientRect(), t = x.querySelector('span').getBoundingClientRect(); return y.right > k.right + 1 || t.right > y.right || t.bottom > y.bottom || x.scrollWidth > x.clientWidth; }) }; });
const ghim = p => p.run(() => livePins().map(x => x.id));

module.exports = {
  'nút ghim: ghim 6 thì hiện đủ 6 trong hai hàng, không có mục hay dùng': async k => {
    const p = await k.open(); await mo(p, 6); const h = await xem(p); A.deepEqual(h.id, await ghim(p)); A.equal(h.hang, 2); A.equal(h.tran, false); A.deepEqual(p.errs, []);
  },
  'nút ghim: ghim ít thì điền mục hay dùng cho đủ 6, ghim đứng trước': async k => {
    const p = await k.open();
    for (const n of [0, 2, 4]) { await mo(p, n); const h = await xem(p); A.equal(h.id.length, 6); A.deepEqual(h.id.slice(0, n), await ghim(p)); A.ok(h.id.slice(n).every(x => x.startsWith('auto:'))); A.equal(h.tran, false); await p.run(() => { S.transactions = S.transactions.filter(t => t.type !== 'expense'); }); }
    await mo(p, 0, false); A.equal(await xem(p), null); A.deepEqual(p.errs, []);
  },
  'nút ghim: đã ghim 10 từ bản cũ thì hiện 6 nút đầu, không mất nút nào, không thêm được nữa': async k => {
    const p = await k.open(); await mo(p, 10); const h = await xem(p); A.deepEqual(h.id, (await ghim(p)).slice(0, 6)); A.equal(await p.run(() => S.settings.quick.length), 10);
    const t = await p.run(() => subQuick()); A.match(t, /Đã ghim \(10\/6\)/); A.equal(t.split('không hiện khi ghi vì quá 6 nút').length - 1, 4); A.match(t, /Chỉ 6 nút đầu hiện khi ghi/); A.match(t, /data-act="quick-edit" disabled/); A.deepEqual(p.errs, []);
  },
  'nút ghim: tên dài và màn hình hẹp 320 vẫn không bị cắt; chọn nút thì đúng hạng mục': async k => {
    const p = await k.open(); await mo(p, 6);
    await p.run(() => { ['Ăn uống thông thường', 'Bảo dưỡng xe máy ô tô', 'Khám chữa bệnh', 'Lãi vay ngân hàng', 'Nhậu', 'Điện thoại internet'].forEach((n, i) => { catById(S.settings.quick[i].categoryId).name = n; }); });
    for (const w of [430, 390, 375, 320]) { await p.setViewportSize({ width: w, height: 800 }); await p.run(() => renderEntry()); const h = await xem(p); A.equal(h.hang, 2); A.equal(h.tran, false, 'bề rộng ' + w); }
    const id = (await xem(p)).id[5]; await p.run(id => document.querySelector('#entry [data-id="' + id + '"]').click(), id); A.equal('g' + await p.run(() => E.categoryId), id); A.equal(await p.run(() => document.querySelectorAll('#entry .epins button.on').length), 1); A.deepEqual(p.errs, []);
  },
  'nút ghim: khoản thu và khoản đang sửa không có hàng nút': async k => {
    const p = await k.open(); await mo(p, 5); await p.run(() => { E.type = 'income'; renderEntry(); }); A.equal(await xem(p), null); await p.run(() => openEntry(S.transactions.find(t => t.type === 'expense'))); A.equal(await xem(p), null); A.deepEqual(p.errs, []);
  }
};
