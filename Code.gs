/**
 * SỔ TIỀN – mã Apps Script đồng bộ app với Google Sheets
 *
 * CÁCH CÀI (làm 1 lần, trên máy tính):
 *  1. Tạo một Google Sheet mới (ví dụ tên "So Tien").
 *  2. Menu Tiện ích mở rộng → Apps Script. Xóa nội dung có sẵn, dán toàn bộ mã này vào, bấm Lưu.
 *  3. Mã bí mật (TOKEN): không cần sửa. Lần kết nối đầu, app tự tạo một mã ngẫu nhiên và Sheet ghi nhớ mã đó;
 *     từ đó chỉ app có mã này mới đọc, ghi được. Đổi điện thoại hoặc cài lại app: chạy hàm resetToken một lần rồi kết nối lại.
 *  4. Trên thanh công cụ chọn hàm "setup" → Chạy → Cấp quyền truy cập (chọn tài khoản Google của anh,
 *     nếu hiện "Google chưa xác minh ứng dụng này" thì bấm Nâng cao → Đi tới … (không an toàn)).
 *     Hàm setup tạo các tab: GiaoDich, TaiKhoan, HangMuc, ChoNhap, TongHop, TheTinDung, UuDai, Quy, QuyGiaoDich, NoVay, CaiDat.
 *     (Nâng cấp từ bản cũ: chạy lại setup một lần để có các tab và định dạng mới.)
 *  5. Triển khai → Tùy chọn triển khai mới → biểu tượng bánh răng → Ứng dụng web:
 *       - Thực thi dưới dạng: Tôi
 *       - Người có quyền truy cập: Bất kỳ ai
 *     → Triển khai → sao chép "URL ứng dụng web" (kết thúc bằng /exec).
 *  6. Mở app → Khác → Đồng bộ Google Sheets → dán URL → Kiểm tra kết nối (để trống ô mã bí mật).
 *
 * Mỗi lần sửa mã này, phải Triển khai → Quản lý triển khai → biểu tượng bút → Phiên bản: Mới → Triển khai,
 * nếu không URL cũ vẫn chạy mã cũ.
 */

// Để trống: app tự tạo mã ở lần kết nối đầu (lưu trong Thuộc tính tập lệnh SOTIEN_TOKEN).
// Nếu muốn tự đặt mã thì ghi vào đây và nhập đúng mã đó trong app.
var TOKEN = '';

function storedToken() {
  var p = PropertiesService.getScriptProperties().getProperty('SOTIEN_TOKEN');
  if (p) return p;
  if (TOKEN && TOKEN !== 'doi-ma-bi-mat-nay') return TOKEN;
  return '';
}

// Chạy hàm này khi đổi điện thoại / cài lại app: xóa mã cũ để app mới kết nối lại.
function resetToken() {
  PropertiesService.getScriptProperties().deleteProperty('SOTIEN_TOKEN');
}

var SHEET_TX = 'GiaoDich';
var SHEET_ACC = 'TaiKhoan';
var SHEET_CAT = 'HangMuc';
var SHEET_INBOX = 'ChoNhap';
var SHEET_SUM = 'TongHop';
var SHEET_CARD = 'TheTinDung';
var SHEET_RULE = 'UuDai';

