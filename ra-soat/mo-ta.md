# Sổ Tiền 2.47.0, đợt 7: chi khi nghỉ hưu
Quy tắc đã chốt sau 2 vòng:
1. Mốc: tháng đầu sau khi cả nhà nghỉ (tháng > N.last). Trước mốc tính y như cũ.
2. Phần chỉnh nằm riêng ở settings.forecast.pen.adj, khóa b: r: u: p: need flex. Khoản gốc không đổi. Khoản gốc đã xóa thì bỏ qua.
3. Đổi nhịp: lần gần nhất trước mốc + nhịp mới; vẫn trước mốc thì cùng tháng ở lần đầu từ mốc; chưa có lần nào thì giữ lần đầu đã khai. Khoản một lần không thành lặp lại.
4. Nạp quỹ sau mốc = nạp cũ x (chi năm sau chỉnh / chi năm gốc), chỉ tính khoản lặp lại (định kỳ, chưa biết trước, khoản lớn lặp lại). Quỹ chưa khai khoản lặp lại thì theo mức chỉnh riêng (p:).
5. Tổng chi tự nhập (C.spend) vẫn được ưu tiên; có nút chia hai dòng, tổng không đổi.
6. Khoản lớn và khoản định kỳ xét theo tháng tới hạn thật; phần chưa biết trước, mức nạp, Thiết yếu, Linh hoạt xét theo tháng của kỳ lương.
7. Khoản lặp lại hoãn được mà tới mốc vẫn chưa mua, đã chọn bỏ: thôi, không chờ nữa.

Đã thử: 173 bài đúng. So bản 2.46 và 2.47 trên 400 cấu hình giả ngẫu nhiên không chỉnh gì (157.023 kỳ): 0 khác. 400 cấu hình đã nghỉ hưu, chỉnh ngẫu nhiên, so với bản cũ sửa thẳng khoản gốc: tiền cần để dành giống hết; Dự báo khác 39 cấu hình, đều là quỹ bị bỏ hết khoản đã khai nhưng còn phần chưa biết trước: bản mới cho lấy phần dư của quỹ khi thiếu tiền và giữ lại 12 kỳ chưa biết trước, bản cũ thì khóa cả quỹ vì coi như chưa khai khoản nào.

Vòng 2, đã sửa:
- ChatGPT nêu khoản một lần có ngày trước khi nghỉ mà bị hoãn. Chọn một quy tắc chung cho cả ba nơi: khoản một lần có ngày trước hoặc đúng tháng nghỉ không thuộc phần chỉnh (không hiện ở màn chỉnh, forecastIn và penHouse đều bỏ qua phần chỉnh). Muốn bỏ thì sửa hoặc xóa khoản gốc, vì đó là kế hoạch của lúc còn đi làm. Bài thử mới: hai vợ chồng, mua xe 3/2036, chồng nghỉ 6/2034, vợ nghỉ 6/2038. Lưu ý: ở ví dụ 3/2047 một người nghỉ 6/2048, penHouse không trừ khoản này vì chỉ tính từ tháng sau khi người đầu tiên nghỉ (if(m<from)continue).
- Gemini nêu năm gốc trong penBigOn lấy từ c.ym: đổi sang penBigMon(c,0). (Trong app, c.ym luôn suy ra từ c.date.)
