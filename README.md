# Sổ Tiền

App ghi thu chi cá nhân (PWA) cài lên iPhone qua Safari → Chia sẻ → Thêm vào MH chính.

Kho này chỉ chứa mã app. Dữ liệu chỉ lưu trên điện thoại và bản sao trên Google Sheets riêng; không có số liệu cá nhân nào trong kho.

## Bài thử

`node tests/chay.js` chạy app trong Chromium (Playwright) với số giả. Thêm chữ để lọc, ví dụ `node tests/chay.js "khôi phục"`. `tests/sheet-gia.js` giả lập Google Sheets để chạy `Code.gs`; mã trong `Code.gs` phải giống hệt `GS_CODE` trong `index.html`.

## Sửa mã

Sửa trong `src/`, không sửa thẳng `index.html`:

- `src/tinh.js`: phần tính toán, không đụng màn hình. Chạy riêng được trong Node bằng `tests/tinh-node.js`.
- `src/giao-dien.js`: màn hình, lưu dữ liệu, đồng bộ. `src/logo.js`: hình logo. `src/khung.html`: khung trang và kiểu chữ, màu.
- `Code.gs`: mã Apps Script, được chép vào app.

Sửa xong chạy `node ghep.js`: ghép tất cả thành một `index.html` và ghi số bản vào `sw.js`. Điện thoại chỉ tải một file nên không bao giờ có cảnh nửa bản cũ nửa bản mới. Ra bản mới thì đổi `APP_VERSION` ở đầu `src/tinh.js`.
