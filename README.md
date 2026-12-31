# Lịch Sử Đảng CSVN — 200 câu + Sổ tay 15 chuyên đề

Mở trực tiếp bằng cách đúp chuột **`index.html`** (chạy offline qua `file://`, không cần cài đặt hay server).

## Cây thư mục

```
lich-su-dang/
├─ index.html                 (giao diện 5 tab: Làm bài / Sổ tay / Lịch sử / Sao lưu / AI Gia sư)
├─ assets/
│  ├─ css/style.css           (toàn bộ giao diện)
│  ├─ js/app.js               (logic app)
│  ├─ js/ai.js                (Gia sư AI: chẩn đoán & tạo câu hỏi qua API)
│  └─ data/
│     ├─ handbook.js          (Sổ tay 15 chuyên đề: HANDBOOK)
│     ├─ questions-base.js    (75 câu gốc: BASE_QUESTIONS, Q01–Q75)
│     └─ questions-ext.js     (125 câu bổ sung: EXT_QUESTIONS, Q76–Q200)
├─ tests/
│  └─ check-data.js          (Node thuần: kiểm tra dữ liệu)
└─ README.md
```

Tất cả vẫn là `<script src="...">` cổ điển và dữ liệu dạng `.js` (`const ... = [...]`), **không dùng `type="module"` hay `fetch()` cho dữ liệu** — nhờ vậy đúp chuột mở `index.html` là chạy được luôn. (Riêng phần Gia sư AI dùng `fetch()` để gọi API của nhà cung cấp AI khi bạn bật nó; không cấu hình thì app hoàn toàn offline.)

## Kho câu hỏi

- Tổng: **200 câu** trắc nghiệm 4 đáp án, phong cách giống bộ 75 câu gốc.
- 125 câu bổ sung được lấy từ ngân hàng đề trắc nghiệm công khai trên **baitaptracnghiem.com** (mục Lịch sử Đảng đại học), lọc trùng với 75 câu gốc, chuẩn hóa theo đúng định dạng câu gốc; phần giải thích ngắn được biên soạn theo nội dung bài.
- Giữ nguyên 75 câu gốc: **Q01–Q75**.
- Bổ sung 125 câu từ ngân hàng đề trắc nghiệm: **Q76–Q200**.
- Phân bố khối: Khối 1 = 62 câu · Khối 2 = 70 câu · Khối 3 = 68 câu.
- Phân bố mức độ: Nhớ 111 · Hiểu 57 · Vận dụng 32.
- Phân bố chuyên đề: s01 6 câu; s02–s12, s14 14 câu; s13, s15 13 câu.
- Định dạng một câu:
  `[id, block(1|2|3), level(0=Nhớ|1=Hiểu|2=Vận dụng), refId(s01..s15), câu hỏi, [4 đáp án], ans(0..3), giải thích]`

### Thêm câu hỏi mở rộng
Vào tab **Sao lưu & Mở rộng** → nhập file `.json` hoặc dán mảng JSON. ID câu mở rộng dùng từ **Q201** trở lên; các ID Q01–Q200 được bảo vệ khỏi ghi đè.
Gói câu mở rộng cũ (nếu trước đây bạn đã nhập ID Q76+) sẽ được tự động chuyển sang Q201+ để không mất dữ liệu và không đè lên kho mới.

## Tiến độ & sao lưu

- Key `localStorage` vẫn là `lsd_75_v4_state`; thêm 2 trường: `qstats` (thống kê từng câu: số lần làm/đúng/sai, chuỗi đúng, lần gần nhất, hạn ôn) và `daily` (số câu/đúng theo ngày). Dữ liệu cũ tự tương thích (thiếu thì mặc định rỗng).
- Dùng **Xuất tiến độ (.json)** / **Nhập tiến độ (.json)** để chuyển máy; file xuất có thêm `__meta` {app, schema: 2, exportedAt}; nhập hỏi xác nhận trước khi ghi đè; validate tiến độ chặt hơn (từng chi tiết lượt làm, qstats, daily).
- Nạp Mã Log chấp nhận mã không pad ("Q7" → "Q07").
- Nút **Xóa toàn bộ tiến độ** vẫn giữ gói câu mở rộng đã nhập.

## Kiểm tra dữ liệu

Chạy `node tests/check-data.js` (Node thuần, không cần cài gì). Kiểm tra 200 câu + 15 chuyên đề: cấu trúc, ID trùng, đáp án trùng, câu trùng, phân bố khối/mức độ/chuyên đề khớp README, handbook hợp lệ. Exit code 1 nếu có lỗi.

