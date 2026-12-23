# AI kiểm tra tệp minh chứng

Trạng thái (21/12/2026): **giai đoạn 1 xong** (kiểm tra khi tải lên, hiện trạng thái trên thẻ câu hỏi). Giai đoạn 2 (đưa kết quả vào báo cáo PDF và Word) và giai đoạn 3 (quản trị, ghi đè kết quả, công tắc, bộ ca thử) chưa làm.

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
- Lý do `unchecked`: `ai_unavailable` (chưa bật hoặc chưa có khóa; tệp cũ trước tính năng cũng tính vậy), `ai_quota` (hết hạn mức ngày hoặc Gemini trả 429), `ai_error` (lỗi gọi AI, không đọc được tệp, hoặc việc chờ quá 5 phút do API khởi động lại).
- Nội dung tệp và câu hỏi được coi là dữ liệu; chỉ dẫn nằm trong tệp bị bỏ qua.

## 4. Dữ liệu

Bảng `evidence_reviews` (migration `0012_evidence_reviews.sql`): `evidence_file_id` (duy nhất, xóa theo `evidence_files`), `status`, `reason`, `confidence` (0 đến 100), `note`, `model`, `prompt_version`, `attempts`, `reviewed_at`, `created_at`, `updated_at`. Migration điền sẵn dòng `unchecked/ai_unavailable` cho mọi tệp minh chứng có từ trước.

Dọn mồ côi: dòng kiểm tra xóa theo khi xóa tệp minh chứng (`DELETE /evidence/:id`) hoặc xóa báo cáo (cascade). Dòng `pending` quá `EVIDENCE_REVIEW_STALE_MINUTES` (5 phút) được `GET /evidence` chuyển thành `unchecked/ai_error`.

## 5. Biến môi trường

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_API_BASE_URL` | (dùng chung với dịch) | Khóa, mô hình và địa chỉ Gemini |
| `EVIDENCE_AI_ENABLED` | `true` | Tắt thì mọi tệp mới ghi `unchecked/ai_unavailable` |
| `EVIDENCE_AI_DAILY_LIMIT` | `200` | Số tệp kiểm tra tối đa mỗi 24 giờ toàn hệ thống (`0` là tắt) |
| `EVIDENCE_AI_USER_DAILY_LIMIT` | `60` | Số tệp kiểm tra tối đa mỗi người mỗi 24 giờ |

Gói Gemini miễn phí (AI Studio) có hạn mức thấp (theo mô hình, có thể chỉ vài chục lượt mỗi ngày) và Google có thể dùng dữ liệu gửi qua gói này để cải thiện sản phẩm. Hết hạn mức thì tệp chỉ ghi `ai_quota`, không chặn báo cáo. Khi lượng người dùng tăng nên đổi sang khóa có tính phí (chỉ đổi biến môi trường). Quyết định (21/12/2026): không hiện thông báo quyền riêng tư cho người dùng.

## 6. API

- `POST /evidence`, `GET /evidence?reportCode=`: mỗi tệp có thêm `review: { status, reason }`.
- `POST /evidence/:id/recheck`: chủ báo cáo yêu cầu kiểm tra lại; 20 lượt/10 phút/người; mỗi tệp tối đa 5 lượt kiểm tra (409 `evidence_review_limit`). Web chỉ hiện nút "Kiểm tra lại" khi lý do là `ai_quota` hoặc `ai_error`.

## 7. Giới hạn đã biết

- Tệp của người chưa xác thực email nằm trong trình duyệt, không qua AI; ở giai đoạn 2 chúng được tính là "chưa kiểm tra".
- Hàng đợi nằm trong bộ nhớ một tiến trình API; khởi động lại giữa chừng thì dòng `pending` được dọn như mục 4.
- Chưa có công cụ đo chất lượng. Ca thử tab 19 của bộ câu hỏi dự kiến dùng ở giai đoạn 3.
