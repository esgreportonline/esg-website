# AI kiểm tra tệp minh chứng

Trạng thái (26/12/2026): **giai đoạn 1 xong** (kiểm tra khi tải lên, hiện trạng thái trên thẻ câu hỏi, đã lên production). **Giai đoạn 2 xong** (đưa kết quả vào báo cáo PDF và Word, mục 8). **Giai đoạn 3 xong** (trang quản trị Minh chứng, ghi đè, công tắc và giới hạn ngày, mục 9; không làm bộ ca thử riêng vì AI tự đọc câu hỏi và minh chứng để đánh giá).

## 0. Luồng mới (giai đoạn 4, backend xong ngày 26/12/2026, web xong ngày 27/12/2026)

- AI chạy **một lượt khi người dùng bấm Tạo hoặc Xuất báo cáo**, không chạy lúc tải lên. Tải lên chỉ giữ tệp, ghi `unchecked/awaiting_report` (hoặc `ai_unavailable` nếu AI tắt).
- Người đã đăng nhập: `POST /evidence/reviews` với `{ reportCode }` đưa mọi tệp `unchecked` (chưa ghi đè, dưới 5 lượt) của báo cáo vào hàng đợi, trả `{ queued, reserved }`.
- Người chưa đăng nhập: tệp ở trình duyệt, gửi qua `POST /evidence/screen/start` (xin phiếu, báo số tệp), `POST /evidence/screen` (từng tệp, trả `{status, reason}`), `POST /evidence/screen/finish` (hoàn lượt chưa dùng). Không lưu tệp, không ghi cơ sở dữ liệu; người dùng được nhận diện bằng băm IP. Quản trị không thấy các tệp này.
- **Giữ chỗ trọn bộ**: hạn mức (hệ thống + người hoặc IP) được trừ trước cho cả lượt. Không đủ cho cả lượt thì không tệp nào được kiểm tra, tất cả ghi `ai_quota`, `reserved=false`; không bao giờ kiểm tra dở dang. Lượt không dùng hết, hoặc lần gọi AI lỗi, được hoàn lại. Phiếu chưa `finish` thì không hoàn.
- Chuỗi model: danh sách model có thứ tự (trang quản trị), mỗi model giãn cách `spacingMs` giữa hai lần gọi (mặc định 4,5 giây, khoảng 13 lần mỗi phút), gặp 429 thì model nghỉ 60 giây, 5 phút, 30 phút rồi chuyển model kế; chờ tối đa 5 phút (màn hình chưa đăng nhập 120 giây vì proxy cắt ở 180 giây).
- Hạn mức mặc định: 300 tệp mỗi IP, 300 mỗi người, 2000 toàn hệ thống mỗi 24 giờ. Tính theo **tệp**, không theo báo cáo.
- Lưu ý một tiến trình API: phiếu, nhịp gọi và thời gian nghỉ model nằm trong bộ nhớ.
- Web: mọi tệp được đăng ký ngay khi thêm (`register`, trạng thái `unchecked/awaiting_report`); người đã xác minh email thì tệp còn được tải lên máy chủ. Khi bấm Tạo báo cáo, `runPass` gọi `POST /evidence/reviews` cho tệp đã lưu và `screen/start` + `screen` + `screen/finish` cho tệp chưa lưu (người chưa đăng nhập), hiện thanh tiến trình "Đang kiểm tra minh chứng (x/y)". Xem trước không chạy AI.
- Kết quả hợp lệ/không hợp lệ được nhớ theo khóa câu hỏi + tên + dung lượng + ngày sửa, nên thêm lại cùng tệp không tốn lượt. Lỗi AI không chặn xuất báo cáo, tệp ở lại `unchecked`.
- Nút Kiểm tra lại với tệp chưa lưu dùng `screen/start` với count 1.
- Đổi ngôn ngữ (27/12/2026): `LanguageSwitcher` không còn đi qua hộp thoại rời trang. Nó gọi `runLocaleSwitchHandler()`, màn hình khảo sát tự lưu nháp (nếu có thay đổi) và gửi tệp minh chứng, logo, trạng thái kiểm tra vào kho trong bộ nhớ `survey/lib/locale-handoff.ts` (sống 60 giây qua điều hướng); trang mới nạp lại kho này khi dựng. Tải lại trang hoặc rời bằng liên kết vẫn mất tệp và vẫn có hộp thoại.
- Sửa 28/12/2026: bỏ hộp thoại xác nhận email khi tải tệp minh chứng (hộp thoại chỉ còn mở từ khung bản nháp). Chữ cho người dùng (thẻ tệp và báo cáo) không nhắc AI hay kỹ thuật: tệp hợp lệ ghi "Đã đính kèm; đã kiểm tra", tệp chưa kiểm tra (hết hạn mức, lỗi, tắt) ghi "Đã đính kèm; chưa kiểm tra", câu chỉ có tệp bị loại ghi "Minh chứng tải lên chưa hợp lệ". Khung báo cáo đổi tên "Chưa có xác nhận bên ngoài"; các câu cảnh báo chung dùng "kiểm chứng bởi tổ chức bên ngoài" thay cho "xác minh độc lập".
- Nút **Vẫn đưa vào báo cáo** trên thẻ tệp bị loại (không hiện khi nhân viên đã từ chối, có **Hoàn tác**): `EvidenceReviewState.included`, `statusOf` trả `unchecked` cho tệp đó nên báo cáo ghi "chưa kiểm tra". Chỉ lưu ở trình duyệt, trang quản trị vẫn thấy kết quả "Không hợp lệ".
- Hộp thoại Tải báo cáo có mục thu gọn "Minh chứng tải lên chưa hợp lệ (N)" liệt kê câu hỏi, tên tệp, lý do và nút Đi đến câu hỏi (`RejectedEvidenceItem` ở `report-download-dialog.tsx`).
- Nút điền mẫu tạo 4 tệp (hợp lệ, không liên quan, trắng, hợp lệ); 2 tệp không liên quan và trắng bị AI loại nên báo cáo chỉ có 2.
- Sửa 29/12/2026: ảnh mẫu "hợp lệ" của nút điền mẫu (`survey/lib/sample-evidence.ts`) từng bị Gemini loại với lý do "có dấu hiệu là mẫu hoặc chưa hoàn chỉnh" vì tiêu đề có chữ "MẪU" và nội dung chung chung (đúng loại `looks_fabricated`). Ảnh nay ghi "CÔNG TY TNHH XANH VIỆT", số quyết định, ngày ký, người ký và nội dung cụ thể. Đây là hành vi đúng của AI, không sửa phía AI. Cần thử lại với khóa Gemini thật.
- Chữ giao diện không dùng "máy chủ" hay "trình duyệt"; hộp thoại xác nhận email chỉ nói xem lại báo cáo ở lần sau và nhắc giữ sẵn tệp minh chứng.
- Phần mô tả bên dưới (mục 2) là luồng cũ kiểm tra lúc tải lên; mục 5 và 9 đã cập nhật số liệu mới.

