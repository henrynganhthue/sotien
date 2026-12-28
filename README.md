# Sổ Tiền

App ghi thu chi cá nhân (PWA) cài lên iPhone qua Safari → Chia sẻ → Thêm vào MH chính.

Kho này chỉ chứa mã app. Dữ liệu chỉ lưu trên điện thoại và bản sao trên Google Sheets riêng; không có số liệu cá nhân nào trong kho.

## Bài thử

`node tests/chay.js` chạy app trong Chromium (Playwright) với số giả. Thêm chữ để lọc, ví dụ `node tests/chay.js "khôi phục"`. `tests/sheet-gia.js` giả lập Google Sheets để chạy `Code.gs`; mã trong `Code.gs` phải giống hệt `GS_CODE` trong `index.html`. Ra bản mới thì đổi `APP_VERSION` trong `index.html` và `CACHE` trong `sw.js` cùng số.
