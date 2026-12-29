/* Chạy riêng src/tinh.js trong Node, không có trình duyệt. Chữ trong file giữ nguyên, chỉ bọc thêm một hàm bên ngoài như trong index.html. */
const fs = require('fs'), path = require('path'), vm = require('vm');
/* now: giờ giả (ISO). Trả về hàm run(fn, arg) chạy fn trong cùng phạm vi với mã tính toán, như p.run của bài thử trong trình duyệt */
module.exports = function (now) {
  const src = fs.readFileSync(path.join(__dirname, '../src/tinh.js'), 'utf8'), g = vm.createContext({});
  vm.runInContext("(function(t){var D=Date;Date=class extends D{constructor(...a){if(a.length)super(...a);else super(t);}static now(){return t;}};})(" + (now ? Date.parse(now) : Date.now()) + ")", g);
  const e = vm.runInContext("(function(){\n'use strict';\n" + src + "\nreturn function(s){return eval(s)};})()", g, { filename: 'src/tinh.js' });
  return (fn, a) => { const r = e('(' + fn + ')')(a === undefined ? a : e('(' + JSON.stringify(a) + ')')); return r === undefined ? r : JSON.parse(JSON.stringify(r)); };
};