## 1. Mục tiêu

Tệp minh chứng người dùng tải lên được AI (Gemini) sàng lọc. Đây là **sàng lọc**, không phải chứng thực: AI xem tệp có đọc được không, có liên quan đến câu hỏi không, có dấu hiệu rõ là mẫu hoặc giả không. Nó không chứng minh được một giấy tờ giả mạo tinh vi. Chữ cho người dùng dùng "chưa xác minh được", không dùng chữ "giả".

Cách dùng kết quả trong báo cáo (làm ở giai đoạn 2):

| Kết quả | Câu có ô minh chứng, trong báo cáo |
| --- | --- |
| Không có tệp, hoặc mọi tệp `invalid` | "Báo cáo chưa có minh chứng đính kèm." |
| Có tệp `valid` | "Minh chứng đính kèm tại Phụ lục (mã EV-...)." Chỉ tệp hợp lệ vào phụ lục và mục ảnh |
| Chỉ có tệp `unchecked` (chưa xác thực email, AI lỗi, hết hạn mức) | Tệp vẫn vào phụ lục, kèm ghi chú "minh chứng đính kèm, chưa được kiểm tra" |

Ghi chú chỉ hiện ở câu có ô minh chứng (câu trả lời Có, Có một phần, có số liệu...), không hiện ở câu trả lời "Chưa có".

## 2. Luồng

1. `POST /evidence` lưu tệp, tạo dòng `evidence_reviews` trong cùng giao dịch. Có `GEMINI_API_KEY` và `EVIDENCE_AI_ENABLED=true` thì trạng thái `pending`, ngược lại `unchecked` với lý do `ai_unavailable`.
2. Sau khi ghi xong, API đưa việc kiểm tra vào hàng đợi trong tiến trình (tối đa 2 lượt gọi AI cùng lúc), trả về ngay `review.status = pending`.
3. Việc kiểm tra: kiểm hạn mức, đọc tệp, gửi tệp (dạng `inlineData`) cùng nội dung câu hỏi và gợi ý minh chứng cho Gemini, nhận JSON gồm `verdict`, `confidence`, `reason`, `note`. Lỗi mạng hoặc lỗi máy chủ Gemini thì thử lại một lần sau 3 giây.
4. Web gọi `GET /evidence?reportCode=` mỗi 2,5 giây trong lúc còn tệp `pending` (tối đa 6 phút) và cập nhật nhãn trên thẻ tệp.