// GiaoDich: A Mã, B Ngày, C Loại, D Số tiền, E Tài khoản, F Đến tài khoản, G Đối tượng, H Hạng mục cha, I Hạng mục con, J Ghi chú, K Nguồn, L Tạo lúc, M Cập nhật lúc, N Đã xóa, O Cho ai, P Sự kiện, Q Nhóm, R Thời điểm, S Quỹ
var TX_HEADER = ['Mã', 'Ngày', 'Loại', 'Số tiền', 'Tài khoản', 'Đến tài khoản', 'Đối tượng', 'Hạng mục cha', 'Hạng mục con', 'Ghi chú', 'Nguồn', 'Tạo lúc', 'Cập nhật lúc', 'Đã xóa', 'Cho ai', 'Sự kiện', 'Nhóm', 'Thời điểm', 'Quỹ'];
var SHEET_FUND = 'Quy';
var SHEET_FMOVE = 'QuyGiaoDich';
var SHEET_LOAN = 'NoVay';
var SHEET_SET = 'CaiDat';
var SET_HEADER = ['Mục', 'Giá trị'];
var FUND_HEADER = ['Mã', 'Quỹ', 'Loại', 'Mục tiêu', 'Số dư', 'Đã ẩn'];
var FMOVE_HEADER = ['Mã', 'Ngày', 'Quỹ', 'Số tiền', 'Nguồn', 'Ghi chú', 'Đã xóa'];
var LOAN_HEADER = ['Mã', 'Khoản vay', 'Bên cho vay', 'Số tiền vay', 'Lãi suất %/năm', 'Kỳ hạn tháng', 'Giải ngân', 'Ngày trả', 'Trả mỗi tháng', 'Dư nợ', 'Trả trước hạn'];
var ACC_HEADER = ['Mã', 'Tên', 'Loại', 'Số dư đầu', 'Đã ẩn'];
var CAT_HEADER = ['Mã', 'Tên', 'Loại', 'Hạng mục cha', 'Đã ẩn'];
// ChoNhap: A Trạng thái, B Ngày, C Loại, D Số tiền, E Tài khoản, F Đến tài khoản, G Đối tượng, H Hạng mục, I Ghi chú, J Hành động, K Mã giao dịch cần sửa/xóa, L Mã, M Xử lý lúc
var INBOX_HEADER = ['Trạng thái', 'Ngày', 'Loại', 'Số tiền', 'Tài khoản', 'Đến tài khoản', 'Đối tượng', 'Hạng mục', 'Ghi chú', 'Hành động', 'Mã giao dịch cần sửa/xóa', 'Mã', 'Xử lý lúc'];
var CARD_HEADER = ['Mã', 'Tên thẻ', 'Hạn mức', 'Ngày sao kê', 'Ngày đến hạn', 'Ngày phát hành', 'Phí thường niên', 'Chi tối thiểu/năm thẻ để miễn phí', 'Hoàn tiền tính theo', 'Trần hoàn cả thẻ/kỳ', 'Chi tối thiểu/kỳ để được hoàn', 'Ghi chú', 'Đã ẩn'];
var RULE_HEADER = ['Mã thẻ', 'Tên thẻ', 'Áp dụng cho', 'Tỷ lệ hoàn (%)', 'Trần hoàn/kỳ (0 = không trần)'];
var TYPES = ['Chi', 'Thu', 'Chuyển', 'Cho vay', 'Thu nợ', 'Đi vay', 'Trả nợ'];

