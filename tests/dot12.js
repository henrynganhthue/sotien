/* Bản 2.50.0: emoji có sẵn để chạm chọn cho hạng mục và nút ghi nhanh. Số giả */
const A = require('assert');
const hang = p => p.evaluate(() => [...document.querySelectorAll('.emr [data-em]')].map(b => b.dataset.em).filter(Boolean));
const o = p => p.inputValue('.modal [name=icon]');
module.exports = {
  'emoji: danh sách không trùng, mục nào trong cây mặc định cũng có gợi ý khớp tên': async k => {
    const p = await k.open();
    const r = await p.run(() => { const l = [].concat(...EMOJIS.map(g => g[1].map(e => e[0]))), md = emojiFor([''], 5).join();
      return { n: l.length, khac: new Set(l).size, thieu: S.categories.filter(c => { const f = c.parentId ? catById(c.parentId) : null, x = emojiFor([c.name, f ? f.name : ''], 5); return x.length !== 5 || x.join() === md; }).map(c => c.name) }; });
    A.equal(r.n, r.khac); A.ok(r.n >= 90); A.deepEqual(r.thieu, []);
    const g = (...a) => p.run(a => emojiFor(a, 5), a);
    A.equal((await g('Đồ chơi, vui chơi', 'Con cái'))[0], '🧸'); A.equal((await g('do choi'))[0], '🧸'); A.equal((await g('Xăng xe', 'Đi lại'))[0], '⛽'); A.ok(!(await g('Điện thoại')).includes('💡')); for (const x of ['Điện, nước, điện thoại', 'Điện thoại, điện']) A.ok((await g(x)).includes('💡')); A.equal((await g('Nhậu, ăn chơi nhóm'))[0], '🍺'); A.deepEqual(p.errs, []);
  },
  'emoji: sửa nút ghim, chạm gợi ý, chọn trong Tất cả, Hủy thì giữ nguyên, Lưu thì đổi': async k => {
    const p = await k.open();
    await p.run(() => { const c = S.categories.find(c => c.name === 'Đồ chơi, vui chơi'); S.settings.quick = [{ id: 'g1', icon: '👶', label: '', categoryId: c.id, amount: 0, accountId: null }]; quickForm(S.settings.quick[0]); });
    A.equal(await o(p), '👶'); await p.click('.emr [data-em="🧸"]'); A.equal(await o(p), '🧸'); A.equal(await p.locator('.emr .on').count(), 1);
    await p.click('.emr .all'); A.equal(await p.locator('.modal').count(), 2); await p.locator('.modal').last().locator('[data-m=cancel]').click(); A.equal(await o(p), '🧸');
    await p.click('.emr .all'); await p.click('.emg [data-em="🎮"]'); A.equal(await p.locator('.modal').count(), 1); A.equal(await o(p), '🎮');
    const xang = await p.run(() => S.categories.find(c => c.name === 'Xăng xe').id); await p.selectOption('.modal [name=categoryId]', xang); A.equal((await hang(p))[0], '⛽'); A.equal(await o(p), '🎮');
    await p.click('.modal [data-m=save]'); await p.waitForFunction(() => !document.querySelector('.modal')); A.equal(await p.run(() => S.settings.quick[0].icon), '🎮'); A.deepEqual(p.errs, []);
  },
  'emoji: thêm hạng mục, gợi ý đổi theo tên đang gõ, gõ tay và để trống vẫn lưu được': async k => {
    const p = await k.open();
    for (const [ten, chon, luu] of [['Xem phim', e => p.click('.emr [data-em="🎬"]'), '🎬'], ['Bơi', e => p.fill('.modal [name=icon]', '🐳'), '🐳'], ['Trống', e => 0, '']]) {
      await p.run(() => catForm(null, 'expense', S.categories.find(c => c.name === 'Giải trí').id)); await p.fill('.modal [name=name]', ten); await chon(); A.equal(await o(p), luu);
      await p.click('.modal [data-m=save]'); await p.waitForFunction(() => !document.querySelector('.modal')); A.equal(await p.run(t => S.categories.find(c => c.name === t).icon, ten), luu);
    }
    A.deepEqual(p.errs, []);
  },
  'emoji: màn hình hẹp 320 không tràn ngang': async k => {
    const p = await k.open(); await p.run(() => catForm(S.categories.find(c => c.name === 'Ăn uống')));
    for (const w of [390, 320]) { await p.setViewportSize({ width: w, height: 700 }); await p.click('.emr .all'); A.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.modal-box,.emr,.emg')].filter(x => x.scrollWidth > x.clientWidth).map(x => x.className)), []); A.ok(await p.evaluate(() => Math.min(...[...document.querySelectorAll('.emr button')].map(b => b.offsetWidth))) >= 36); await p.locator('.modal').last().locator('[data-m=cancel]').click(); }
    A.deepEqual(p.errs, []);
  }
};
