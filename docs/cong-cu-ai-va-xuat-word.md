# Công cụ AI điền dữ liệu thử và xuất báo cáo Word

Gộp từ `ban-giao-ai-va-xuat-word.md` (16/11/2026) và `quy-trinh-du-lieu-thu-ai.md` (06/11/2026), cập nhật 30/12/2026. Bối cảnh chung: `boi-canh-du-an.md`. Việc AI kiểm tra tệp minh chứng của người dùng là tính năng khác: `ai-kiem-tra-minh-chung.md`.

## 1. Công cụ AI điền dữ liệu thử (`/cong-cu-ai`)

Chỉ dùng nội bộ để thử báo cáo, không phải tính năng cho người dùng.

- **Mục đích:** người không rành kỹ thuật chọn doanh nghiệp và PDF báo cáo của họ, bấm **Chạy AI** để tự điền khảo sát, rồi thử xuất báo cáo. Dùng gói miễn phí của Gemini.
- **Luồng:** đọc chữ trong PDF (thư viện `unpdf`) → Gemini ở chế độ JSON (không dùng công cụ tìm kiếm vì gói miễn phí trả 429 khi dùng search grounding) → kiểm tra từng câu: trích dẫn nguyên văn phải có thật trong PDF (loại câu bịa, số không có trong trích dẫn, sửa số trang) → ghi bản nháp vào `localStorage` khóa `esg-studio:draft` → **Nạp vào khảo sát và mở**.
- **Câu AI không tìm thấy được tự chọn phủ định** để khảo sát đủ 100%: Có/Chưa có thành Chưa có; Sự cố, Có/Không thành Không; số liệu, bảng thành Chưa có số liệu; văn bản thành Chưa rõ kèm ghi chú "Báo cáo không nêu thông tin này". Không dùng "Không áp dụng" vì bắt buộc nhập lý do. Giao diện: nền vàng là AI tìm thấy, nền xám là mặc định phủ định, có mục riêng cho câu bị loại.
- **Chống lỗi mạng:** tự thử lại khi lỗi mạng (3 lần), 429 (chờ 65 giây, 1 lần), 500/503/504 (chờ 20, 40, 60 giây). Thông báo lỗi nêu nguyên nhân thật.
- **Mã:** `apps/web/src/server/ai-data/*` (gemini, verify, pdf, prompts, build-draft, run-ai-data), `app/api/ai-data/run/route.ts` (NDJSON stream), `features/ai-data/*` (danh mục 3 doanh nghiệp mẫu: VinUni, SJ1, Toyota Việt Nam; liên kết PDF chưa được tải thử), `app/[locale]/(public)/cong-cu-ai/page.tsx`.

### Cài đặt một lần (người có kỹ thuật làm)

1. Lấy khóa miễn phí tại https://aistudio.google.com/apikey.
2. Trong `apps/web/.env.local` đặt `ENABLE_AI_TOOLS=true` và `GEMINI_API_KEY=<khóa>`; tùy chọn `GEMINI_MODEL` (mẫu trong `.env.example` là `gemini-3.8-flash`).
3. Chạy `pnpm install` rồi `pnpm dev`.
4. **Không bật `ENABLE_AI_TOOLS=true` trên production.** Khi tắt, trang trả 404 (mặc định `false` ở `apps/web/.env.example` và `deploy/web.env.example`).

### Cách dùng hằng ngày

1. Mở `http://localhost:3000/cong-cu-ai`.
2. Chọn một doanh nghiệp trong danh sách, hoặc tự nhập: tên, năm, lĩnh vực, quy mô và đường dẫn PDF (hoặc chọn tệp PDF trên máy). Chưa có PDF thì bấm "Mở Google để tìm tệp PDF".
3. Bấm **Chạy AI**, chờ 1 đến 3 phút.
4. Xem bảng kết quả (nền vàng là AI điền), đối chiếu với báo cáo gốc.
5. Bấm **Nạp vào khảo sát và mở** rồi xuất báo cáo để thử.

### Lưu ý và hạn chế

- Gói miễn phí giới hạn lượt gọi (khoảng 20 lượt mỗi ngày với model mặc định ở thời điểm 11/2026). Gặp 429 thì đợi rồi chạy lại.
- Báo cáo quá dài: mở "Tùy chọn nâng cao" và nhập các trang cần đọc (ví dụ 60-160).
- Việc khớp trích dẫn chỉ đảm bảo AI không bịa chữ, không đảm bảo đúng năm hay đúng phạm vi (tập đoàn so với công ty). Luôn rà soát.
- Chưa làm: đánh dấu dữ liệu AI trong hồ sơ doanh nghiệp; tô vàng câu do AI điền ngay trong màn khảo sát (cần trường đánh dấu trong bản nháp).
- Nút **Điền báo cáo mẫu** ở trang chủ là công cụ khác (`ENABLE_SAMPLE_FILL`, mặc định tắt, không dùng trên production vì làm bẩn dữ liệu khách).

## 2. Hộp thoại tải về và file Word

- Bấm **Tạo báo cáo**: kiểm tra như thường lệ (thiếu thì hiện danh sách). Đủ thì mở `report-download-dialog.tsx` với nút Tải PDF, Tải Word, nhãn "Bản nháp" và khung giải thích lý do, mỗi lý do có nút đi tới chỗ cần điền. **Xem bản nháp** vẫn mở xem trước PDF. Dòng mô tả dưới nút Word nói rõ: nội dung giống PDF nhưng trình bày đơn giản hơn (một cột, mục lục không có số trang), có thể lệch nhẹ; cần đúng bố cục thì dùng PDF. Phần kiểm tra tệp minh chứng chạy trong hộp thoại này: `ai-kiem-tra-minh-chung.md`.
- Hook `use-report-export.ts`: `exportReport`, `downloadReport(format)`. `create-report.ts` có `createReportBlob` (PDF) và `createReportDocxBlob` (Word) dùng chung `prepareReport`.
- Word: `report/generate-docx.ts`, thư viện `docx` 9.5.1, dựng từ cùng `ReportModel` với PDF; bảng dùng độ rộng cố định theo DXA.
- PDF và Word dùng chung `report/section-flags.ts` (cờ `has*`) nên mục nào PDF bỏ thì Word cũng bỏ, và danh sách mục lục dùng chung `report/toc.ts`. Word có thêm: trang Về báo cáo, trang Bản đồ nội dung (không số trang), trang Khung ESG và SDG dạng bảng, chữ "ESG REPORT ONLINE" ở đầu trang, sơ đồ chuỗi cung ứng và dòng thời gian kế hoạch (bảng Word chỉnh sửa được), huy hiệu trụ cột E/S/G ở đầu mỗi trụ cột.
- **Vẫn khác PDF (không thể giống 100% trong Word):** mục lục không có số trang; không có dải 3 bước ghim đáy trang; bố cục 2 cột thành 1 cột; bìa không tràn mép giấy; biểu đồ cột là ảnh; ngắt trang do Word quyết định.
- Khi cần kiểm tra Word trong môi trường Claude: dựng bundle bằng esbuild (`--format=esm --external:buffer`), chạy trong Chromium qua Playwright, mở bằng LibreOffice để xem ảnh.