/* ---------- Chạy 1 lần để tạo các tab ---------- */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tx = getOrCreate(ss, SHEET_TX, TX_HEADER);
  tx.getRange('B2:B').setNumberFormat('dd/mm/yyyy');
  tx.getRange('D2:D').setNumberFormat('#,##0');
  tx.setColumnWidth(1, 90);
  getOrCreate(ss, SHEET_ACC, ACC_HEADER).getRange('D2:D').setNumberFormat('#,##0');
  getOrCreate(ss, SHEET_CAT, CAT_HEADER);
  var card = getOrCreate(ss, SHEET_CARD, CARD_HEADER);
  card.getRange('C2:C').setNumberFormat('#,##0');
  card.getRange('G2:H').setNumberFormat('#,##0');
  card.getRange('J2:K').setNumberFormat('#,##0');
  card.getRange('F2:F').setNumberFormat('dd/mm/yyyy');
  getOrCreate(ss, SHEET_RULE, RULE_HEADER).getRange('E2:E').setNumberFormat('#,##0');
  getOrCreate(ss, SHEET_FUND, FUND_HEADER).getRange('D2:E').setNumberFormat('#,##0');
  var fm = getOrCreate(ss, SHEET_FMOVE, FMOVE_HEADER);
  fm.getRange('B2:B').setNumberFormat('dd/mm/yyyy');
  fm.getRange('D2:D').setNumberFormat('#,##0');
  var ln = getOrCreate(ss, SHEET_LOAN, LOAN_HEADER);
  ln.getRange('D2:D').setNumberFormat('#,##0');
  ln.getRange('I2:J').setNumberFormat('#,##0');
  ln.getRange('G2:G').setNumberFormat('dd/mm/yyyy');
  getOrCreate(ss, SHEET_SET, SET_HEADER);

  var inbox = getOrCreate(ss, SHEET_INBOX, INBOX_HEADER);
  inbox.getRange('B2:B').setNumberFormat('dd/mm/yyyy');
  inbox.getRange('D2:D').setNumberFormat('#,##0');
  var ruleType = SpreadsheetApp.newDataValidation().requireValueInList(TYPES, true).setAllowInvalid(true).build();
  inbox.getRange('C2:C').setDataValidation(ruleType);
  var ruleAct = SpreadsheetApp.newDataValidation().requireValueInList(['thêm', 'sửa', 'xóa'], true).setAllowInvalid(true).build();
  inbox.getRange('J2:J').setDataValidation(ruleAct);
  inbox.getRange('A1').setNote('Để trống = chờ app nhập. App sẽ ghi "done" hoặc "error: …". Muốn nhập lại một dòng lỗi: xóa ô Trạng thái của dòng đó.');
  inbox.getRange('G1').setNote('Tên người, chỉ dùng cho Cho vay / Thu nợ / Đi vay / Trả nợ.');
  inbox.getRange('H1').setNote('Ghi "Hạng mục cha > Hạng mục con" hoặc chỉ tên hạng mục con. Tên phải khớp tab HangMuc. Bỏ trống với Chuyển và vay nợ.');
  inbox.getRange('J1').setNote('thêm (mặc định), sửa hoặc xóa. Với sửa/xóa, điền Mã giao dịch lấy từ cột A tab GiaoDich.');

  var sum = getOrCreate(ss, SHEET_SUM, ['Tháng', 'Thu', 'Chi tiêu', 'Trả nợ vay', 'Còn lại']);
  var sumOld = sum.getLastRow() >= 2 && String(sum.getRange('C1').getValue()) === 'Chi'; // tab tạo trước bản 2.7: ghi lại tiêu đề và công thức
  if (sumOld || sum.getLastRow() < 2) {
    sum.getRange('A2').setFormula('=DATE(YEAR(TODAY())-1,1,1)');
    for (var r = 3; r <= 25; r++) sum.getRange(r, 1).setFormula('=EDATE(A' + (r - 1) + ',1)');
    // Chi tiêu không gồm trả nợ vay; trả nợ vay = gốc (Chuyển từ tài khoản khác vào tài khoản loại Khoản vay) + lãi (khoản Chi nhóm "Trả nợ")
    for (var i = 2; i <= 25; i++) {
      var per = SHEET_TX + '!$N:$N,FALSE,' + SHEET_TX + '!$B:$B,">="&$A' + i + ',' + SHEET_TX + '!$B:$B,"<"&EDATE($A' + i + ',1)';
      sum.getRange(i, 2).setFormula('=SUMIFS(' + SHEET_TX + '!$D:$D,' + SHEET_TX + '!$C:$C,"Thu",' + per + ')');
      sum.getRange(i, 3).setFormula('=SUMIFS(' + SHEET_TX + '!$D:$D,' + SHEET_TX + '!$C:$C,"Chi",' + SHEET_TX + '!$Q:$Q,"<>Trả nợ",' + per + ')');
      sum.getRange(i, 4).setFormula('=LET(v,IFERROR(FILTER(' + SHEET_ACC + '!$B$2:$B,' + SHEET_ACC + '!$C$2:$C="Khoản vay"),"~"),SUMIFS(' + SHEET_TX + '!$D:$D,' + SHEET_TX + '!$C:$C,"Chi",' + SHEET_TX + '!$Q:$Q,"Trả nợ",' + per + ')+SUMPRODUCT((' + SHEET_TX + '!$C$2:$C="Chuyển")*(' + SHEET_TX + '!$N$2:$N=FALSE)*(' + SHEET_TX + '!$B$2:$B>=$A' + i + ')*(' + SHEET_TX + '!$B$2:$B<EDATE($A' + i + ',1))*ISNUMBER(MATCH(' + SHEET_TX + '!$F$2:$F,v,0))*ISNA(MATCH(' + SHEET_TX + '!$E$2:$E,v,0)),' + SHEET_TX + '!$D$2:$D))');
      sum.getRange(i, 5).setFormula('=B' + i + '-C' + i + '-D' + i);
    }
    sum.getRange('A2:A25').setNumberFormat('mm/yyyy');
    sum.getRange('B2:E25').setNumberFormat('#,##0');
    // Bảng chi theo hạng mục cha của một tháng chọn ở ô G1
    sum.getRange('F1').setValue('Tháng xem (sửa ô G1)');
    sum.getRange('G1').setFormula('=DATE(YEAR(TODAY()),MONTH(TODAY()),1)').setNumberFormat('mm/yyyy');
    sum.getRange('F3').setValue('Hạng mục cha (Chi tiêu)');
    sum.getRange('G3').setValue('Số tiền');
    sum.getRange('F4').setFormula('=IFERROR(SORT(UNIQUE(FILTER(' + SHEET_CAT + '!$B:$B,' + SHEET_CAT + '!$C:$C="Chi",' + SHEET_CAT + '!$D:$D="",' + SHEET_CAT + '!$E:$E=FALSE))),"")');
    sum.getRange('G4').setFormula('=MAP(F4:F,LAMBDA(c,IF(c="",,SUMIFS(' + SHEET_TX + '!$D:$D,' + SHEET_TX + '!$H:$H,c,' + SHEET_TX + '!$C:$C,"Chi",' + SHEET_TX + '!$Q:$Q,"<>Trả nợ",' + SHEET_TX + '!$N:$N,FALSE,' + SHEET_TX + '!$B:$B,">="&$G$1,' + SHEET_TX + '!$B:$B,"<"&EDATE($G$1,1)))))');
    sum.getRange('G4:G').setNumberFormat('#,##0');
    sum.getRange('F1:G3').setFontWeight('bold');
    // Vay nợ còn lại theo người
    sum.getRange('I3').setValue('Đối tượng');
    sum.getRange('J3').setValue('Còn phải thu');
    sum.getRange('K3').setValue('Còn phải trả');
    sum.getRange('I4').setFormula('=IFERROR(SORT(UNIQUE(FILTER(' + SHEET_TX + '!$G:$G,' + SHEET_TX + '!$G:$G<>"",' + SHEET_TX + '!$N:$N=FALSE))),"")');
    sum.getRange('J4').setFormula('=MAP(I4:I,LAMBDA(p,IF(p="",,SUMIFS(' + SHEET_TX + '!$D:$D,' + SHEET_TX + '!$G:$G,p,' + SHEET_TX + '!$C:$C,"Cho vay",' + SHEET_TX + '!$N:$N,FALSE)-SUMIFS(' + SHEET_TX + '!$D:$D,' + SHEET_TX + '!$G:$G,p,' + SHEET_TX + '!$C:$C,"Thu nợ",' + SHEET_TX + '!$N:$N,FALSE))))');
    sum.getRange('K4').setFormula('=MAP(I4:I,LAMBDA(p,IF(p="",,SUMIFS(' + SHEET_TX + '!$D:$D,' + SHEET_TX + '!$G:$G,p,' + SHEET_TX + '!$C:$C,"Đi vay",' + SHEET_TX + '!$N:$N,FALSE)-SUMIFS(' + SHEET_TX + '!$D:$D,' + SHEET_TX + '!$G:$G,p,' + SHEET_TX + '!$C:$C,"Trả nợ",' + SHEET_TX + '!$N:$N,FALSE))))');
    sum.getRange('J4:K').setNumberFormat('#,##0');
    sum.getRange('I3:K3').setFontWeight('bold');
    if (sumOld) sum.getRange('A1:E1').setValues([['Tháng', 'Thu', 'Chi tiêu', 'Trả nợ vay', 'Còn lại']]).setFontWeight('bold'); // ghi sau cùng: lỡ dứt giữa chừng thì chạy lại vẫn sửa tiếp
  }
  // Xóa tab "Sheet1"/"Trang tính1" trống nếu có
  var first = ss.getSheets()[0];
  if (first.getLastRow() === 0 && first.getName() !== SHEET_TX && ss.getSheets().length > 1) ss.deleteSheet(first);
}

