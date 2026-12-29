/* Ghép src/ và Code.gs thành index.html, và ghi số bản vào sw.js.
   node ghep.js        ghép rồi ghi
   node ghep.js xem    chỉ kiểm tra, không ghi; lệch thì báo lỗi
   Sửa mã thì sửa trong src/, đừng sửa thẳng index.html. Số bản nằm ở APP_VERSION trong src/tinh.js. */
const fs = require('fs'), path = require('path'), doc = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
function thay(s, chu, moi) {
  if (s.split(chu).length !== 2) throw new Error('Phải có đúng một chỗ ' + chu);
  return s.replace(chu, () => moi);
}
function ghep() {
  const gs = '`' + doc('Code.gs').replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';
  const ma = ["(function(){\n'use strict';"].concat(['src/tinh.js', 'src/logo.js', 'src/giao-dien.js'].map(f => '/* ===== ' + f + ' ===== */\n' + doc(f).trimEnd()), '})();').join('\n');
  const js = thay(ma, "'@@Code.gs@@'", gs);
  if (/<\/script/i.test(js)) throw new Error('Trong mã có thẻ đóng script, sẽ làm gãy trang');
  new Function(js); // sai cú pháp thì dừng ngay
  const ban = (js.match(/^var APP_VERSION='(\d{1,3}\.\d{1,3}\.\d{1,3})';$/m) || [])[1];
  if (!ban) throw new Error('APP_VERSION phải có dạng 2.46.0, mỗi số dưới 1000');
  const sw = doc('sw.js');
  if (!/^const CACHE = 'sotien-[\d.]+'/m.test(sw)) throw new Error('Không thấy CACHE trong sw.js');
  return { ban, 'index.html': thay(doc('src/khung.html'), '@@MA@@', js), 'sw.js': sw.replace(/^const CACHE = 'sotien-[\d.]+'/m, "const CACHE = 'sotien-" + ban + "'") };
}
module.exports = { ghep };
if (require.main === module) {
  const r = ghep(), lech = ['index.html', 'sw.js'].filter(f => doc(f) !== r[f]);
  if (process.argv[2] === 'xem') { console.log(lech.length ? 'Lệch: ' + lech.join(', ') + '. Chạy node ghep.js' : 'Khớp bản ' + r.ban); process.exit(lech.length ? 1 : 0); }
  for (const f of lech) fs.writeFileSync(path.join(__dirname, f), r[f]);
  console.log('Bản ' + r.ban + (lech.length ? ', đã ghi ' + lech.join(', ') : ', không có gì đổi'));
}