## 3. Quy tắc quyết định

- AI trả `invalid` với độ tin cậy từ 60 trở lên → `invalid`. Hằng số `EVIDENCE_REJECT_MIN_CONFIDENCE` ở `packages/shared/src/evidence-review.ts`.
- AI nghi ngờ nhưng dưới 60 → vẫn `valid` (nghiêng về chấp nhận để tránh loại nhầm).
- Lý do `invalid`: `blank_or_unreadable`, `unrelated`, `contradicts_answer`, `looks_fabricated`. Chữ giải thích nằm ở web (`features/evidence/lib/review-text.ts`, dịch vi/en/fr/zh); câu `note` AI viết bằng tiếng Việt chỉ lưu cho quản trị, không hiện cho người dùng.
- Lý do `unchecked`: `awaiting_report` (đã tải lên, chờ bấm tạo báo cáo), `ai_unavailable` (chưa bật hoặc chưa có khóa; tệp cũ trước tính năng cũng tính vậy), `ai_quota` (hết hạn mức ngày hoặc Gemini trả 429), `ai_error` (lỗi gọi AI, không đọc được tệp, hoặc việc chờ quá 5 phút do API khởi động lại).
- Nội dung tệp và câu hỏi được coi là dữ liệu; chỉ dẫn nằm trong tệp bị bỏ qua.

## 4. Dữ liệu

Bảng `evidence_reviews` (migration `0012_evidence_reviews.sql`): `evidence_file_id` (duy nhất, xóa theo `evidence_files`), `status`, `reason`, `confidence` (0 đến 100), `note`, `model`, `prompt_version`, `attempts`, `reviewed_at`, `created_at`, `updated_at`. Migration điền sẵn dòng `unchecked/ai_unavailable` cho mọi tệp minh chứng có từ trước.

Dọn mồ côi: dòng kiểm tra xóa theo khi xóa tệp minh chứng (`DELETE /evidence/:id`) hoặc xóa báo cáo (cascade). Dòng `pending` quá `EVIDENCE_REVIEW_STALE_MINUTES` (5 phút) được `GET /evidence` chuyển thành `unchecked/ai_error`.

