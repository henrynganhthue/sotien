/* Google Sheets và Apps Script giả lập, đủ để chạy Code.gs trong bài thử. Bắt chước chỗ hay gây lỗi: chữ bị đổi thành công thức, số, ngày; ô quá 50.000 ký tự; vượt số dòng */
const vm = require('vm');
function o(v, text) {
  if (typeof v !== 'string') return v;
  if (v.length > 50000) throw new Error('Ô vượt quá 50000 ký tự');
  if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(v)) v = v.replace(/[\uD800-\uDFFF]/g, '\uFFFD');
  if (v[0] === "'") return v.slice(1);
  if (text) return v;
  if (/^[=+@-]./.test(v)) return isNaN(Number(v)) ? '#ERROR!' : Number(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T12:00:00+07:00');
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}
class Tab {
  constructor(n) { this.n = n; this.d = []; this.max = 1000; this.text = new Set(); }
  getName() { return this.n; }
  getMaxRows() { return this.max; }
  insertRowsAfter(a, k) { this.max += k; }
  deleteRows(r, k) { if (r + k - 1 > this.max || this.max - k < 2) throw new Error('Không xóa được hết dòng'); this.d.splice(r - 1, k); this.max -= k; const t = new Set(); this.text.forEach(x => { if (x < r) t.add(x); else if (x >= r + k) t.add(x - k); }); this.text = t; }
  getLastRow() { for (let i = this.d.length; i; i--) if ((this.d[i - 1] || []).some(x => x !== '' && x != null)) return i; return 0; }
  getLastColumn() { return Math.max(0, ...this.d.map(r => (r || []).length)); }
  setFrozenRows() {} setColumnWidth() {} hideColumns(c, n = 1) { this.an = [c, n]; } getMaxColumns() { return 26; }
  getRange(r, c, nr = 1, nc = 1) {
    const me = this; if (typeof r === 'string') { const x = { }; ['setNumberFormat', 'setDataValidation', 'setNote', 'setFormula', 'setValue', 'setValues', 'setFontWeight', 'getValue'].forEach(k => x[k] = () => x); return x; }
    if (r + nr - 1 > me.max || nr < 1) throw new Error('Tọa độ ngoài phạm vi trang tính');
    const g = {
      setNumberFormat(f) { for (let i = 0; i < nr; i++) if (f === '@') me.text.add(r + i); return g; }, setFontWeight: () => g, setFormula: () => g,
      setValues(v) { if (v.length !== nr || v.some(x => x.length !== nc)) throw new Error('Sai số dòng, cột'); v.forEach((x, i) => { const w = me.d[r - 1 + i] = me.d[r - 1 + i] || []; x.forEach((y, j) => { w[c - 1 + j] = o(y, me.text.has(r + i)); }); }); return g; },
      setValue: v => g.setValues([[v]]),
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const w = me.d[r - 1 + i]; return w && w[c - 1 + j] != null ? w[c - 1 + j] : ''; })),
      getValue: () => g.getValues()[0][0],
      clearContent: () => g.setValues(Array.from({ length: nr }, () => Array(nc).fill('')))
    }; return g;
  }
}
function sheet(src) {
  const tabs = [], props = {}, log = [];
  const ss = { getName: () => 'Sheet thử', getSheetByName: n => tabs.find(t => t.n === n) || null, insertSheet: n => { const t = new Tab(n); tabs.push(t); return t; }, getSheets: () => tabs };
  const nap = src => { const c = { console, Date, SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {} }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => k in props ? props[k] : null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) }, ContentService: { MimeType: {}, createTextOutput: t => ({ setMimeType: () => t }) }, Utilities: { getUuid: () => 'u' + Math.random(), formatDate: d => new Date(+d + 252e5).toISOString().slice(0, 10) }, Session: { getScriptTimeZone: () => 'x' } }; vm.createContext(c); vm.runInContext(src, c); return c; };
  const me = { tabs, props, log, ss, c: nap(src), doiMa(s) { me.c = nap(s); }, post(b) { log.push(b.action); return me.c.doPost({ postData: { contents: JSON.stringify(b) } }); }, tab: n => (ss.getSheetByName(n) || { d: [] }).d.slice(1).filter(r => r && r.some(x => x !== '')) };
  return me;
}
module.exports = { sheet, Tab };
