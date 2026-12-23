# ESGstudio v2: Chuyển từ Apps Script/Google Sheet sang NestJS/PostgreSQL

Mục tiêu: thay toàn bộ hành vi của `docs/apps-script/Code.gs` bằng module NestJS, và chuyển **toàn bộ** dữ liệu Sheet/Drive sang database và ổ đĩa VPS, không mất dữ liệu nào.

## 1. Ánh xạ action Apps Script sang module mới

| Action Apps Script | Module / endpoint mới | Khác biệt cần lưu ý |
| --- | --- | --- |
| `saveCompany` (upsert theo mã `ESG-YYYYMMDD-XXXX`, logo lên Drive) | `companies`: `POST /companies` | Logo vào `files`; thiếu trường bị từ chối thay vì bỏ qua âm thầm |
| `saveInquiry` (+ MailApp báo admin) | `inquiries`: `POST /inquiries` + `mail` | Mã `TV-`/`KD-`; email qua `email_outbox` |
| `saveFeedback`, trigger `sendFeedbackInvites` sau 5 ngày | `feedback` + job `feedback-invites` | Token một lần trong liên kết |
| `listPosts`, `savePost`, `deletePost` (nội dung chia đoạn 40.000 ký tự) | `posts` | Một cột `jsonb` |
| `likePost` (±1, không chống trùng) | `post_likes` | QĐ-06 |
| `listStats`, `saveStats` | `achievement_stats` | |
| `uploadImage`, `trashUnusedImages_` | `files` + `post_files` + job dọn | URL ảnh đổi (QĐ-11) |
| `translate`, `listTranslations`, `saveTranslations`, `pruneTranslations` + trigger | `translation` + job | Công cụ dịch đổi (QĐ-08) |
| `uploadReportChunk`, `finishReport` (đoạn 2.499.999 byte, tối đa 12 đoạn, 25 MB/tệp, snapshot ≤ 600.000 ký tự, giữ 5 bản, `attachToken` HMAC 6 giờ) | `reports` | Giữ trần 25 MB; từ GĐ 7.3 giữ mọi lần xuất (bản demo giữ 5); từ GĐ 7.5 `attachToken` hạn 7 ngày; bỏ trần snapshot; đoạn có thể bỏ (QĐ-12) |
| `otpRequest`, `otpVerify` | `auth` | Lưu PostgreSQL, quy tắc giữ nguyên (6 số, 600 giây, 5 lần thử, 60 giây, 3/giờ/email) |
| `setReportOwner` | `reports`: `POST /reports/attach` | Xung đột chủ giữ `409` |
| `listOwnerReports`, `getOwnerReportFile`, `getOwnerSnapshot`, `deleteOwnerReport` | `reports`: `/my-reports*` | |
| Trigger dọn đoạn tạm > 24 giờ, dòng snapshot mồ côi | `jobs` | Mở rộng ở `backend-database.md`, mục 8 |
| `CacheService` làm bộ nhớ OTP | Bảng `otp_challenges` | Không còn mất mã khi cache bị xóa |
| Mật khẩu quản trị chung + cookie `esg-admin` | `admin-auth` | QĐ-05 |
| Bộ câu hỏi đọc qua gviz CSV, cache 300 giây | `question-bank` | QĐ-10 |

Các quy tắc đã đúc kết trong `ke-hoach-luu-bao-cao-va-xac-thuc-email.md` được gộp vào tài liệu này và `backend-api.md`; file kế hoạch cũ bị xóa.

## 2. Dữ liệu cần chuyển

Ngày 30/11/2026 và lại ngày 04/12/2026 Google Sheet chưa có dữ liệu thật. Danh sách dưới đây là phạm vi thiết kế; công cụ GĐ 9 đã làm hết, gồm cả bài viết (xem mục 6).