## Đưa lên GitHub Pages (dùng trên điện thoại)
App dùng đường dẫn tương đối (`assets/...`) và không cần build nên đẩy thẳng cả thư mục lên GitHub là chạy.

1. Tạo repo mới **Public** trên GitHub, đặt tên không dấu, vd `lich-su-dang`.
2. Upload toàn bộ **nội dung** thư mục dự án (`index.html`, `README.md`, `assets/`, `tests/`) vào gốc repo — không bọc thêm lớp thư mục.
3. Vào **Settings → Pages → Source**: chọn **Deploy from a branch**, Branch `main`, thư mục `/ (root)`, **Save**.
4. Sau ~1–2 phút, mở `https://<tên-người-dùng>.github.io/lich-su-dang/`.
5. Trên điện thoại mở bằng Chrome/Safari rồi **Thêm vào màn hình chính** để dùng như app.

Nếu dùng Git tại máy:

```bash
cd "D:\Tài liệu\LSD\lich-su-dang"
git init
git add .
git commit -m "Lich su Dang 200 cau + AI"
git branch -M main
git remote add origin https://github.com/<tên-github>/lich-su-dang.git
git push -u origin main
```

Lưu ý:

- Tiến độ & câu hỏi mở rộng & chẩn đoán AI lưu trong `localStorage` theo **từng trình duyệt/điện thoại**, không tự đồng bộ. Muốn chuyển máy: tab **Sao lưu & Mở rộng → Xuất tiến độ (.json)** rồi **Nhập** ở máy kia.
- Khóa API AI chỉ lưu ở máy bạn (key `lsd_ai_cfg`), không có trong file xuất tiến độ, không có trên GitHub. Trên điện thoại nên dùng key riêng (tránh lộ nếu máy mượn).

## Các lỗi vặt đã sửa so với bản 1-file cũ

- Bắt đầu bài mới khi có bài làm dở: hỏi xác nhận trước khi ghi đè draft.
- Đồng hồ đếm ngược tự dừng khi rời tab Làm bài / rời cửa sổ trình duyệt, chạy lại khi quay lại; thời gian từng câu cũng không bị cộng nhầm lúc treo.
- Thanh "← Quay lại câu [..]" hiện lại đúng khi ở Sổ tay có câu chờ quay lại.
- Gói câu mở rộng & file tiến độ được validate (đủ 4 đáp án, ans 0..3, block 1..3, level 0..2, refId s01..s15, không trùng ID gốc; mỗi chi tiết lượt làm, qstats, daily).
- Sửa chữ "kho câu từng sai" → "kho câu đang sai"; bỏ dòng thừa trong `showModal`; báo khi `localStorage` bị chặn.
- Bỏ các chữ "75" cứng trong tiêu đề/nút; thêm lựa chọn số câu theo khối: 15 / 25 / 40 / 50 / toàn khối.
- Phím tắt A–D hoặc 1–4, ←/→, F; thêm `?` (hoặc nút ⌨️) mở bảng phím tắt, `Esc` đóng hộp thoại; bỏ qua khi đang gõ trong ô nhập. Nút đánh dấu đã thuộc và luyện nhanh từng chuyên đề vẫn giữ nguyên.

## Tính năng mới (bản nâng cấp)

- 🤖 **Gia sư AI (tab mới)**: chẩn đoán điểm yếu sau mỗi lượt làm và tạo câu hỏi mới — gọi API OpenAI-compatible (OpenAI / Gemini / OpenRouter / Groq / endpoint tùy chọn) thẳng từ trình duyệt, chạy được trên GitHub Pages không cần server.
  - Tab **Lịch sử → Xem lại** có khung "🤖 Gia sư AI" với nút **Phân tích ngay**; kết quả (tóm tắt, điểm mạnh, chuyên đề yếu, lỗ hổng kiến thức, kế hoạch) được lưu kèm lượt làm trong `aiLog` (tối đa 20 mục), có nút **📖 Xem sổ tay**, **🎯 Luyện ngay chuyên đề yếu** và **➕ AI tạo 5 câu** cho chuyên đề đó.
  - Tab **🤖 AI Gia sư**: chọn lượt làm bất kỳ để phân tích lại, bật **Tự động chẩn đoán sau mỗi lần nộp bài**, và **AI tạo câu hỏi mới** theo chuyên đề (3/5/8/10 câu, mức Nhớ/Hiểu/Vận dụng hoặc trộn). Câu mới đi qua kiểm tra định dạng + chống trùng câu đã có rồi mới vào kho (ID từ Q201).
  - Cấu hình API (preset, Base URL, model, key) lưu riêng ở `localStorage` key `lsd_ai_cfg` — **không** đi kèm file Xuất tiến độ. Lịch sử chẩn đoán thì được xuất/nhập cùng tiến độ.
  - **Cổng API không có CORS** (vd. cổng trung gian kiểu kivonel): dùng preset **🔧 Proxy Cloudflare Worker** — app có sẵn mã Worker (thêm CORS, tùy chọn giấu API key trong `SECRET`), hướng dẫn từng bước trong tab AI → 🛠️.
  - **Tiết kiệm token (mặc định bật)**: lược bớt nội dung gửi đi (chỉ 10 câu sai đầu, 3 mục sổ tay/chuyên đề, cắt giải thích) — nên giữ bật khi dùng gói free.
  - Chế độ AI không cấu hình vẫn hoạt động bình thường: mọi tính năng cũ không đổi.

