/* Chạy: node tests/chay.js [chữ cần lọc]. Cần playwright. */
const fs = require('fs'), path = require('path'), { start } = require('./khung');
(async () => {
  const loc = process.argv[2] || '', k = await start(); let ok = 0; const bad = [];
  for (const f of fs.readdirSync(__dirname).filter(f => /^dot.*\.js$/.test(f)).sort())
    for (const [ten, fn] of Object.entries(require('./' + f))) {
      if (loc && !(f + ' ' + ten).includes(loc)) continue;
      k.st.mode = 'ok'; k.st.body = null;
      try { await Promise.race([fn(k), new Promise((_, r) => setTimeout(() => r(new Error('quá 60 giây')), 60000).unref())]); ok++; console.log('  đúng  ' + ten); }
      catch (e) { bad.push(ten); console.log('  SAI   ' + ten + '\n        ' + String(e.message).split('\n').slice(0, 3).join(' | ')); }
      for (const c of k.browser.contexts()) await c.close();
    }
  await k.stop(); console.log('\nĐúng ' + ok + ', sai ' + bad.length); process.exit(bad.length ? 1 : 0);
})();