| Nguồn | Đích | Cách chuyển |
| --- | --- | --- |
| Sheet "Data khách hàng" (hồ sơ doanh nghiệp + đồng ý) | `companies`, `consents`, `reports` | Đọc theo tên cột, ánh xạ sang cột mới; đồng ý dạng chữ → boolean + `granted_at` lấy từ thời điểm dòng; nhãn tiếng Việt → mã enum |
| Sheet "Đăng ký Tư vấn & Kiểm định" | `inquiries` | Giữ nguyên mã `TV-`/`KD-`, trạng thái, ưu tiên. Ghi chú xử lý (nếu Sheet có cột riêng) chưa được chuyển, công cụ chỉ cảnh báo cột lạ |
| Sheet đánh giá/phản hồi | `feedbacks` | |
| Sheet bản xuất báo cáo, snapshot chia ô | `report_exports` | Ghép lại các ô thành `jsonb`; kiểm tra JSON hợp lệ |
| Sheet người sở hữu báo cáo (email gắn với mã) | `users`, `reports.owner_user_id` | Tạo `users` từ email duy nhất; `email_verified_at` lấy từ thời điểm gắn |
| Sheet bài viết, thống kê | `posts`, `achievement_stats` | Mã bài cũ → `legacy_code`; mục, chuyên mục, tác giả, phút đọc, cờ nổi bật → cột tương ứng; ngày đăng `YYYY-MM-DD` hiểu theo giờ Việt Nam; số lượt thích cũ → `like_base`; ảnh bìa ngoài → `cover_url`; nội dung dạng khối cũ chuyển sang ProseMirror bằng `sanitizeRichDoc`; thống kê lưu ở bảng `achievement_stats` (từ 23/12/2026; trước đó là khóa `achievements` của `site_stats`) |
| Tab "Bản dịch" (khóa băm) | `translations` | Giữ nguyên `source_hash`, cột chỉnh tay → `manual_text` |
| Bộ câu hỏi v0.1 (xlsx, 175 câu, 173 "Đã duyệt") | `question_banks` (bản v0.1 `published`), `question_groups`, `questions` | Công cụ nhập đọc đúng cấu trúc xlsx, gồm cột `route` và các quy tắc minh chứng (tab 18/19) |
| Tệp trên Drive: logo, PDF/Word báo cáo, ảnh bài viết | Ổ đĩa VPS + `files` | Tải về, tính sha256, lưu `storage_key` |

## 3. Quy trình nhập

1. **Xuất nguyên trạng**: tải bản sao toàn bộ Sheet (xlsx) và thư mục Drive về lưu cất riêng làm bản gốc bất biến.
2. **Công cụ nhập** (`apps/api/src/sheet-migration`, chạy bằng `pnpm --filter api migrate:sheet`): chạy được nhiều lần; dòng đã có theo mã báo cáo, mã lần xuất, mã yêu cầu, mã góp ý, mã băm bản dịch thì bỏ qua, không ghi đè.
3. **Chạy khô** (`--dry-run`, chạy toàn bộ trong một giao dịch rồi hoàn tác, nên bắt được cả lỗi ràng buộc database; không ghi tệp): in ra báo cáo đếm dòng nguồn so với dòng đích, danh sách dòng bị bỏ qua và lý do (email sai định dạng, JSON hỏng, tệp Drive mất).
4. **Chạy thật** vào database thử, so sánh số liệu: số công ty, số inquiry, số bản xuất, số tệp, tổng dung lượng, kiểm tra sha256 mẫu.
5. **Viết lại URL ảnh** trong nội dung bài viết và ảnh bìa từ Drive sang `/api/v1/files/:id` (QĐ-11): tạo dòng `files` loại `post_image`, ghi `post_files` và `referenced_at`, nếu không việc dọn tệp sẽ coi ảnh là mồ côi.
6. **Chạy cuối lúc cutover**: đóng băng Sheet (chỉ đọc), chạy nhập lần cuối để lấy dữ liệu phát sinh, rồi mở bản v2.
7. Dòng bị bỏ qua không bị xóa: xuất ra file `migration-rejects.xlsx` để xử lý tay.

Từ GĐ 8 website công khai đã gọi API v2 và PostgreSQL; không còn đọc hay ghi Sheet. Dữ liệu cũ trong Sheet và Drive chỉ vào v2 qua công cụ nhập ở GĐ 9. Riêng bộ câu hỏi: tải Sheet mới nhất dạng xlsx, nhập ở **Bộ câu hỏi → Nhập từ Excel** thành phiên bản mới rồi xuất bản.

## 4. Rủi ro và cách giảm