/* ---------- Điểm vào của web app ---------- */
function doGet(e) {
  return out({ ok: true, message: 'Sổ Tiền: web app đang chạy. Hãy đồng bộ từ app.' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var cur = storedToken();
    if (!cur) {
      // Lần kết nối đầu: ghi nhớ mã do app tạo
      if (!body.token || String(body.token).length < 24) return out({ ok: false, error: 'Chưa có mã bí mật. Hãy cập nhật app lên bản 2.0.' });
      PropertiesService.getScriptProperties().setProperty('SOTIEN_TOKEN', String(body.token));
      cur = String(body.token);
    }
    if (body.token !== cur) return out({ ok: false, error: 'Sai mã bí mật: Sheet đang nối với một máy khác. Nếu anh vừa đổi máy, mở Apps Script, chạy hàm resetToken rồi kết nối lại.' });
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    switch (body.action) {
      case 'ping': return out({ ok: true, sheet: ss.getName() });
      case 'push': return out(push(ss, body));
      case 'pull': return out(pull(ss));
      case 'ack': return out(ack(ss, body.items || []));
      default: return out({ ok: false, error: 'Hành động không hợp lệ: ' + body.action });
    }
  } catch (err) {
    return out({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- App gửi dữ liệu lên (push) ---------- */
function push(ss, body) {
  var sh = getOrCreate(ss, SHEET_TX, TX_HEADER);
  var last = sh.getLastRow();
  var index = {};
  if (last > 1) {
    var ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) if (ids[i][0] !== '') index[String(ids[i][0])] = i + 2;
  }
  var appendRows = [];
  var updated = 0;
  var list = body.transactions || [];
  for (var k = 0; k < list.length; k++) {
    var t = list[k];
    var row = [String(t.id), toDate(t.date), t.typeLabel || '', Number(t.amount) || 0, t.account || '', t.toAccount || '', t.person || '',
      t.catParent || '', t.catChild || '', t.note || '', t.source || '', t.createdAt || '', t.updatedAt || '', !!t.deleted,
      t.forWho || '', t.event || '', t.needLabel || '', t.freqLabel || '', t.fund || ''];
    if (index[String(t.id)]) {
      sh.getRange(index[String(t.id)], 1, 1, row.length).setValues([row]);
      updated++;
    } else if (!t.deleted) {
      appendRows.push(row); // giao dịch xóa trước khi kịp đồng bộ thì không thêm dòng
    }
  }
  if (appendRows.length) {
    sh.getRange(sh.getLastRow() + 1, 1, appendRows.length, TX_HEADER.length).setValues(appendRows);
  }
  if (body.accounts) {
    var accs = body.accounts.map(function (a) { return [String(a.id), a.name || '', a.typeLabel || '', Number(a.openingBalance) || 0, !!a.archived]; });
    writeSnapshot(ss, SHEET_ACC, ACC_HEADER, accs);
  }
  if (body.categories) {
    var cats = body.categories.map(function (c) { return [String(c.id), c.name || '', c.kindLabel || '', c.parentName || '', !!c.archived]; });
    writeSnapshot(ss, SHEET_CAT, CAT_HEADER, cats);
  }
  if (body.cards) {
    var cardRows = body.cards.map(function (c) { return [String(c.id), c.name || '', Number(c.limit) || 0, Number(c.stmtDay) || '', Number(c.dueDay) || '', c.issueDate ? toDate(c.issueDate) : '', Number(c.annualFee) || 0, Number(c.feeWaiverMin) || 0, c.cbPeriodLabel || '', Number(c.cbCap) || 0, Number(c.cbMin) || 0, c.note || '', !!c.archived]; });
    writeSnapshot(ss, SHEET_CARD, CARD_HEADER, cardRows);
    var ruleRows = (body.rules || []).map(function (r) { return [String(r.cardId), r.cardName || '', r.scope || '', Number(r.rate) || 0, Number(r.cap) || 0]; });
    writeSnapshot(ss, SHEET_RULE, RULE_HEADER, ruleRows);
  }
  if (body.v2) {
    writeSnapshot(ss, SHEET_FUND, FUND_HEADER, (body.v2.funds || []).map(function (f) { return [String(f.id), f.name || '', f.kindLabel || '', Number(f.target) || 0, Number(f.balance) || 0, !!f.archived]; }));
    writeSnapshot(ss, SHEET_FMOVE, FMOVE_HEADER, (body.v2.fundMoves || []).map(function (m) { return [String(m.id), toDate(m.date), m.fund || '', Number(m.amount) || 0, m.source || '', m.note || '', !!m.deleted]; }));
    if (body.v2.settings) writeSnapshot(ss, SHEET_SET, SET_HEADER, body.v2.settings.map(function (r) { var v = r[1] == null ? '' : r[1]; if (typeof v === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(v)) v = "'" + v; return [String(r[0]), v]; })); // ngày giữ dạng chữ YYYY-MM-DD
    writeSnapshot(ss, SHEET_LOAN, LOAN_HEADER, (body.v2.loans || []).map(function (l) { return [String(l.id), l.name || '', l.lender || '', Number(l.principal) || 0, Number(l.rate) || 0, Number(l.termMonths) || 0, l.startDate ? toDate(l.startDate) : '', Number(l.payDay) || '', Number(l.monthly) || 0, Number(l.balance) || 0, l.prepay || '']; }));
  }
  return { ok: true, added: appendRows.length, updated: updated };
}

function writeSnapshot(ss, name, header, rows) {
  var sh = getOrCreate(ss, name, header);
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, header.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setValues(rows);
}

/* ---------- App lấy các dòng chờ nhập (pull) ---------- */
function pull(ss) {
  var sh = getOrCreate(ss, SHEET_INBOX, INBOX_HEADER);
  var last = sh.getLastRow();
  var items = [];
  if (last < 2) return { ok: true, items: items };
  var vals = sh.getRange(2, 1, last - 1, INBOX_HEADER.length).getValues();
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var row = i + 2;
    if (String(r[0]).trim() !== '') continue;                 // đã xử lý hoặc đang lỗi
    if (String(r[1]).trim() === '' && String(r[3]).trim() === '' && String(r[10]).trim() === '') continue; // dòng trống
    var id = String(r[11]).trim();
    if (!id) { id = Utilities.getUuid(); sh.getRange(row, 12).setValue(id); }
    items.push({
      id: id,
      date: dateToStr(r[1]),
      type: String(r[2]).trim(),
      amount: Number(r[3]) || 0,
      account: String(r[4]).trim(),
      toAccount: String(r[5]).trim(),
      person: String(r[6]).trim(),
      category: String(r[7]).trim(),
      note: String(r[8]).trim(),
      action: String(r[9]).trim() || 'thêm',
      targetId: String(r[10]).trim()
    });
  }
  return { ok: true, items: items };
}

/* ---------- App báo đã xử lý xong từng dòng (ack) ---------- */
function ack(ss, items) {
  var sh = getOrCreate(ss, SHEET_INBOX, INBOX_HEADER);
  var last = sh.getLastRow();
  if (last < 2) return { ok: true, marked: 0 };
  var ids = sh.getRange(2, 12, last - 1, 1).getValues();
  var map = {};
  for (var i = 0; i < ids.length; i++) if (ids[i][0] !== '') map[String(ids[i][0])] = i + 2;
  var now = new Date();
  var marked = 0;
  for (var k = 0; k < items.length; k++) {
    var row = map[String(items[k].id)];
    if (!row) continue;
    sh.getRange(row, 1).setValue(items[k].status || 'done');
    sh.getRange(row, 13).setValue(now);
    marked++;
  }
  return { ok: true, marked: marked };
}

/* ---------- Tiện ích ---------- */
function getOrCreate(ss, name, header) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < header.length) {
    // Tab tạo từ bản cũ: bổ sung tiêu đề các cột mới
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  }
  return sh;
}

// 'YYYY-MM-DD' -> Date (12:00 trưa theo múi giờ của script, tránh lệch ngày)
function toDate(s) {
  var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s || '';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

// Date hoặc chuỗi -> 'YYYY-MM-DD'
function dateToStr(v) {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var s = String(v || '').trim();
  var m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  var m2 = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m2) return m2[1] + '-' + ('0' + m2[2]).slice(-2) + '-' + ('0' + m2[3]).slice(-2);
  return s;
}