## 5. Biến môi trường

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_API_BASE_URL` | (dùng chung với dịch) | Khóa, mô hình và địa chỉ Gemini |
| `EVIDENCE_AI_ENABLED` | `true` | Tắt thì mọi tệp mới ghi `unchecked/ai_unavailable` |
| `EVIDENCE_AI_DAILY_LIMIT` | `2000` | Số tệp kiểm tra tối đa mỗi 24 giờ toàn hệ thống (`0` là tắt) |
| `EVIDENCE_AI_USER_DAILY_LIMIT` | `300` | Số tệp kiểm tra tối đa mỗi người mỗi 24 giờ |
| `EVIDENCE_AI_IP_DAILY_LIMIT` | `300` | Số tệp tối đa mỗi IP mỗi 24 giờ (người chưa đăng nhập) |
| `EVIDENCE_AI_SPACING_MS` | `4500` | Giãn cách giữa hai lần gọi cùng một model |
| `EVIDENCE_AI_MODELS` | (rỗng, dùng `GEMINI_MODEL`) | Danh sách model cách nhau dấu phẩy; trang quản trị ghi đè |

Gói Gemini miễn phí (AI Studio) có hạn mức thấp (theo mô hình, có thể chỉ vài chục lượt mỗi ngày) và Google có thể dùng dữ liệu gửi qua gói này để cải thiện sản phẩm. Hết hạn mức thì tệp chỉ ghi `ai_quota`, không chặn báo cáo. Khi lượng người dùng tăng nên đổi sang khóa có tính phí (chỉ đổi biến môi trường). Quyết định (21/12/2026): không hiện thông báo quyền riêng tư cho người dùng.

## 6. API

- `POST /evidence`, `GET /evidence?reportCode=`: mỗi tệp có thêm `review: { status, reason }`.
- `POST /evidence/:id/recheck`: chủ báo cáo yêu cầu kiểm tra lại; 20 lượt/10 phút/người; mỗi tệp tối đa 5 lượt kiểm tra (409 `evidence_review_limit`). Web chỉ hiện nút "Kiểm tra lại" khi lý do là `ai_quota` hoặc `ai_error`.

## 7. Giới hạn đã biết

- Tệp của người chưa xác thực email nằm trong trình duyệt, không qua AI; ở giai đoạn 2 chúng được tính là "chưa kiểm tra".
- Hàng đợi nằm trong bộ nhớ một tiến trình API; khởi động lại giữa chừng thì dòng `pending` được dọn như mục 4.
- Chưa có công cụ đo chất lượng. Ca thử tab 19 của bộ câu hỏi dự kiến dùng ở giai đoạn 3.

## 8. Trong báo cáo (giai đoạn 2)

- Báo cáo (PDF, Word, bản xem trước) được tạo ở trình duyệt. Mỗi tệp minh chứng mang trạng thái `valid`, `invalid` hoặc `unchecked` (`pending` và tệp không có dòng kiểm tra tính là `unchecked`) vào `ReportEvidenceInput.review` (`packages/shared/src/report-types.ts`).
- Tệp `invalid` bị loại hoàn toàn: không vào bảng căn cứ (mã EV-...), không vào mục hình ảnh, không tính vào số tài liệu đính kèm, và câu chỉ có tệp `invalid` ghi "Minh chứng tải lên chưa hợp lệ" (kể cả mục nhắc bổ sung căn cứ). Mã EV-... được đánh lại liên tục theo tệp còn lại, khớp giữa bảng và hình.
- Tệp `valid` ghi "đã kiểm tra"; chỉ có tệp `unchecked` (kể cả tệp người dùng chọn vẫn đưa vào) thì ghi "chưa kiểm tra" nhưng vẫn vào báo cáo.
- Trước khi xem trước hoặc xuất, web chờ tối đa 30 giây cho tệp còn `pending` (`settle()` ở `use-evidence-reviews.ts`), rồi dùng kết quả hiện có. Khóa bộ nhớ đệm file đã tạo gồm cả trạng thái kiểm tra, nên kiểm tra lại xong thì báo cáo được tạo lại.
- Không đổi API, cơ sở dữ liệu hay biến môi trường. Câu chữ "Không có xác minh độc lập, chứng nhận..." của báo cáo giữ nguyên.

## 9. Quản trị (giai đoạn 3)

- Trang **Minh chứng** (`/quan-tri/minh-chung`, vai trò `admin` và `ops`): danh sách mọi tệp đã kiểm tra, lọc theo kết quả áp dụng, đã ghi đè hay chưa, tìm theo doanh nghiệp, mã báo cáo, tên tệp, mã câu. Mỗi dòng có kết quả AI (lý do, độ tin cậy, nhận xét), kết quả áp dụng, nút **Tải về** và **Ghi đè**.
- **Ghi đè** chọn Hợp lệ hoặc Không hợp lệ, bắt buộc nhập lý do từ 5 ký tự; **Bỏ ghi đè** quay về kết quả AI. Kết quả ghi đè được ưu tiên: người dùng bấm kiểm tra lại cũng không đổi, báo cáo dùng kết quả ghi đè. Ghi đè Không hợp lệ hiện cho người dùng "Tệp chưa được chấp nhận sau khi nhân viên xem xét" (lý do `admin_rejected`, không lưu ở cột `reason`).
- Dữ liệu: bốn cột ghi đè ở `evidence_reviews` (migration `0021`), xóa theo khi xóa tệp minh chứng hoặc báo cáo. Xóa tài khoản quản trị chỉ làm trống người ghi đè.
- Nhật ký (mục **Lịch sử** của trang): `evidence.override`, `evidence.override_clear`, `evidence.download`. Tải tệp của doanh nghiệp chỉ cho `admin` và `ops`.
- Trang **Trạng thái và cài đặt** có khung **AI kiểm tra minh chứng**: công tắc bật/tắt, giới hạn mỗi 24 giờ toàn hệ thống, mỗi người, mỗi IP, giãn cách giữa hai lần gọi (giây) và danh sách model có thứ tự (thêm, xóa, lên, xuống). Để trống thì dùng giá trị của `EVIDENCE_AI_ENABLED`, `EVIDENCE_AI_DAILY_LIMIT`, `EVIDENCE_AI_USER_DAILY_LIMIT`, `EVIDENCE_AI_IP_DAILY_LIMIT`, `EVIDENCE_AI_SPACING_MS`, `EVIDENCE_AI_MODELS`. Có hiệu lực ngay.
- Không làm bộ ca thử đo chất lượng riêng (quyết định 26/12/2026): AI đọc câu hỏi và tệp để đánh giá; chất lượng theo dõi qua danh sách và ghi đè của quản trị.