| Rủi ro | Giảm thiểu |
| --- | --- |
| Báo cáo nhập vào không có chủ và đã quá 7 ngày sẽ bị việc dọn xóa trong vòng 1 giờ, kéo theo hồ sơ doanh nghiệp chưa xác minh email và không có dữ liệu chăm sóc. Khi gắn chủ cho báo cáo nhập vào phải đặt cả `companies.user_id` để hồ sơ được coi là đã xác minh (GĐ 7.6) | Hiện Google Sheet chưa có dữ liệu thật (xác nhận ngày 30/11/2026) nên chưa phải xử lý. Trước khi chạy GĐ 9 kiểm tra lại; nếu lúc đó đã có dữ liệu thật thì gắn chủ khi nhập hoặc miễn dọn dữ liệu nhập, và tắt việc nền (`JOBS_ENABLED=false`) trong lúc nhập |
| Tệp Drive bị mất/đổi quyền, không tải được | Chạy khô sớm để biết trước; báo cáo liệt kê từng tệp |
| Tên cột trên Sheet đã bị sửa tay nên khác kỳ vọng | Công cụ in cảnh báo cột lạ/thiếu thay vì bỏ qua |
| Snapshot hỏng do ghép ô | Kiểm tra JSON và cấu trúc; nếu hỏng, từ chối lần xuất đó và ghi vào `migration-rejects.xlsx`, Sheet gốc vẫn còn để sửa tay rồi chạy lại |
| Người dùng cũ phải xác thực lại | Phiên cũ không dùng được (QĐ-17); thông báo trước khi cutover |
| Đang có người điền dở trên bản demo lúc cutover | Báo trước thời điểm chuyển; nháp trong trình duyệt vẫn đọc được vì giữ định dạng nháp v2 |

## 5. Sau cutover

- Giữ Sheet và Drive ở chế độ chỉ đọc tối thiểu 90 ngày làm đường lui, rồi mới lưu trữ/xóa theo quyết định của bạn.
- Xóa `docs/apps-script/`, `huong-dan-cai-dat-apps-script.md` và các biến môi trường Apps Script sau khi hết thời gian đường lui. Website đã bỏ các biến này ở GĐ 8; riêng `pnpm --filter web i18n:sync` vẫn dùng `GOOGLE_APPS_SCRIPT_URL/SECRET` để dịch máy chuỗi giao diện, nên chỉ xóa sau khi đổi công cụ đó.

## 6. Cách chạy công cụ chuyển dữ liệu (GĐ 9)

**Phạm vi đã làm:** hồ sơ doanh nghiệp (kèm đồng ý, logo, báo cáo, email đã xác thực), lần xuất báo cáo (ghép lại nội dung khảo sát, tệp PDF và Word), người sở hữu báo cáo, yêu cầu tư vấn và kiểm định, góp ý, bài viết (kèm ảnh bìa và ảnh trong bài), số liệu thành tựu, bản dịch. Ngày 04/12/2026 đã chạy khô trên file Sheet thật (6 hồ sơ, 19 bài, 4 số liệu, 1241 bản dịch, không dòng nào bị từ chối).

**Lưu ý đường dẫn:** `D:\sheet-cu.xlsx` và `D:\drive-cu` trong các lệnh dưới đây chỉ là ví dụ. Hãy thay bằng đường dẫn thật của file .xlsx đã tải và thư mục Drive đã tải về; đường dẫn sai thì công cụ báo ngay trước khi kết nối database.

Chuẩn bị:

1. Trong Google Sheet: **Tệp → Tải xuống → Microsoft Excel (.xlsx)**. Giữ nguyên tên tab (`Data khách hàng`, `Đăng ký Tư vấn & Kiểm định`, `Góp ý`, `Báo cáo đã xuất`, `Nội dung khảo sát`, `Số liệu thành tựu`, `Bản dịch`). Tab thiếu thì bị bỏ qua kèm cảnh báo.
2. Tải cả thư mục Drive về máy (giữ nguyên thư mục con cũng được). Công cụ tìm tệp theo Id trong Sheet (cột `Id file PDF`, `Id file Word`, hoặc Id trong `Link hồ sơ bảo mật`), khớp với tên tệp hoặc tên không có phần mở rộng; không có thì thử tên tệp trong cột `Tên file ...`. Nếu Drive đổi tên khi tải, đổi lại cho khớp Id hoặc tên gốc.
3. Bộ câu hỏi phải được nhập và xuất bản trước (mỗi hồ sơ gắn với bộ đang xuất bản).
4. Đặt `JOBS_ENABLED=false` trong `apps/api/.env` khi chạy thật. Lần xuất không có email xác thực quá 7 ngày sẽ bị việc dọn dẹp xóa trong vòng 1 giờ nếu việc nền đang bật; công cụ in cảnh báo nếu gặp trường hợp này.

