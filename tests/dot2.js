/* Đợt 2: Google Sheets và mã khóa */
const A = require('assert'), fs = require('fs'), M = 1e6;
const noi = (p, k, x) => p.run(([u, x]) => Promise.all(Object.entries(Object.assign({ scriptUrl: u, autoSync: false }, x)).map(([a, b]) => setSetting(a, b))), [k.url + 'exec', x || {}]);
const gui = p => p.run(() => syncNow(true).then(() => S.settings.lastSync));
const chu = p => p.run(() => document.querySelector('#toast').textContent);
const bam = async (p, t) => { await p.waitForFunction(t => [...document.querySelectorAll('#layers button')].some(b => b.textContent.trim() === t), t, { timeout: 8000 }); await p.evaluate(t => [...document.querySelectorAll('#layers button')].filter(b => b.textContent.trim() === t).pop().click(), t); };
const yen = p => p.waitForFunction(() => window.__e('!syncing&&!restoring') && !document.querySelector('#layers .modal'), null, { timeout: 15000 });
const trong = p => p.run(() => { S.transactions = []; S.fundMoves = []; S.funds = []; return Promise.all(['transactions', 'funds', 'fundmoves'].map(s => DBX.clear(s))); });
const them = (p, l) => p.run(l => { const w = l.map(x => Object.assign({ type: 'expense', amount: 1e5, date: '2026-12-28', accountId: 'nh', categoryId: null, createdAt: '2026-12-28T04:00:00.000Z', updatedAt: '2026-12-28T04:00:00.000Z', deletedAt: null, synced: 0 }, x)); w.forEach(t => S.transactions.push(t)); sortTx(); return DBX.bulkPut('transactions', w); }, l);
const gio = (p, t) => p.clock.setFixedTime(new Date(t));
const ma = p => p.run(() => S.transactions.map(t => t.id).sort().join());
/* Máy cũ đã gửi, lưu bản sao; quay về máy mới còn trống, đã chạy resetToken */
const doiMay = async (k, x) => { const g = k.sheet(), a = await k.open(); await noi(a, k); if (x) await x(a, g); await gui(a); g.c.resetToken(); const b = await k.open(); await trong(b); await noi(b, k); return { g, a, b }; };
const setKnown = p => p.run(() => setSetting('lastSync', '2026-12-01T00:00:00.000Z'));
const layLai = async (b, dung) => { await b.run(() => { cloudRestore(); }); if (dung) { await b.waitForSelector('#layers [name=gop]'); await b.uncheck('#layers [name=gop]', { force: true }); } await bam(b, 'Xem trước'); await bam(b, 'Khôi phục'); await b.waitForTimeout(300); await yen(b); };