- Giao diện: thêm nút chuyển giao diện Sáng/Tối ở header (id `themeBtn`, icon 🌙/☀️); mặc định theo hệ thống (`prefers-color-scheme`), lựa chọn được lưu ở `localStorage` key `lsd_theme` (khác key tiến độ `lsd_75_v4_state`); không cần mạng.
- Tab AI responsive tới 360px; sửa lỗi dải tab header tràn ngang trên màn hẹp.
- Trạng thái localStorage giữ key `lsd_75_v4_state`; thêm 2 trường: `qstats` (thống kê từng câu: số lần làm/đúng/sai, chuỗi đúng, lần gần nhất, hạn ôn) và `daily` (số câu/đúng theo ngày). Dữ liệu cũ tự tương thích (thiếu thì mặc định rỗng).
- Ôn tập ngắt quãng nhẹ: sau mỗi lần nộp, hạn ôn = thời điểm làm + mốc theo chuỗi đúng liên tiếp (sai → 10 phút; đúng 1 → 1 ngày; đúng 2 → 3 ngày; đúng 3 → 7 ngày; đúng ≥4 → 21 ngày). Chế độ mới trong "Chọn chế độ luyện tập": **⏰ Ôn tập đến hạn** (rút tối đa 30 câu đã đến hạn, ưu tiên câu sai nhiều & lâu chưa gặp). Thẻ thống kê mới "Đến hạn ôn".
- Chế độ luyện tập phản hồi ngay: checkbox **"Phản hồi ngay khi chọn"** (id `chkInst`) — chọn đáp án là hiện ngay đáp án đúng/sai + giải thích + nút mở Sổ tay, khóa đáp án, không tính giờ; kết quả vẫn lưu vào lịch sử với nhãn "🎯 Luyện tập: ...".
- Ưu tiên chọn câu: chưa gặp → câu sai nhiều / chuỗi đúng ngắn / lâu chưa gặp → câu đến hạn → còn lại.
- Sổ tay: tìm kiếm không phân biệt dấu (gõ "cuong linh" ra "Cương lĩnh"); nhiều từ khóa phải khớp tất cả; gợi ý "✨ Đủ điều kiện thuộc" khi chuyên đề có ≥ 6 lượt làm (hoặc đủ số câu nếu ít hơn) và tỉ lệ đúng ≥ 85%.
- Tab Lịch sử: thêm "Chuỗi ngày học", dòng "Hôm nay: đã làm … câu · đúng … · Đang có … câu đến hạn ôn", bảng tỉ lệ đúng theo từng chuyên đề s01–s15. Chỉ nút "Xem lại →" bấm được.
- Bền dữ liệu: draft (bài đang làm) tự lưu mỗi ~5 giây, khi ẩn tab/đóng trang (`visibilitychange`/`pagehide`); cảnh báo rời trang (`beforeunload`) nếu đang làm bài có chọn/gắn cờ. Lưu `localStorage` có debounce; nếu đầy quota thì tự lược lịch sử cũ để vẫn lưu; nộp bài bỏ qua câu không còn trong kho (chống crash).
- Giao diện/tiện ích: tự động theo hệ thống + có nút chuyển giao diện Sáng/Tối, responsive tới 360px, focus-visible, modal đóng bằng Esc + trả focus, toast aria-live, phím tắt `?` (hoặc nút ⌨️) mở bảng phím tắt, `Esc` đóng hộp thoại; phím tắt bỏ qua khi đang gõ trong ô nhập.