Quy tắc chuyển:

| Việc | Cách xử lý |
| --- | --- |
| Nhãn tiếng Việt (lĩnh vực, quy mô, kỳ báo cáo, trạng thái, ưu tiên, giao diện) | Đổi sang mã; nhận cả cách viết cũ "và" lẫn "&". Nhãn không nhận ra: lĩnh vực, quy mô để trống kèm cảnh báo; trạng thái yêu cầu thành "Mới tiếp nhận"; lần xuất bị từ chối nếu ngôn ngữ, trạng thái hoặc thời gian sai |
| Thời gian không có múi giờ | Hiểu là giờ Việt Nam (UTC+7) |
| Đồng ý B2B, đồng ý tổng hợp dữ liệu | Chỉ ghi dòng khi đã đồng ý, `granted_at` lấy từ `Ngày tạo`, phiên bản `legacy-sheet` |
| Email đã xác thực (tab `Báo cáo đã xuất` hoặc `Data khách hàng`) | Tạo người dùng đã xác minh, gắn `reports.owner_user_id` và `companies.user_id` (hồ sơ được coi là đã xác minh) |
| Nội dung khảo sát | Ghép các ô theo cột `Phần`, kiểm tra JSON và `reportSnapshotSchema`; hỏng thì từ chối lần xuất đó |
| Tệp Drive thiếu | Từ chối dòng; thêm `--allow-missing-files` để vẫn nhập, bỏ qua tệp |
| Cột không nằm trong danh sách đã biết (ví dụ cột chăm sóc khách hàng tự thêm) | Không chuyển, in cảnh báo tên cột |
| Bài viết (tab `Bài viết`) | Khóa là `Mã bài` → `posts.legacy_code`, chạy lại thì bỏ qua bài đã có. Mục, chuyên mục, tác giả, phút đọc, ba cờ ("Có" = bật), trạng thái ("Đã đăng" → published, "Nháp" → draft; giá trị khác bị từ chối), `Lượt tim` → `like_base`, `Cập nhật lúc` → `created_at`/`updated_at`. Nội dung (JSON) qua `postInputSchema`/`sanitizeRichDoc`; ngôn ngữ luôn là `vi`. Ảnh bìa và ảnh trong bài có liên kết Google (`lh3.googleusercontent.com/d/<id>`, `drive.google.com`) được tìm theo Id trong thư mục Drive: thấy thì lưu thành `files` loại `post_image`, ghi `post_files` và đổi thành `/api/v1/files/:id`; không thấy thì giữ liên kết Google và in cảnh báo (ảnh sẽ mất khi ngừng chia sẻ Drive). Tên file Drive tải về (ví dụ `20261119-174348-HB9F.jpg`) không chứa Id nên thường không khớp; thêm `--download-images` để công cụ tải thẳng ảnh từ liên kết Google trong Sheet (cần mạng, tối đa 3 MB mỗi ảnh, kiểm tra loại ảnh như tải lên bình thường, tải lỗi thì giữ liên kết và cảnh báo). Chạy lại không sửa được bài đã nhập; muốn nhập lại ảnh thì xóa các bài có mã bài cũ rồi chạy lại Trùng slug trong cùng mục thì dòng bị từ chối |
| Góp ý | Nhập là loại `direct`, không có điểm sao; cột "Đã gửi email mời góp ý" thành `invite_sent_at` |

Lệnh (PowerShell, chạy ở thư mục gốc repo):

```powershell
pnpm --filter api migrate:sheet -- --file D:\sheet-cu.xlsx --drive-dir D:\drive-cu --dry-run
pnpm --filter api migrate:sheet -- --file D:\sheet-cu.xlsx --drive-dir D:\drive-cu
pnpm --filter api migrate:sheet -- --file D:\sheet-cu.xlsx --download-images
```

Kết quả in bảng số dòng nguồn, đã nhập, đã có sẵn, bị bỏ qua cho từng tab, số tệp đã lưu, cảnh báo, và ghi `migration-rejects.xlsx` (tab, dòng, mã, lý do) nếu có dòng bị từ chối; khi có dòng bị từ chối, lệnh trả mã thoát 2. Dòng bị từ chối không bị xóa khỏi Sheet. Sửa Sheet rồi chạy lại: các dòng đã nhập được bỏ qua.