module.exports = {
  'bản sao: đồng bộ xong thì Sheet có bản đầy đủ, đọc lại khớp': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); A.ok(await gui(p));
    const r = g.tab('SaoLuu'); A.equal(r.length > 0, true); A.ok(r.every(x => x[7] === 'đủ'));
    const d = JSON.parse(r.map(x => x[9].slice(1)).join('')); A.equal(d.transactions.length, 7); A.equal(d.settings.budget.salary, 45 * M); A.equal(d.settings.scriptUrl, ''); A.ok(!JSON.stringify(d).includes(await p.run(() => S.settings.token))); A.deepEqual(p.errs, []);
  },
  'bản sao: dữ liệu dài cắt nhiều phần, không hỏng dấu và biểu tượng': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await them(p, Array.from({ length: 300 }, (_, i) => ({ id: 'd' + i, note: 'x'.repeat(i % 7) + '🍜🎉ăn phở'.repeat(20) })));
    A.ok(await gui(p)); const r = g.tab('SaoLuu'); A.ok(r.length > 1); A.equal(JSON.parse(r.map(x => x[9].slice(1)).join('')).transactions.filter(t => t.note === undefined || !t.note.includes('\uFFFD')).length, 307);
  },
  'bản sao: ghi dở hoặc đọc lại không khớp thì bỏ, bản cũ còn nguyên': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await gui(p); const cu = JSON.stringify(g.tab('SaoLuu'));
    await them(p, [{ id: 'm' }]); await gio(p, '2026-12-28T08:00:00Z'); const put = g.c.bkText; g.c.bkText = () => 'sai'; await gui(p); g.c.bkText = put;
    A.equal(JSON.stringify(g.tab('SaoLuu')), cu); await gui(p); A.ok(JSON.stringify(g.tab('SaoLuu')).includes('\\"m\\"') || g.tab('SaoLuu').map(x => x[9]).join('').includes('"m"'));
  },
  'bản sao: mỗi ngày một bản mới nhất, giữ 5 bản': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k);
    for (let i = 0; i < 7; i++) for (const h of ['02', '09']) { await gio(p, `2027-01-0${i + 1}T${h}:00:00Z`); await them(p, [{ id: 'n' + i + h }]); await gui(p); }
    const r = g.tab('SaoLuu').filter(x => String(x[5]) === '1'); A.deepEqual(r.map(x => x[2]), [3, 4, 5, 6, 7].map(d => '2027-01-0' + d)); A.ok(r.every(x => x[1].includes('T09')));
  },
  'bản sao: bản mới ít giao dịch hẳn thì không xóa bản cùng ngày': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await gui(p); await gio(p, '2026-12-28T08:00:00Z');
    await p.run(() => { S.transactions = S.transactions.slice(0, 2); return DBX.clear('transactions').then(() => DBX.bulkPut('transactions', S.transactions)); }); await gui(p);
    A.deepEqual(g.tab('SaoLuu').map(x => String(x[4])), ['7', '2']);
  },
  'bản sao: không có gì mới, hoặc mới lưu chưa tới một giờ, thì không gửi lại': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await gui(p); const n = () => g.log.filter(x => x === 'bkPut').length; A.equal(n(), 1);
    await them(p, [{ id: 'm' }]); await gui(p); A.equal(n(), 1); await gio(p, '2026-12-28T08:00:00Z'); await gui(p); A.equal(n(), 2); await gio(p, '2026-12-28T10:00:00Z'); await gui(p); A.equal(n(), 2);
  },
  'bản sao: mất trả lời giữa chừng, gửi lại không thành hai bản': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); let mat = 1; k.st.mat = o => o.action === 'bkPut' && mat-- > 0; await p.run(() => { const s = window.setTimeout; window.setTimeout = (f, t) => s(f, t > 1000 ? 10 : t); });
    await gui(p); A.equal(new Set(g.tab('SaoLuu').map(x => x[0])).size, 1); A.equal(g.log.filter(x => x === 'bkPut').length, 2); A.ok(await p.run(() => S.settings.lastCloud));
  },
  'bản sao: lệnh cũ tới trễ không thay được bản mới hơn': async k => {
    const g = k.sheet(), p = await k.open(); let cu; k.st.chan = async o => { if (o.action === 'bkPut' && !cu) cu = o; }; await noi(p, k); await gui(p); await gio(p, '2026-12-28T08:00:00Z'); await them(p, [{ id: 'm' }]); await gui(p); const sau = JSON.stringify(g.tab('SaoLuu')); A.equal(g.tab('SaoLuu').length, 1);
    g.post(cu); A.equal(JSON.stringify(g.tab('SaoLuu')), sau);
  },
  'Sheet chép sang chỗ khác: máy đã lưu bản sao gần nhất vẫn là máy chính': async k => {
    const { g, a, b } = await doiMay(k); delete g.props.SOTIEN_DEV; await setKnown(b); await gui(b); A.equal(await b.run(() => S.settings.syncBlocked), 'may-khac'); A.equal(g.props.SOTIEN_DEV, await a.run(() => S.settings.syncDev));
  },
  'đổi máy: máy trống không ghi đè được lên Sheet': async k => {
    const { g, b } = await doiMay(k), truoc = JSON.stringify(['TaiKhoan', 'HangMuc', 'Quy', 'GiaoDich'].map(t => g.tab(t)));
    await gui(b); A.equal(JSON.stringify(['TaiKhoan', 'HangMuc', 'Quy', 'GiaoDich'].map(t => g.tab(t))), truoc); A.equal(await b.run(() => S.settings.syncBlocked), 'may-khac');
  },
  'đổi máy: máy trống không lấy mất dòng chờ nhập': async k => {
    const { g, b } = await doiMay(k); g.c.getOrCreate(g.ss, 'ChoNhap', g.c.INBOX_HEADER).getRange(2, 1, 1, 13).setValues([['', '28/12/2026', 'Chi', 50000, 'Ngân hàng thử', '', '', '', 'ăn', '', '', '', '']]);
    await gui(b); A.equal(g.tab('ChoNhap')[0][0], '');
  },
  'đổi máy: khôi phục từ Sheet lấy lại đủ, giữ mã khóa và kết nối, rồi gửi lên được': async k => {
    const { g, a, b } = await doiMay(k); await b.run(() => Promise.all([setSetting('pinHash', 'abc'), setSetting('forecast', null)])); await layLai(b);
    A.equal(await ma(b), await ma(a)); A.deepEqual(await b.run(() => [S.settings.pinHash, S.settings.scriptUrl.slice(-4), S.settings.budget.salary, S.funds.length, S.settings.syncBlocked || '', S.settings.claimNext || '']), ['abc', 'exec', 45 * M, 1, '', '']);
    A.equal(await a.run(() => S.settings.syncDev) === await b.run(() => S.settings.syncDev), false); await them(b, [{ id: 'moi' }]); await gui(b); A.ok(g.tab('GiaoDich').some(r => r[0] === 'moi')); A.deepEqual(b.errs, []);
  },
  'đổi máy: máy cũ không gửi đè lên được nữa': async k => {
    const { g, a, b } = await doiMay(k); await layLai(b); await a.run(t => setSetting('token', t), g.props.SOTIEN_TOKEN); await them(a, [{ id: 'cu' }]); await gui(a); A.ok(!g.tab('GiaoDich').some(r => r[0] === 'cu')); A.equal(await a.run(() => S.settings.syncBlocked), 'may-khac');
  },
  'đổi máy: máy cũ gửi thêm giữa lúc xem và lúc khôi phục thì dừng, dữ liệu trong máy còn nguyên': async k => {
    const { g, a, b } = await doiMay(k); await them(b, [{ id: 'rieng' }]); k.st.chan = async o => { if (o.action === 'claim') g.props.SOTIEN_VER = String(Number(g.props.SOTIEN_VER) + 1); };
    await layLai(b); A.match(await chu(b), /vừa có thêm/); A.equal(await ma(b), 'rieng'); A.equal(g.props.SOTIEN_DEV, await a.run(() => S.settings.syncDev)); k.st.chan = null; const s0 = JSON.stringify(g.tab('GiaoDich')); await gui(b); A.equal(await b.run(() => S.settings.syncBlocked), 'may-khac'); A.equal(JSON.stringify(g.tab('GiaoDich')), s0);
    await layLai(b); A.equal(await b.run(() => S.settings.syncBlocked || ''), ''); A.equal(await ma(b), await ma(a));
  },
  'đổi máy: tắt app hoặc lỗi lúc đang thay dữ liệu thì máy mới không gửi dữ liệu dở lên': async k => {
    const { g, a, b } = await doiMay(k); await them(b, [{ id: 'rieng' }]); await b.run(() => { window.__ra = DBX.replaceAll; DBX.replaceAll = () => Promise.reject(new Error('thử')); }); const s0 = JSON.stringify(['GiaoDich', 'TaiKhoan', 'Quy'].map(t => g.tab(t)));
    await layLai(b); A.equal(await ma(b), 'rieng'); await b.reload(); await b.waitForFunction(() => window.__e('!!S.settings.scriptUrl')); await gui(b); A.equal(JSON.stringify(['GiaoDich', 'TaiKhoan', 'Quy'].map(t => g.tab(t))), s0); A.equal(await b.run(() => S.settings.syncBlocked), 'doi');
    await layLai(b); A.equal(await b.run(() => S.settings.syncBlocked || ''), ''); A.equal(await ma(b), await ma(a));
  },
  'đổi máy: khoản thêm, sửa, xóa sau bản sao đều về đủ, Sheet không bị ghi lùi': async k => {
    const { g, a, b } = await doiMay(k, async a => {
      await them(a, ['A', 'B', 'C'].map(id => ({ id }))); await gui(a); await gio(a, '2026-12-28T05:30:00Z');
      await them(a, [{ id: 'D', note: '=phở 🍜', updatedAt: '2026-12-28T05:30:00.000Z' }]);
      await a.run(() => { const x = { updatedAt: nowIso(), synced: 0 }, t = id => S.transactions.find(t => t.id === id); Object.assign(t('A'), { amount: 15e5 }, x); Object.assign(t('B'), { deletedAt: nowIso() }, x); });
    });
    A.equal(new Set(g.tab('SaoLuu').map(x => x[1])).size, 1); A.ok(g.tab('SaoLuu')[0][1] < '2026-12-28T05:30'); const s0 = JSON.stringify(g.tab('GiaoDich')); await layLai(b);
    const f = p => p.run(() => JSON.stringify(S.transactions.map(t => [t.id, t.amount, !!t.deletedAt, t.note || '', t.accountId]).sort())); A.equal(await f(b), await f(a)); A.equal(JSON.stringify(g.tab('GiaoDich')), s0);
  },
  'đổi máy: đổi quỹ, thêm tài khoản thì lưu bản sao ngay, không chờ một giờ': async k => {
    const { a, b } = await doiMay(k, async a => { await gui(a); await gio(a, '2026-12-28T05:10:00Z'); await a.run(() => { const x = Object.assign({}, S.accounts[0], { id: 'moi', name: 'Ví mới' }); S.accounts.push(x); S.fundMoves.push({ id: 'fm', fundId: 'q', amount: 5e5, date: '2026-12-28', createdAt: nowIso() }); return Promise.all([DBX.put('accounts', x), DBX.put('fundmoves', S.fundMoves[0])]); }); });
    await layLai(b); A.deepEqual(await b.run(() => [S.accounts.length, S.fundMoves.length]), await a.run(() => [S.accounts.length, S.fundMoves.length]));
  },
  'đổi máy: bản sao bị sửa tay thì không cho khôi phục': async k => {
    const { g, b } = await doiMay(k), truoc = await ma(b); const r = g.ss.getSheetByName('SaoLuu').d[1]; r[9] = r[9].replace('45000000', '55000000');
    await b.run(() => { cloudRestore(); }); await bam(b, 'Xem trước'); await b.waitForFunction(() => /bị sửa hoặc hỏng/.test(document.querySelector('#toast').textContent)); A.equal(await ma(b), truoc);
  },
  'đổi máy: máy khôi phục từ file thì chọn dùng dữ liệu máy này được, máy trống thì không': async k => {
    const { g, b } = await doiMay(k); await b.run(() => { cloudTake(); }); A.match(await chu(b), /chưa có giao dịch/); await them(b, [{ id: 'f1', synced: 1 }]);
    await b.run(() => { cloudTake(); }); await bam(b, 'Dùng máy này'); await b.waitForTimeout(300); await yen(b); A.ok(g.tab('GiaoDich').some(r => r[0] === 'f1')); A.equal(g.props.SOTIEN_DEV, await b.run(() => S.settings.syncDev));
  },
  'khôi phục bản cũ trên chính máy đó thì dòng đã sửa trên Sheet cũng về theo': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await them(p, [{ id: 'x', amount: 1e5 }]); await gui(p);
    await gio(p, '2026-12-28T05:20:00Z'); await p.run(() => { const t = S.transactions.find(t => t.id === 'x'); t.amount = 9e5; t.synced = 0; t.updatedAt = nowIso(); return DBX.put('transactions', t); }); await gui(p); const so = () => g.tab('GiaoDich').find(r => r[0] === 'x')[3]; A.equal(so(), 9e5);
    await layLai(p, true); A.equal(await p.run(() => S.transactions.find(t => t.id === 'x').amount), 1e5); A.equal(so(), 1e5);
  },
  'máy đang dùng nâng cấp mã Sheet: gửi tiếp được, không phải khôi phục': async k => {
    const moi = fs.readFileSync(require('path').join(__dirname, '..', 'Code.gs'), 'utf8'), g = k.sheet(CU()), p = await k.open(); await noi(p, k, { lastSync: '2026-12-27T00:00:00.000Z' });
    await them(p, [{ id: 'm0' }]); await gui(p); A.equal(g.tab('GiaoDich').length, 1); A.equal(await p.run(() => S.settings.gsVer), 0); g.doiMa(moi); await them(p, [{ id: 'm' }]); await gui(p); A.ok(g.tab('GiaoDich').some(r => r[0] === 'm')); A.ok(g.tab('SaoLuu').length); A.equal(await p.run(() => S.settings.gsVer), 2);
  },
  'Sheet còn mã cũ thì máy mới không được nối vào': async k => {
    const g = k.sheet(CU()), a = await k.open(); await noi(a, k, { lastSync: '2026-12-27T00:00:00.000Z' }); await gui(a); const truoc = JSON.stringify(g.tab('TaiKhoan')); g.c.resetToken(); const b = await k.open(); await b.run(() => { S.accounts[0].name = 'Khác'; }); await noi(b, k); await gui(b); A.equal(JSON.stringify(g.tab('TaiKhoan')), truoc);
  },
  'đổi sang một Sheet khác: Sheet trống thì gửi đủ, Sheet có dữ liệu của máy khác thì bị chặn': async k => {
    k.sheet(); const p = await k.open(); await noi(p, k); await gui(p); const g2 = k.sheet(); await noi(p, k, { scriptUrl: k.url + 'exec?2' }); await gui(p); A.equal(g2.tab('GiaoDich').length, 7); A.ok(g2.tab('SaoLuu').length);
    const g3 = k.sheet(); g3.c.getOrCreate(g3.ss, 'TaiKhoan', g3.c.ACC_HEADER).getRange(2, 1, 1, 5).setValues([['x', 'Của người khác', '', 0, false]]); await noi(p, k, { scriptUrl: k.url + 'exec?3' }); await gui(p); A.equal(g3.tab('TaiKhoan')[0][1], 'Của người khác'); A.equal(await p.run(() => S.settings.syncBlocked), 'may-khac');
  },
  'đổi sang Sheet chỉ có hạng mục, quỹ hoặc cài đặt của người khác thì cũng bị chặn': async k => {
    k.sheet(); const p = await k.open(); await noi(p, k); await gui(p); let i = 2; for (const [tab, h] of [['HangMuc', 'CAT'], ['Quy', 'FUND'], ['CaiDat', 'SET'], ['NoVay', 'LOAN'], ['TheTinDung', 'CARD']]) {
      const g = k.sheet(), H = g.c[h + '_HEADER']; g.c.getOrCreate(g.ss, tab, H).getRange(2, 1, 1, H.length).setValues([H.map(() => 'của người khác')]); await noi(p, k, { scriptUrl: k.url + 'exec?' + i++, syncBlocked: '' }); await gui(p); A.equal(g.tab(tab)[0][1], 'của người khác', tab); A.equal(await p.run(() => S.settings.syncBlocked), 'may-khac'); }
  },
  'quay hẳn về bản cũ: bản sao mới nhất theo về, khoản ghi sau được đánh dấu xóa trên Sheet': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await them(p, [{ id: 'x', amount: 1e5 }]); await gui(p); await gio(p, '2026-12-29T05:00:00Z');
    await them(p, [{ id: 'y', date: '2026-12-29' }]); await p.run(() => { const t = S.transactions.find(t => t.id === 'x'); t.amount = 9e5; t.synced = 0; t.updatedAt = nowIso(); return DBX.put('transactions', t); }); await gui(p); A.equal(g.tab('SaoLuu').length, 2); await gio(p, '2026-12-29T05:10:00Z');
    await p.run(() => { cloudRestore(); }); await p.waitForSelector('#layers [name=gop]'); await p.selectOption('#layers [name=i]', '1'); await p.uncheck('#layers [name=gop]', { force: true }); await bam(p, 'Xem trước'); await bam(p, 'Khôi phục'); await p.waitForTimeout(300); await yen(p);
    A.equal(await p.run(() => S.transactions.find(t => t.id === 'x').amount), 1e5); A.equal(await p.run(() => liveTx().some(t => t.id === 'y')), false); A.equal(g.tab('GiaoDich').find(r => r[0] === 'y')[13], true);
    const cuoi = g.tab('SaoLuu').pop(), d = JSON.parse(cuoi[9].slice(1)); A.ok(cuoi[1] > '2026-12-29T05:0'); A.equal(d.transactions.find(t => t.id === 'x').amount, 1e5); A.ok(!d.transactions.some(t => t.id === 'y' && !t.deletedAt));
    await layLai(p); A.equal(await p.run(() => liveTx().some(t => t.id === 'y')), false);
  },
  'ghép khoản thuộc hạng mục hoặc quỹ tạo sau bản sao thì có báo': async k => {
    const { g, b } = await doiMay(k, async (a, g) => { await gui(a); const put = g.c.bkPut; g.c.bkPut = () => ({ ok: false, error: 'hỏng' }); await a.run(() => { S.categories.push({ id: 'cm', name: 'Mới', kind: 'expense' }); return DBX.put('categories', S.categories[S.categories.length - 1]); }); await them(a, [{ id: 'z', categoryId: 'cm' }]); await gui(a); g.c.bkPut = put; a.run(() => { syncNow = () => Promise.resolve(); }); });
    await b.run(() => { cloudRestore(); }); await bam(b, 'Xem trước'); await b.waitForFunction(() => /1 giao dịch.*hạng mục hoặc quỹ/.test(document.querySelector('#layers').textContent)); await bam(b, 'Khôi phục'); await b.waitForTimeout(300); await yen(b); A.ok(await b.run(() => liveTx().some(t => t.id === 'z')));
  },
  'chỉnh lùi giờ điện thoại rồi ghi tiếp thì khôi phục vẫn lấy đủ': async k => {
    const { a, b } = await doiMay(k, async a => { await gui(a); await gio(a, '2026-12-28T04:00:00Z'); await them(a, [{ id: 'lui', updatedAt: '2026-12-28T04:00:00.000Z' }]); }); await layLai(b); A.ok(await b.run(() => liveTx().some(t => t.id === 'lui'))); A.equal(await ma(b), await ma(a));
  },
  'chỉnh lùi giờ rồi thì bản sao mới vẫn lưu được': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await gui(p); await gio(p, '2026-12-28T03:00:00Z'); await them(p, [{ id: 'lui' }]); await p.run(() => { cloudSave(); }); await p.waitForTimeout(300); await yen(p); A.match(await chu(p), /Đã lưu bản sao/); A.ok(g.tab('SaoLuu').pop()[9].includes('"lui"'));
  },
  'Sheet có thêm khoản mới giữa lúc xem trước và lúc bấm khôi phục thì dừng, không thay dữ liệu': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await gui(p); await p.run(() => { cloudRestore(); }); await bam(p, 'Xem trước'); await p.waitForFunction(() => [...document.querySelectorAll('#layers button')].some(b => b.textContent.trim() === 'Khôi phục'));
    await them(p, [{ id: 'Y' }]); await gui(p); await bam(p, 'Khôi phục'); await p.waitForTimeout(400); await yen(p); A.ok(await p.run(() => liveTx().some(t => t.id === 'Y'))); A.match(await chu(p), /vừa có thêm/);
  },
  'máy chính khôi phục mà Sheet đổi ngay lúc đó thì dừng, đồng bộ vẫn chạy bình thường': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await gui(p); let lan = 1; k.st.chan = async o => { if (o.action === 'claim' && lan-- > 0) g.props.SOTIEN_VER = String(Number(g.props.SOTIEN_VER) + 1); }; const m = await ma(p); await layLai(p); A.match(await chu(p), /vừa có thêm/); A.equal(await ma(p), m); await them(p, [{ id: 'sau' }]); await gui(p); A.ok(g.tab('GiaoDich').some(r => r[0] === 'sau')); await layLai(p); A.equal(await p.run(() => S.settings.syncBlocked || ''), '');
  },
  'máy chính khôi phục mà cửa sổ khác của app vừa ghi và gửi thêm khoản mới thì dừng, khoản đó còn nguyên': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await gui(p); let lan = 1; const Y = { id: 'Y', type: 'expense', amount: 7e4, date: '2026-12-28', accountId: 'nh', createdAt: '2026-12-28T05:00:00.000Z', updatedAt: '2026-12-28T05:00:00.000Z', deletedAt: null, synced: 1 };
    k.st.mat = o => { if (o.action === 'claim' && lan-- > 0) { const r = JSON.parse(g.post({ action: 'push', token: o.token, dev: o.dev, known: true, transactions: [{ id: 'Y', date: '2026-12-28', typeLabel: 'Chi', amount: 7e4, raw: JSON.stringify(Y) }] })); A.ok(r.ok); return p.run(y => DBX.put('transactions', y), Y).then(() => false); } return false; };
    for (const dung of [true, false]) { lan = 1; await layLai(p, dung); A.match(await chu(p), /cửa sổ khác/); const y = g.tab('GiaoDich').find(r => r[0] === 'Y'); A.equal(y[13], false); A.ok((await p.run(() => DBX.readAll().then(r => r.transactions.map(t => t.id)))).includes('Y')); if (dung) await p.run(() => DBX.readAll().then(r => DBX.bulkPut('transactions', r.transactions.filter(t => t.id === 'Y').map(t => Object.assign(t, { note: 'cũ' }))))); }
    lan = 0; await layLai(p); A.ok(await p.run(() => liveTx().some(t => t.id === 'Y')));
  },
  'nhận làm máy chính mà mất trả lời thì gửi lại vẫn được': async k => {
    const { g, b } = await doiMay(k); let mat = 1; k.st.mat = o => o.action === 'claim' && mat-- > 0; await b.run(() => { const s = window.setTimeout; window.setTimeout = (f, t) => s(f, t > 1000 ? 10 : t); }); await layLai(b); if (await b.run(() => !!S.settings.claimNext)) await gui(b); A.equal(await b.run(() => S.settings.syncBlocked || ''), ''); A.equal(g.props.SOTIEN_DEV, await b.run(() => S.settings.syncDev)); A.ok(g.log.filter(x => x === 'claim').length > 1);
  },
  'Sheet chép sang chỗ khác, số lần ghi không quay về 0': async k => {
    const g = k.sheet(), a = await k.open(); await noi(a, k); await gui(a); await them(a, [{ id: 'm1' }]); await gui(a); delete g.props.SOTIEN_VER; await them(a, [{ id: 'm2' }]); await gui(a); g.c.resetToken(); const b = await k.open(); await trong(b); await noi(b, k); await layLai(b); A.equal(await ma(b), await ma(a));
  },
  'máy chưa có giao dịch nhưng đã đặt tài khoản, quỹ thì vẫn lưu bản sao': async k => {
    const g = k.sheet(), p = await k.open(); await trong(p); await noi(p, k); await gui(p); A.equal(g.tab('SaoLuu').length, 1);
  },
  'tắt tự đồng bộ, đổi quỹ lúc đang gửi tay thì vẫn gửi thêm một lượt': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); let lan = 0; k.st.chan = async o => { if (o.action === 'push' && !lan++) await p.run(() => { S.funds[0].name = 'Quỹ đổi tên'; return DBX.put('funds', S.funds[0]); }); };
    await gui(p); await p.waitForTimeout(2500); A.equal(g.tab('Quy')[0][1], 'Quỹ đổi tên'); const n = g.log.length; await p.waitForTimeout(2000); A.equal(g.log.length, n);
  },
  'đổi quỹ, ngân sách lúc đang gửi thì tự gửi thêm một lượt': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k, { autoSync: true }); let lan = 0; k.st.chan = async o => { if (o.action === 'push' && !lan++) await p.run(() => { S.funds[0].name = 'Quỹ đổi tên'; return DBX.put('funds', S.funds[0]); }); };
    await gui(p); A.equal(g.tab('Quy')[0][1], 'Quỹ thử'); await p.waitForTimeout(2500); A.equal(g.tab('Quy')[0][1], 'Quỹ đổi tên'); const n = g.log.length; await p.waitForTimeout(2500); A.equal(g.log.length, n);
  },
  'ghi chú bắt đầu bằng = + - @ giữ nguyên là chữ trên Sheet': async k => {
    const g = k.sheet(), p = await k.open(), l = ['=1+1', '+84 90', '-5', '@an', "'nháy", '2026-12-01']; await noi(p, k); await them(p, l.map((note, i) => ({ id: 'g' + i, note }))); await p.run(() => { S.accounts[0].name = '=HYPERLINK("a")'; }); await gui(p);
    A.deepEqual(l.map((_, i) => g.tab('GiaoDich').find(r => r[0] === 'g' + i)[9]), l); A.equal(g.tab('TaiKhoan')[0][1], '=HYPERLINK("a")');
    await p.run(() => { const t = S.transactions.find(t => t.id === 'g0'); t.note = '=2'; t.synced = 0; t.updatedAt = '2026-12-28T04:30:00.000Z'; }); await gui(p); A.equal(g.tab('GiaoDich').find(r => r[0] === 'g0')[9], '=2');
  },
  'sửa nhiều dòng cách quãng vẫn ghi đúng dòng trên Sheet': async k => {
    const g = k.sheet(), p = await k.open(); await noi(p, k); await them(p, Array.from({ length: 1100 }, (_, i) => ({ id: 's' + i, amount: i + 1 }))); await gui(p); A.equal(g.tab('GiaoDich').length, 1100);
    await p.run(() => S.transactions.forEach(t => { if (/^s(3|4|5|9|500)$/.test(t.id)) { t.amount = 7e6 + Number(t.id.slice(1)); t.synced = 0; t.updatedAt = '2026-12-28T04:30:00.000Z'; } })); await gui(p);
    const r = g.tab('GiaoDich'); r.filter(x => /^s/.test(x[0])).forEach(x => { const i = Number(x[0].slice(1)); A.equal(x[3], [3, 4, 5, 9, 500].includes(i) ? 7e6 + i : i + 1); });
  },
  'mã khóa: đổi mã phải nhập đúng mã cũ': async k => {
    const p = await k.open(); await p.run(() => sha('1234').then(h => Promise.all([setSetting('pinHash', h), setSetting('pinLen', 4)]))); const doi = async (a) => { await p.run(() => { pinSetForm(); }); const f = p.locator('#layers input[type=password]'); A.equal(await f.count(), 3); await f.nth(0).fill(a); await f.nth(1).fill('5678'); await f.nth(2).fill('5678'); await bam(p, 'Lưu'); await p.waitForTimeout(200); };
    const h = () => p.run(() => S.settings.pinHash), h0 = await h(); await doi('1111'); A.equal(await h(), h0); await p.evaluate(() => { document.querySelector('#layers').innerHTML = ''; }); await doi('1234'); for (let i = 0; i < 40 && await h() === h0; i++) await p.waitForTimeout(100); /* máy bận thì băm mã lâu hơn */ A.notEqual(await h(), h0);
  },
  'mã khóa: sai 5 lần thì phải chờ, tắt mở lại vẫn chờ, hết giờ thì vào được': async k => {
    const p = await k.open(); await p.run(() => sha('1234').then(h => Promise.all([setSetting('pinHash', h), setSetting('pinLen', 4)]))); const go = async s => { for (const c of s) await p.click('#lock [data-k="' + c + '"]'); await p.waitForTimeout(80); };
    await p.run(() => { showLock(); }); for (let i = 0; i < 5; i++) await go('0000'); await go('1234'); A.equal(await p.locator('#lock').count(), 1);
    await p.reload(); await p.waitForSelector('#lock'); await go('1234'); A.equal(await p.locator('#lock').count(), 1); await gio(p, '2026-12-28T05:01:05Z'); await go('1234'); A.equal(await p.locator('#lock').count(), 0); A.ok(!(await p.run(() => S.settings.pinFail)));
  },
  'mã Apps Script trong app giống hệt file Code.gs': async k => { const p = await k.open(); A.equal(await p.run(() => GS_CODE), fs.readFileSync(require('path').join(process.env.APP || require('path').join(__dirname, '..'), 'Code.gs'), 'utf8')); }
};
/* Mã Apps Script trước 2.42, để thử lúc Sheet chưa cập nhật */
function CU() { return fs.readFileSync(require('path').join(__dirname, 'code-2.41.gs'), 'utf8'); }
