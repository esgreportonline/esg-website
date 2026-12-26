# ESGstudio v2: Hợp đồng API

Tiền tố `/api/v1`, cùng origin với website (khi phát triển, Next.js rewrite `/api/v1/*` sang `API_INTERNAL_URL`; ở production Caddy chuyển `/api/v1/*` thẳng sang NestJS). Dữ liệu vào/ra kiểm tra bằng schema dùng chung ở `@esg/shared`. Lỗi trả về dạng `{ "error": { "code": "...", "message": "..." } }`; thông điệp hiển thị cho người dùng đi theo i18n ở frontend, `code` là mã ổn định.

Ký hiệu quyền: **Public** (không cần đăng nhập), **User** (cookie `esg-user`, đã xác thực email), **Admin** (cookie phiên quản trị; ghi rõ vai trò).

## 1. Xác thực người dùng

| Phương thức, đường dẫn | Quyền | Mô tả | Thay cho route cũ |
| --- | --- | --- | --- |
| `POST /auth/email/request` | Public | Gửi OTP 6 số tới email | `/api/auth/email/request` |
| `POST /auth/email/verify` | Public | Xác minh OTP, tạo phiên 30 ngày | `/api/auth/email/verify` |
| `GET /auth/me` | Public | Trả về người dùng hiện tại hoặc `null` | `/api/auth/me` |
| `POST /auth/logout` | User | Hủy phiên | `/api/auth/logout` |
| `POST /auth/guest` | Public | Tạo tài khoản khách và cookie `esg-user` cho người học chưa nhập email; có phiên rồi thì không làm gì. `204`; 20 lượt/giờ/IP. `POST /auth/email/verify` khi đang là khách sẽ nâng cấp hoặc gộp vào tài khoản email (xem `hoc-va-chung-nhan.md` 15.13). Khách chỉ dùng được API `/learning/*` | (mới) |

Giới hạn (giữ như demo): yêu cầu OTP 6 lần/IP/10 phút và 300/ngày; xác minh 20 và 3.000; mỗi email 3 lần/giờ, cách nhau 60 giây; sai tối đa 5 lần mỗi mã. Hạn mức thư theo nhà cung cấp (`MAIL_DAILY_LIMIT`, Brevo free 300/24 giờ): xem QĐ-07. Đã làm ở Giai đoạn 2.

Chi tiết đã làm (Giai đoạn 2):

| Endpoint | Thân yêu cầu | Thành công | Lỗi |
| --- | --- | --- | --- |
| `POST /auth/email/request` | `{ email, locale }` (`vi`, `en`, `fr`, `zh`) | `200 { resendAfter: 60, expiresIn: 600 }` | `400 invalid_email`, `429 otp_wait` / `otp_hourly_limit` / `rate_limited` (kèm `retryAfter` và tiêu đề `Retry-After`), `502 mail_unavailable`, `503 mail_daily_limit` |
| `POST /auth/email/verify` | `{ email, code }` (6 số) | `200 { email }` + cookie `esg-user` | `400 otp_invalid` (kèm `triesLeft`), `410 otp_expired`, `429 otp_locked` / `rate_limited` |
| `GET /auth/me` | - | `200 { email: string \| null }` | - |
| `POST /auth/logout` | - | `204`, xóa cookie | `401 unauthorized` nếu chưa đăng nhập |

Email được chuẩn hóa về chữ thường. Yêu cầu mã mới làm mã cũ hết hiệu lực. Nếu gửi thư thất bại thì mã vừa tạo bị xóa và không tính vào hạn mức 3 lần/giờ.

Mã lỗi dùng chung (`error.code`): `invalid_request` (400), `unauthorized` (401), `forbidden` (403), `not_found` (404), `method_not_allowed` (405), `payload_too_large` (413), `rate_limited` (429), `internal_error` (500, không lộ chi tiết). Thân lỗi luôn là `{ "error": { "code", "message", ...trường phụ như retryAfter, triesLeft } }`.

## 2. Ngân hàng câu hỏi và hồ sơ

| Phương thức, đường dẫn | Quyền | Mô tả |
| --- | --- | --- |
| `GET /survey-bank?locale=vi` | Public | Bộ câu hỏi bản đang xuất bản (đã làm ở GĐ 3): `{ version, locale, publishedAt, survey, profile }`; `survey` là `Survey` của `@esg/shared` chỉ gồm câu đã duyệt, `profile` là câu hồ sơ. ETag yếu + `If-None-Match` → 304; `Cache-Control: public, max-age=60, must-revalidate`; 120 lượt/phút/IP; `locale` ngoài `vi/en/fr/zh` → 400 `invalid_locale`; chưa có bản xuất bản → 404 `survey_bank_unavailable` |
| `POST /companies` | Public (phiên tùy chọn) | Đã làm ở GĐ 4. Multipart: các trường `companyProfileSchema`, `reportCode` và `claimToken` tùy chọn, `logo` tùy chọn (PNG/JPG/WEBP ≤ 2 MB, kiểm tra chữ ký). Upsert theo mã báo cáo; trả `{ reportCode, claimToken }` (`claimToken` là `null` khi báo cáo đã có chủ). Từ GĐ 7.6: cập nhật báo cáo chưa có chủ phải kèm `claimToken` còn hạn của đúng mã đó, thiếu hoặc sai thì 403 `invalid_claim_token`. Báo cáo đã có chủ chỉ chủ mới cập nhật (403 `forbidden`). 30 lượt/10 phút/IP |

## 3. Báo cáo, nháp, minh chứng

Đã làm ở GĐ 4. Mọi endpoint "User" dùng cookie `esg-user`; báo cáo, bản xuất, minh chứng không thuộc người gọi luôn trả 404 để không lộ sự tồn tại.

| Phương thức, đường dẫn | Quyền | Mô tả | Route cũ |
| --- | --- | --- | --- |
| `POST /reports/exports` | Public (phiên tùy chọn) | Multipart: `reportCode`, `claimToken` (bắt buộc khi báo cáo chưa có chủ, từ GĐ 7.6), `locale`, `status` (`draft`/`complete`), `theme` (`default`/`brand`), `snapshot` (JSON ≤ 600.000 ký tự), tệp `pdf` và/hoặc `docx` (≤ 25 MB, kiểm tra chữ ký). Trả `{ exportId, reportCode, attachToken, claimToken }`; hai mã là `null` khi sau lần xuất báo cáo đã có chủ, ngược lại `claimToken` là mã mới thay mã cũ. Thiếu hoặc sai `claimToken`: 403 `invalid_claim_token`. Báo cáo đã có chủ khác người gọi, kể cả vừa được nhận trong lúc đang tải tệp lên: 403 `forbidden`. 20 lượt/giờ/IP | `reports/upload` + `reports/finish` |
| `POST /reports/exports/:exportId/attach` | User | Body `{ attachToken }` (hợp lệ 7 ngày kể từ lúc xuất, từ GĐ 7.5). Trả `{ status: "attached" \| "already" }`; chủ khác: 409 `owner_conflict`; token sai hoặc hết hạn: 403 `invalid_attach_token` | `reports/attach` |
| `POST /reports/claim` | User | Body `{ reportCode, claimToken }` (hợp lệ 7 ngày từ GĐ 7.6, phát từ `POST /companies` và `POST /reports/exports`). Cùng kết quả như attach; 403 `invalid_claim_token` | (mới) |
| `GET /my-reports` | User | `{ reports: MyReport[] }` đúng `myReportListSchema` | `my-reports` |
| `GET /my-reports/:exportId/files/pdf` hoặc `docx` | User | Tải tệp (luồng, `attachment`, `private, no-store`) | `my-reports/[id]/file` |
| `GET /my-reports/:exportId/snapshot` | User | `{ snapshot, reportCode }` | `my-reports/[id]/snapshot` |
| `DELETE /my-reports/:exportId` | User | Xóa bản xuất và tệp; xóa bản cuối thì xóa cả báo cáo, minh chứng, nháp. Hồ sơ doanh nghiệp đã xác minh email được giữ (từ GĐ 7.6) | `my-reports/[id]` |
| `GET /drafts?reportCode=` | User | `{ draft: { data, schemaVersion, updatedAt } \| null }`; không có `reportCode` là nháp chung | (mới) |
| `PUT /drafts` | User | Body `{ reportCode \| null, schemaVersion: 2, data, baseUpdatedAt?, overwrite? }`; trả `{ updatedAt }`. Đã có nháp mà `baseUpdatedAt` lệch: 409 `draft_conflict` kèm `updatedAt`; gửi lại với `overwrite: true` để ghi đè. 120 lượt/phút/người | (mới) |
| `DELETE /drafts?reportCode=` | User | Xóa nháp | (mới) |
| `POST /evidence` | User, chủ báo cáo | Trả thêm `review: { status, reason }` (AI kiểm tra, xem `ai-kiem-tra-minh-chung.md`). Multipart `reportCode`, `questionCode`, `file` (PDF/PNG/JPEG/WEBP ≤ 10 MB); tối đa 10 tệp mỗi câu (409 `evidence_limit`); mã câu không có trong bộ câu hỏi của báo cáo: 400 `invalid_question`. 60 lượt/10 phút/người | (mới) |
| `GET /evidence?reportCode=` | User | `{ evidence: [{ id, questionCode, name, mime, size, createdAt, review: { status, reason } }] }`; `status` là `pending`/`valid`/`invalid`/`unchecked` | (mới) |
| `POST /evidence/reviews` | User, chủ báo cáo | Body `{ reportCode }`. Đưa mọi tệp chưa kiểm tra của báo cáo vào hàng đợi AI sau khi giữ chỗ hạn mức trọn bộ; trả `{ queued, reserved }`, `reserved=false` nghĩa là không đủ hạn mức, không tệp nào được kiểm tra (ghi `ai_quota`). 20 lượt/10 phút/người | (mới) |
| `POST /evidence/screen/start` | Công khai | Body `{ count }` (1–500). Giữ chỗ hạn mức hệ thống và IP; trả `{ reserved, ticket, expiresAt }`. 20 lượt/10 phút/IP | (mới) |
| `POST /evidence/screen` | Công khai, cần `ticket` | Multipart `ticket`, `questionCode`, `file`; AI kiểm tra rồi bỏ tệp, trả `{ status, reason }`. Phiếu sai hoặc hết lượt: 403 `invalid_ticket`. Tối đa 400 lượt/10 phút/IP | (mới) |
| `POST /evidence/screen/finish` | Công khai, cần `ticket` | Hoàn lượt chưa dùng; 204 | (mới) |
| `POST /evidence/:id/recheck` | User, chủ báo cáo | Kiểm tra lại bằng AI; trả mục minh chứng với `review` mới. 20 lượt/10 phút/người; mỗi tệp tối đa 5 lượt (409 `evidence_review_limit`) | (mới) |
| `GET /evidence/:id/file` | User | Tải lại tệp minh chứng của chính mình | (mới) |
| `DELETE /evidence/:id` | User | Gỡ tệp minh chứng | (mới) |

Mã lỗi thêm ở GĐ 4: `invalid_company`, `invalid_file` (400), `file_too_large` và `payload_too_large` (413), `invalid_snapshot`, `invalid_draft`, `invalid_question` (400), `report_not_found`, `evidence_not_found`, `file_not_found` (404), `owner_conflict`, `draft_conflict`, `evidence_limit` (409), `invalid_attach_token`, `invalid_claim_token` (403).

Giới hạn tần suất của người đã đăng nhập (xem, tải, xóa, gắn): 60 lượt/phút/người; minh chứng đọc 120 lượt/phút/người.

Ghi chú QĐ-12 (đã chốt theo đề xuất, làm ở GĐ 4): một endpoint multipart duy nhất thay cho tải theo đoạn; không có bảng `upload_sessions`. Thân JSON tối đa 1 MB.

Quy tắc dữ liệu: tối đa 25 MB mỗi tệp; giữ mọi lần xuất, không giới hạn số lượng (từ GĐ 7.3); bản xuất của báo cáo chưa gắn email quá 7 ngày bị xóa (QĐ-02, sửa ở GĐ 7.3); nháp quá 12 tháng bị xóa (QĐ-13); nếu `reports.owner_user_id` đã khác người gọi thì trả `409 owner_conflict`. Báo cáo chưa có chủ được gắn chủ bằng `attachToken` (7 ngày), `claimToken` (7 ngày) hoặc khi người đã đăng nhập xuất thêm vào cùng mã (kèm `claimToken`); khi đó mọi bản xuất còn lại của báo cáo được giữ.

## 4. Liên hệ và phản hồi

| Phương thức, đường dẫn | Quyền | Mô tả | Route cũ |
| --- | --- | --- | --- |
| `POST /inquiries` | Public | Đăng ký Tư vấn hoặc Kiểm định, tạo mã `TV-`/`KD-`, gửi email thông báo (đã làm GĐ 5) | `contact` |
| `POST /feedback` | Public | Gửi đánh giá trực tiếp, điểm 1-5 (đã làm GĐ 5) | (thay Apps Script) |
| `GET /feedback/invite/:token`, `POST /feedback/invite/:token` | Public (token) | Xem và gửi đánh giá từ liên kết trong email mời, dùng một lần (đã làm GĐ 5) | (thay Apps Script) |

## 5. Nội dung công khai

Đã làm ở GĐ 6. `locale` nhận `vi` (mặc định), `en`, `fr`, `zh`; giá trị khác trả 400 `invalid_locale`. Các endpoint đọc `posts`, `stats`, `translations` dùng chung giới hạn 600 lượt/phút/IP, `Cache-Control: public, max-age=60, must-revalidate`, có ETag (`If-None-Match` → 304).

| Phương thức, đường dẫn | Quyền | Mô tả | Route cũ |
| --- | --- | --- | --- |
| `GET /posts?section=&locale=&limit=&offset=` | Public | `{ posts: PostSummary[], total }`, chỉ bài đã đăng, mới nhất trước; `section` là `thanh-tuu` hoặc `tin-tuc`; `limit` 1–200 (mặc định 100) | Apps Script `listPosts` |
| `GET /posts/:section/:slug?locale=` | Public | `PostSummary` kèm `body` (ProseMirror); không có hoặc còn là nháp: 404 `post_not_found`. Thay cho `/posts/:slug` ở bản thiết kế đầu vì slug chỉ duy nhất trong từng mục | Apps Script `listPosts` |
| `POST /posts/:id/like` | Public | Trả `{ liked: true, likes }`; đặt cookie ẩn danh `esg-viewer` (httpOnly, sameSite lax, 1 năm); thích lại không cộng thêm (QĐ-06). 60 lượt/10 phút/IP và 20 lượt/ngày cho mỗi cặp IP + bài | `likes` |
| `DELETE /posts/:id/like` | Public | Bỏ thích theo cookie, trả `{ liked: false, likes }` | `likes` |
| `GET /stats?locale=` | Public | `{ items: [{ value, label }] }` | `listStats` |
| `GET /reference-standards?locale=` | Public | `{ standards, general, strip, groups }` (chữ được dịch theo bản dịch đã có) | `ReferenceStandardsService.read` |
| `GET /post-categories?locale=` | Public | `{ "thanh-tuu": [{ code, name, label }], "tin-tuc": [...] }`; `label` là bản dịch (null nếu chưa có) |
| `GET /press?locale=` | Public | `{ items: [...] }` video và bài báo ngoài theo thứ tự hiển thị |
| `GET /featured-clients?locale=` | Public | `{ displayMode: "tabs"\|"all", tabs: [{ id, name, logos: [{ id, name, logoUrl }] }] }` (tên tab được dịch theo bản dịch đã có) | `FeaturedClientsService.read` |
| `GET /translations?locale=en` | Public | `{ locale, items: { "<mã băm>": "bản dịch" } }`, đã gộp theo thứ tự chỉnh tay > bảng thuật ngữ > máy dịch; `locale` chỉ nhận `en`, `fr`, `zh` | (thay `listTranslations`) |
| `GET /files/:id` | Public (chỉ ảnh bài viết) | Phục vụ ảnh bài viết, `Cache-Control: public, max-age=31536000, immutable`, ETag, `nosniff`; loại tệp khác hoặc tệp đã xóa: 404 `file_not_found` | (thay URL Drive) |
| `GET /health` | Public | Kiểm tra sống và kết nối database. Trả `200 {"status":"ok","database":"up","uptimeSeconds":n}`; khi database không trả lời trong 3 giây trả `503 {"status":"error","database":"down",...}`. Đã làm ở Giai đoạn 1; đường dẫn đầy đủ `/api/v1/health` | (mới) |

`PostSummary`: `id`, `section`, `slug`, `category`, `title`, `summary`, `coverUrl` (đường dẫn `/api/v1/files/:id`, địa chỉ `https` ngoài, hoặc rỗng), `author`, `readMinutes`, `publishedAt` (`YYYY-MM-DD` theo giờ Việt Nam, như bản demo), `featured`, `popular`, `spotlight`, `status`, `likes` (số nền cũ + số lượt thích trong `post_likes`).

Với `locale` khác `vi`, `/posts` dịch tiêu đề, tóm tắt, chữ trong bài, mô tả và chú thích ảnh; `/stats` dịch nhãn; `/survey-bank` dịch toàn bộ chữ của khảo sát và câu hồ sơ (bản riêng trong `question_texts` được ưu tiên). Chuyên mục và tên tác giả giữ nguyên. Chưa có bản dịch thì trả tiếng Việt; request không bao giờ chờ gọi Gemini.

## 6. Quản trị

Tất cả dưới `/admin`, cần phiên quản trị; ghi `audit_logs`.

| Nhóm | Đường dẫn | Vai trò | Ghi chú |
| --- | --- | --- | --- |
| Phiên (đã làm GĐ 5) | `POST /admin/login`, `POST /admin/logout`, `GET /admin/me` | - | Khóa 15 phút sau 5 lần sai (như demo) |
| Đổi mật khẩu của mình (đã làm GĐ 7) | `POST /admin/me/password` `{ currentPassword, newPassword }` → `204` | mọi vai trò | Mật khẩu mới ≥ 12 ký tự, khác mật khẩu cũ; đóng các phiên khác; 400 `wrong_password`; 10 lượt/15 phút/người |
| Người phụ trách (đã làm GĐ 7) | `GET /admin/assignees` → `{ assignees: [{ id, name, role }] }` | `admin`, `ops` | Tài khoản `admin`, `ops` đang hoạt động |
| Tài khoản (đã làm GĐ 5) | `GET/POST/PATCH /admin/users` | `admin` | Tạo, đổi vai trò, đổi mật khẩu, vô hiệu hóa |
| Ngân hàng câu hỏi (đã làm GĐ 7) | `/admin/question-banks...` | `admin`, `content` | Chi tiết ở mục 6.2 |
| CRM (đã làm GĐ 5) | `GET /admin/customers`, `GET/PATCH /admin/customers/:id` (cột chăm sóc), `DELETE /admin/customers/:id` (chỉ `admin`, mục 6.6), `GET /admin/inquiries`, `GET/PATCH /admin/inquiries/:id` (trạng thái, ưu tiên, người phụ trách, hẹn gọi lại, kết quả), `POST /admin/inquiries/:id/notes`, `GET /admin/feedback` | `admin`, `ops` | Lọc, tìm kiếm, phân trang `limit`/`offset` |
| Tải báo cáo của doanh nghiệp (đã làm GĐ 7.2) | `GET /admin/customers/:id/exports/:exportId/files/pdf` hoặc `docx` | `admin`, `ops` | Chi tiết ở mục 6.4 |
| Minh chứng (AI kiểm tra, GĐ 3 của tính năng, 26/12/2026) | `GET /admin/evidence?result=&overridden=&q=` (kèm `counts`), `GET /admin/evidence/:id/file` (tải tệp, ghi nhật ký), `PUT /admin/evidence/:id/override` (body `{status: valid\|invalid\|null, note}`; `note` từ 5 ký tự khi ghi đè) | `admin`, `ops` | Kết quả hiệu lực = ghi đè nếu có, không thì kết quả AI; ghi đè `invalid` trả cho người dùng lý do `admin_rejected`; `POST /evidence/:id/recheck` không đè ghi đè. Audit `evidence.override`, `evidence.override_clear`, `evidence.download` |
| Cài đặt AI minh chứng | `GET/PATCH /admin/settings` thêm `evidenceAiEnabled`, `evidenceAiDailyLimit` (0–100000), `evidenceAiUserDailyLimit` (0–10000), `evidenceAiIpDailyLimit` (0–10000), `evidenceAiSpacingMs` (0–60000), `evidenceAiModels` (1–8 tên, duy nhất); `null` là về mặc định theo biến môi trường | `admin` | Có hiệu lực ngay, không cần khởi động lại |
| Xuất file CRM (đã làm GĐ 5) | `GET /admin/customers/export?format=xlsx|csv`, `GET /admin/inquiries/export?...`, `GET /admin/feedback/export?...` | `admin`, `ops` | Ghi `audit_logs`; mặc định csv (có BOM), theo bộ lọc đang chọn, tối đa 10.000 dòng |
| Bài viết (đã làm GĐ 6) | `GET/POST /admin/posts`, `GET/PATCH/DELETE /admin/posts/:id`, `POST /admin/upload` (ảnh) | `admin`, `content` | Thay `admin/posts`, `admin/upload`; chi tiết ở mục 6.1 |
| Chuẩn tham chiếu | `GET/PUT /admin/reference-standards` | `admin`, `content` | Lưu trong bảng `reference_standards`, `reference_standard_links`, `reference_placements`, `reference_group_extras`; ghi đè toàn bộ trong một giao dịch; logo là ảnh `post_image` trong hệ thống (không nhận URL ngoài), logo bị gỡ được đánh dấu xóa |
| Chuyên mục bài viết | `GET/PUT /admin/post-categories` | `admin`, `content` | `GET` trả `{ "thanh-tuu": [...], "tin-tuc": [...] }` kèm `postCount`; `PUT` nhận `{ sections, moves }` (ghi đè toàn bộ; chuyên mục còn bài phải có `moves[idBịXóa] = idNhận`, nếu không trả 409 `post_category_in_use`); công khai: `GET /post-categories?locale=` trả `{ code, name, label }`; ghi nhật ký `post_categories.update` |
| Báo chí và truyền hình | `GET/PUT /admin/press`, `POST /admin/upload/video` | `admin`, `content` | Ghi đè toàn bộ danh sách trong một giao dịch; link video được kiểm tra bằng `parseVideoLink` (YouTube, Vimeo, Facebook); video tải lên là tệp `press_video` (MP4/WEBM, tối đa 50 MB), phục vụ qua `/files/:id` có hỗ trợ HTTP Range; video bị gỡ khỏi danh sách được đánh dấu xóa; công khai: `GET /press?locale=`; ghi nhật ký `press.update`, `press.video_upload` |
| Khách hàng và đối tác | `GET/PUT /admin/featured-clients` | `admin`, `content` | Lưu trong bảng `featured_client_tabs`, `featured_client_logos` (cột `position` là thứ tự hiển thị, ghi đè toàn bộ trong một giao dịch); logo là ảnh `post_image`, logo bị gỡ được đánh dấu xóa; ghi nhật ký `featured_clients.update` |
| Thống kê (đã làm GĐ 6) | `GET/PUT /admin/stats` | `admin`, `content` | Thay `admin/stats`; tối đa 8 số liệu |
| Bản dịch (đã làm GĐ 6) | `GET/PUT /admin/translations`, `POST /admin/translations/run` | `admin`, `content` | Thay `admin/translations`, `cron/translations`; chi tiết ở mục 6.1 |
| Hệ thống (đã làm GĐ 7) | `/admin/jobs`, `/admin/outbox`, `/admin/files/...` | `admin` | Chi tiết ở mục 6.3 |
| Cài đặt (đã làm GĐ 7) | `GET/PATCH /admin/settings` | `admin` | Chi tiết ở mục 6.3 |

### 6.1 Chi tiết phần nội dung (GĐ 6)

| Endpoint | Yêu cầu | Thành công | Lỗi |
| --- | --- | --- | --- |
| `GET /admin/posts` | `section`, `status`, `q`, `limit`, `offset` | `{ posts (kèm updatedAt, không có body), total }` | - |
| `GET /admin/posts/:id` | - | Bài đầy đủ | 404 `post_not_found` |
| `POST /admin/posts` | `postInputSchema` của `@esg/shared`; thân tối đa 2 MB | `201`, bài vừa tạo | 400 `invalid_post` / `invalid_image` (kèm `fields`), 409 `slug_taken` (kèm `fields.slug`), 413 `payload_too_large` |
| `PATCH /admin/posts/:id` | Chỉ cần các trường muốn đổi; kết quả gộp được kiểm tra lại toàn bộ | Bài sau khi sửa | như trên, 404 `post_not_found` |
| `DELETE /admin/posts/:id` | - | `204`; xóa lượt thích, gỡ và đánh dấu xóa ảnh không bài nào còn dùng | 404 `post_not_found` |
| `POST /admin/upload` | Multipart, trường `image` (PNG/JPEG/WEBP ≤ 3 MB, kiểm tra chữ ký); 120 lượt/10 phút/người | `201 { id, url }` | 400 `invalid_file`, 413 `file_too_large` |
| `GET /admin/stats`, `PUT /admin/stats` | `{ items }` theo `statsInputSchema` | `{ items, updatedAt }` | 400 `invalid_stats` (kèm `fields`) |
| `GET /admin/learning/releases/:id/translations` | `locale` (`en`, `fr`, `zh`), `status`, `q`, `limit`, `offset` | `{ items, total, configured }` như `GET /admin/translations`, giới hạn trong chữ của phiên bản; vai trò `content` | 400, 404 |
| `GET /admin/audit` | `scope` (bắt buộc: `yeu-cau`, `doanh-nghiep`, `phan-hoi`, `bai-viet`, `so-lieu`, `chuan-tham-chieu`, `khach-hang-doi-tac`, `ban-dich`, `bo-cau-hoi`, `hoc-tap`, `hoc-tap-thuc-hanh`, `hoc-tap-chung-nhan`, `tai-khoan`, `he-thong`, `du-lieu-tu-xoa`), `actorId`, `action`, `from`, `to` (yyyy-mm-dd, giờ Việt Nam), `limit`, `offset` | `{ items: [{ id, createdAt, actorType, actor: { id, name, email } \| null, action, actionLabel, entityId, meta }], total, actors, actions }`; chỉ vai trò `admin` | 400 `invalid_request` |
| `GET /admin/translations` | `locale` (bắt buộc), `status` = `all`/`missing`/`auto`/`manual`, `q`, `limit`, `offset` | `{ items: [{ sourceHash, sourceText, autoText, manualText, glossaryText, status, failedAttempts, updatedAt }], total, configured }` | 400 `invalid_request` |
| `PUT /admin/translations` | `{ locale, items: [{ sourceHash, manualText \| null }] }`, tối đa 100 dòng; `null` là bỏ bản chỉnh tay | `{ updated }` | 404 `translation_not_found` (không lưu dòng nào) |
| `POST /admin/translations/run` | `{ locale?, retryFailed?, prune? }`; 30 lượt/10 phút/người | Chạy dịch: `{ configured, stoppedReason, requests, locales: { en: { total, translated, remaining } } }`. `prune: true` chỉ dọn: `{ removed, keptManual, skipped }` | 409 `translation_running` |

`stoppedReason`: `null` (hết việc cần làm hoặc phần còn lại đang chờ thử lại), `time_budget` (hết 40 giây của một lượt bấm, bấm tiếp để chạy phần còn lại), `daily_limit` (hết `TRANSLATION_DAILY_LIMIT`), `rate_limited` (Gemini trả 429), `error` (không gọi được Gemini; xem log API). `configured: false` nghĩa là chưa đặt `GEMINI_API_KEY`: câu nguồn vẫn được đồng bộ để chỉnh tay.

### 6.2 Ngân hàng câu hỏi (GĐ 7)

Tiền tố `/admin/question-banks`. Kiểu dữ liệu ở `packages/shared/src/question-bank-admin.ts`. Mọi thao tác ghi `audit_logs`.

| Endpoint | Yêu cầu | Thành công | Lỗi |
| --- | --- | --- | --- |
| `GET /` | - | `{ banks: BankSummary[] }` (kèm số câu theo trạng thái, số báo cáo đang dùng) | - |
| `POST /` | `{ fromId?, version?, note? }`; không có `fromId` thì nhân bản bản đang xuất bản | `201 BankDetail` | 404/409 `bank_not_found`, 409 `version_taken` |
| `GET /template` | - | File xlsx mẫu trống định dạng đơn giản (`mau-bo-cau-hoi.xlsx`) | - |
| `POST /import` | Multipart `file` (xlsx ≤ 5 MB, định dạng đơn giản hoặc kỹ thuật), `version?`, `note?`, `dryRun?` (`true`/`false`) | `BankImportResult` `{ ok, imported, format, issues, changes, version, questions, groups, replacesDraft, bankId }`; còn lỗi thì không ghi gì, file không đúng mẫu thì `format: null` | 400 `invalid_file`, 413 `file_too_large` |
| `GET /:id` | - | `BankDetail` `{ bank, groups, questions, nextCodes }` | 404 `bank_not_found` |
| `PATCH /:id` | `{ version?, note? }` | `BankDetail` | 409 `bank_locked`, `version_taken` |
| `DELETE /:id` | - | `204` | 409 `bank_locked` |
| `GET /:id/export` | `format?` = `simple` (mặc định) hoặc `technical` | File xlsx nhập lại được. `simple`: tab `Hướng dẫn` và 01–10. `technical`: tab 01–10, 12, 18, 19, chỉ `admin` | 400 `invalid_request`, 403 `forbidden`, 404 `bank_not_found` |
| `POST /:id/validate` | - | `{ ok, issues, changes: { comparedTo, added, removed, changed } }` so với bản đang xuất bản | - |
| `POST /:id/publish` | - | `BankDetail`; bản đang xuất bản chuyển sang lưu trữ. Dùng được cho bản nháp và bản lưu trữ | 400 `bank_invalid`, 409 `already_published` |
| `POST /:id/questions` | `source`, `text`, tùy chọn `code`, `afterId` (`null` là đầu tab) và các trường câu hỏi | `201 BankDetail` | 400 `invalid_request`, `invalid_code`, `invalid_position`, `pillar_required`, `invalid_input_type`; 409 `code_taken` |
| `PATCH /:id/questions/:questionId` | Chỉ các trường muốn đổi | `BankDetail` | như trên, 404 `question_not_found`, 409 `code_locked` |
| `POST /:id/questions/bulk` | `{ ids (≤ 500), patch: { reviewStatus?, declarationLevel?, required?, rolloutStatus? } }` | `BankDetail` | 404 `question_not_found` |
| `POST /:id/questions/delete` | `{ ids }` | `BankDetail` | 404 `question_not_found` |
| `PUT /:id/order` | `{ source, ids }`: đủ mọi câu của tab theo thứ tự mới | `BankDetail` | 409 `order_outdated` |

Quy tắc: mọi thao tác sửa câu trên bản không phải nháp trả 409 `bank_locked`; nhóm lưu và thứ tự tính lại sau mỗi lần sửa; đổi nội dung hoặc hướng dẫn thì xóa bản dịch riêng trong `question_texts` của câu đó; duyệt câu mà để trống người, ngày duyệt thì tự điền.

#### Định dạng file Excel (GĐ 7.1)

- **Đơn giản:** tab `Hướng dẫn` (ô `B2` ghi phiên bản nguồn), 10 tab `01`–`10`, tab ẩn `Danh mục` chứa danh sách chọn. Cột: Mã câu, Trụ cột (trừ tab Hồ sơ), Chủ đề, Câu hỏi, Hướng dẫn điền, Bằng chứng gợi ý, Gợi ý cải thiện, Loại trả lời, Đơn vị, Bắt buộc, Mức khai báo, Trạng thái duyệt, Góp ý, Người duyệt, Ngày duyệt. Đủ 10 tab và đủ cột mới nhập được; ô chọn nhận cả nhãn tiếng Việt lẫn mã.
- **Kỹ thuật:** định dạng Google Sheet cũ. Nhận ra khi có tab 12 hoặc cột `Câu hỏi hiển thị`.
- Nhập file đơn giản thay toàn bộ câu của bản nháp đích. Bản nháp đích khi không gửi `version`: bản nháp trùng phiên bản nguồn của file, rồi bản nháp sửa gần nhất, rồi số phiên bản mới.
- Mã câu để trống: dùng lại mã của câu cùng tab, cùng nội dung nếu mã đó chưa bị dòng khác dùng (nên nhập lại cùng file không sinh mã mới), nếu không thì cấp số kế tiếp.
- `route`, `evidence_rule`, `rollout_status`, `report_section`, `source_ref` không có trong file đơn giản, được giữ theo mã câu (ưu tiên bản nháp đích, bản nguồn, bản đang xuất bản, rồi các bản khác). Câu ngành mới nhận `route` theo ngành của tab.
- File đơn giản chưa có câu nào được duyệt chỉ cảnh báo khi nhập; lúc xuất bản vẫn là lỗi.
- `changes` so với bản nháp bị thay, nếu không có thì so với bản đang xuất bản; chỉ tính khi `ok`.

### 6.3 Hệ thống và cài đặt (GĐ 7)

| Endpoint | Thành công | Lỗi |
| --- | --- | --- |
| `GET /admin/jobs` | `{ jobs: [{ name, intervalSeconds, tracked, lastRun }] }` | - |
| `POST /admin/jobs/:name/run` | `{ outcome, job }` | 404 `job_not_found` |
| `GET /admin/outbox?status=failed|pending|sent&limit=&offset=` | `{ items, total, counts }`; không trả nội dung thư | - |
| `POST /admin/outbox/:id/retry` | `204`, xếp gửi lại | 404 `not_found`, 409 `not_failed`, `cannot_retry` (thư đã xóa nội dung, ví dụ OTP) |
| `DELETE /admin/outbox/:id` | `204`, chỉ thư lỗi | 404 `not_found`, 409 `not_failed` |
| `GET /admin/files/health` | `{ checkedAt, kinds, missing, missingTotal, untracked, pendingPurge }` | - |
| `DELETE /admin/files/untracked` | `{ removed }`: tệp trên đĩa không có trong database và cũ hơn 24 giờ | - |
| `GET /admin/settings` | `{ feedbackInviteDelayDays, inquiryNotifyEmail, defaults }` | - |
| `PATCH /admin/settings` | `{ feedbackInviteDelayDays? (1–29), inquiryNotifyEmail? }`; `null` là quay về mặc định | 400 `invalid_request` |

### 6.4 Báo cáo đã xuất của doanh nghiệp (GĐ 7.2)

- `GET /admin/customers/:id` (và kết quả của `PATCH`) có thêm `exports`, mới nhất trước: `{ exportId, reportCode, createdAt, locale, status: "draft" | "complete", pdf, docx, expiresAt }`. `expiresAt` là thời điểm bản xuất đủ 7 ngày nếu báo cáo chưa gắn email đã xác minh, ngược lại là `null`. Job dọn dẹp xóa bản xuất sau thời điểm đó.
- `GET /admin/customers/:id/exports/:exportId/files/pdf|docx`: luồng tệp, `attachment` kèm `filename*`, `private, no-store`, `nosniff`.
- Lỗi: `401` chưa có phiên quản trị (phiên email của khách không dùng được), `403` vai trò `content`, `400` sai mã hoặc định dạng, `404 report_not_found` (bản xuất không còn hoặc thuộc doanh nghiệp khác), `404 file_not_found` (bản xuất không có định dạng đó hoặc tệp đã xóa).
- Mỗi lượt tải thành công ghi `audit_logs`: `action = customer.report_download`, `entity = company`, `entity_id` là mã doanh nghiệp, `meta = { reportCode, exportId, format }`. Lượt bị từ chối không ghi.
- Quản trị không tạo, sửa hay xóa riêng từng bản xuất. Xóa cả hồ sơ: mục 6.6.

### 6.5 Hồ sơ chờ tự xóa (GĐ 7.4, sửa ở GĐ 7.5)

- **Dữ liệu chăm sóc:** `care_status` khác `new`, hoặc có `care_note`, `assigned_admin_id`, `next_contact_at`. `first_contacted_at` không tính.
- **Hồ sơ đã xác minh email:** `companies.user_id` khác rỗng. Từ GĐ 7.6 hệ thống không bao giờ tự xóa hồ sơ này.
- Mỗi doanh nghiệp trong `GET /admin/customers`, `GET /admin/customers/:id` và kết quả `PATCH` có thêm `verified`, `autoRemoveAt` và `keptForCare`.
- `autoRemoveAt` khác `null` khi hồ sơ chưa xác minh email, không có dữ liệu chăm sóc và không báo cáo nào gắn email đã xác minh: là hạn muộn nhất trong các báo cáo (bản xuất mới nhất cộng 7 ngày; báo cáo chưa xuất thì ngày tạo cộng 7 ngày). Hồ sơ không còn báo cáo thì là `updated_at` cộng 7 ngày.
- `keptForCare` là `true` khi hồ sơ chưa xác minh email, có dữ liệu chăm sóc và không báo cáo nào gắn email đã xác minh.
- `GET /admin/customers?autoRemove=pending` chỉ trả các hồ sơ có `autoRemoveAt`, hạn gần nhất đứng đầu. Giá trị khác trả `400`. `GET /admin/customers/export` nhận cùng bộ lọc và có thêm cột cuối `Tự xóa sau`.
- **Nút Giữ lại (10/12/2026):** `PATCH /admin/customers/:id` nhận thêm `retentionHold` (boolean). `true` đặt `retentionHeldAt` bằng giờ hiện tại (bấm lại khi đang giữ không đổi mốc), `false` xóa mốc. Cả quản trị viên và vận hành đều gọi được; vai trò khác nhận `403`. Mỗi doanh nghiệp trả thêm `retentionHeldAt` (chuỗi ISO hoặc `null`); khi đang giữ thì `autoRemoveAt` là `null` và `keptForCare` là `false`. Ghi nhật ký `customer.retention_hold` (`meta.held`) chỉ khi trạng thái đổi; các thay đổi chăm sóc đi kèm vẫn ghi `customer.update`.
- `GET /admin/customers?retentionHold=held` chỉ trả các hồ sơ đang giữ (giá trị khác trả `400`). File xuất có thêm cột cuối `Đang giữ lại` (`có` hoặc trống).
- `q` tìm theo tên pháp lý, tên thương mại, email, mã số thuế và điện thoại. Điện thoại so theo chữ số, bỏ qua dấu cách, chấm, gạch, ngoặc; chỉ áp dụng khi `q` gồm toàn ký tự của số điện thoại. Từ GĐ 7.6, `q` của `GET /admin/inquiries` (và file xuất) tìm số điện thoại theo cùng cách.

### 6.6 Xóa hồ sơ doanh nghiệp (GĐ 7.6)

- `DELETE /admin/customers/:id`: chỉ vai trò `admin`. Trả `204`.
- Xóa trong một giao dịch: hồ sơ, `consents`, mọi báo cáo của hồ sơ, bản xuất, minh chứng, nháp gắn với các báo cáo đó. Tệp PDF, Word, minh chứng và logo bị đánh dấu xóa, xóa hẳn khỏi đĩa sau 7 ngày.
- Giữ lại: yêu cầu tư vấn (`company_id` đặt null), phản hồi (`report_id`, `export_id` đặt null), tài khoản người dùng, bản nháp chung không gắn báo cáo.
- Ghi `audit_logs`: `action = customer.delete`, `entity = company`, `meta = { reportCodes, exports, evidence }`, không chứa thông tin liên hệ.
- Lỗi: `401` chưa có phiên quản trị, `403` vai trò khác `admin`, `400` sai mã, `404 not_found` hồ sơ không còn.

## 7. Route cũ không chuyển sang v2

| Route cũ | Xử lý |
| --- | --- |
| `/api/brand-theme/analyze` | Giữ ở frontend nếu vẫn bật; gọi API v2 `POST /brand-theme/analyze` chỉ khi tính năng được bật (hiện tắt ở production) |
| `/api/ai-data/run` | Tương tự, công cụ `/cong-cu-ai` tắt ở production; giữ ngoài phạm vi v2 |
| Route handler Next.js gọi Apps Script | Đã xóa ở GĐ 8; web gọi thẳng `/api/v1` qua rewrite |

## 7.1 Web đã nối ở GĐ 8

- Next chuyển tiếp `/api/v1/:path*` tới `API_INTERNAL_URL` (mặc định `http://localhost:3001`, đọc cả lúc build cho rewrite); `proxyClientMaxBodySize` 60 MB, `proxyTimeout` 180 giây.
- `POST /companies` (multipart) nhận `reportCode`, `claimToken` và toàn bộ trường hồ sơ; tối đa 40 trường, tệp logo 1. 15 trường mở rộng (`PROFILE_FIELDS` trong `@esg/shared`) được kiểm tra bằng `profileSchema` và lưu trong `companies.profile`; sai thì 400 `invalid_company`.
- `POST /reports/exports` nhận PDF và Word trong một yêu cầu; `POST /reports/exports/:id/attach` gắn email bằng `attachToken` (giữ 7 ngày trong trình duyệt).
- Câu hỏi: `GET /survey-bank` trả thêm `route { sectorAny, capabilityAny }` cho từng câu; web chọn câu bằng `selectSurvey` (ROUTE-01).
- Lỗi trả dạng `{ error: { code, message } }`; web đổi mã lỗi thành thông báo tiếng Việt ở `lib/api-client.ts`.

## 7.2 Học và chứng nhận (GĐ A, 14/12/2026)

Công khai: `GET /learning/catalog` (cấp, số câu, học liệu bắt buộc; không có nội dung câu hỏi hay đáp án).

Người học (cookie `esg-user`, giới hạn 240 lần đọc/phút và 120 lần ghi tiến độ/phút mỗi người):

| Đường dẫn | Việc |
| --- | --- |
| `POST /learning/enrollments` | `{ level, industry, displayName }`: ghi danh, tên NFC, 2 đến 80 ký tự chữ Unicode; Level 4 bắt buộc chọn ngành |
| `GET /learning/my-courses` | Khóa đã ghi danh kèm tiến độ từng học liệu bắt buộc |
| `GET /learning/assets/{code}` | Thông tin học liệu và tiến độ; mở một phiên đo mới |
| `GET /learning/assets/{code}/file?lang=en\|fr\|zh` | Luồng tệp, hỗ trợ `Range` (206), `ETag` theo tệp thực trả về. `lang` chọn tệp riêng của ngôn ngữ, không có thì trả tệp chung |
| `POST /learning/progress` | `{ assetCode, segments:[{start,end,rate}] }` cho video hoặc `{ assetCode, activeSeconds }` cho ảnh |

Quy tắc đo: mỗi lần gửi chỉ cộng tối đa bằng thời gian thực đã trôi từ lần gửi trước cộng 2 giây (trần 60 giây); đoạn có tốc độ trên mức tối đa hoặc vượt thời lượng bị bỏ; đoạn xem lại không tăng độ phủ; video hoàn thành khi độ phủ duy nhất đạt thời lượng trừ 1,5 giây; ảnh hoàn thành khi đủ giây hoạt động cấu hình. Câu kiểm tra hiểu của học liệu đọc là câu nền tảng gắn học liệu đó trong bài thi (giai đoạn B).

Quản trị (`admin` hoặc `content`):

| Đường dẫn | Việc |
| --- | --- |
| `GET /admin/learning/releases`, `GET /admin/learning/releases/{id}` | Danh sách và chi tiết kèm kiểm tra điều kiện xuất bản |
| `POST /admin/learning/releases/import` | Nhập xlsx (multipart `file`, tùy chọn `version`, `note`); chỉ nhập khi không còn lỗi, thay bản nháp hiện có |
| `POST /admin/learning/releases/{id}/assets/{code}/file` | Tải ảnh/video (tối đa 50 MB) lên bản nháp |
| `POST /admin/learning/releases/{id}/assets/{code}/file/{locale}` | Tải tệp riêng cho `en`, `fr`, `zh` (multipart `file`, thêm `durationSeconds` cho video); chỉ bản nháp; ghi `learning.asset_locale_upload` |
| `DELETE /admin/learning/releases/{id}/assets/{code}/file/{locale}` | Xóa tệp riêng, ngôn ngữ đó dùng lại tệp chung; ghi `learning.asset_locale_remove` |
| `POST /admin/learning/releases/{id}/publish`, `DELETE /admin/learning/releases/{id}` | Xuất bản; xóa bản nháp |
| `GET /admin/learning/releases/template`, `GET /admin/learning/releases/{id}/export` | Tải file xlsx mẫu; xuất một phiên bản ra xlsx (nhập lại được nguyên vẹn, kể cả `open_levels`) |
| `POST /admin/learning/releases/{id}/clone` | Sao chép phiên bản đã xuất bản hoặc lưu trữ thành bản nháp (`version` tùy chọn); 409 `draft_exists` nếu đã có bản nháp. Tệp học liệu dùng chung, không nhân đôi |
| `GET /admin/learning/releases/{id}/questions?level=&approval=&cluster=&industry=&domain=&q=` | Danh sách câu hỏi (`domain=none` là chưa gán nhóm) |
| `POST /admin/learning/releases/{id}/questions`, `PATCH .../questions/{code}`, `DELETE .../questions/{code}` | Thêm, sửa từng phần, xóa câu (chỉ bản nháp; 409 `not_draft` với bản khác). Sửa nội dung câu đã duyệt mà không gửi `approval` thì trả `approvalReset: true` và câu về `pending`; duyệt ghi `reviewer` và `reviewedOn` |
| `POST /admin/learning/releases/{id}/questions/bulk` | `{ codes, approval?, domain? }` đổi hàng loạt |
| `POST /admin/learning/releases/{id}/assets`, `PATCH .../assets/{code}`, `DELETE .../assets/{code}` | Thêm, sửa, xóa học liệu; đánh dấu video bắt buộc đồng bộ `mandatoryVideos` trong cấu hình; 409 `asset_in_use` khi còn câu hoặc cấu hình dùng |
| `PATCH /admin/learning/releases/{id}/config` | Cấp đang mở, ngưỡng đạt, thời gian chờ, đọc ảnh, video, ma trận đề (tổng câu phải bằng ESG cộng nền tảng) |
| `PUT /admin/learning/releases/{id}/practice/{code}`, `DELETE .../practice/{code}` | Lưu hoặc xóa bài thực hành và tiêu chí (tổng trọng số 100, tiêu chí đặt tên `{mã bài}-C{n}`, mỗi cấp một bài, Level 4 mỗi ngành một bài) |

Thi và chứng nhận (GĐ B), người học, `Cache-Control: private, no-store`:

| Đường dẫn | Việc |
| --- | --- |
| `GET /learning/exams/overview` | Trạng thái thi từng cấp: chưa mở, đang làm, chờ thi lại, đã có chứng nhận, chờ thực hành, sẵn sàng |
| `POST /learning/exams/attempts` | `{ level, industry?, displayName }`: tạo đề hoặc tiếp tục lượt đang làm (không cần học xong học liệu từ 19/12). Lỗi 409: đã có chứng nhận, đang chờ thi lại; 422 thiếu câu |
| `GET /learning/exams/attempts/{id}` | Đề (không có đáp án đúng), câu đã lưu, giờ máy chủ; sau nộp: kết quả |
| `PUT /learning/exams/attempts/{id}/answers` | Lưu đáp án (chỉ số hiển thị); từ chối sau khi nộp |
| `POST /learning/exams/attempts/{id}/submit` | Chấm ở máy chủ, nộp lại trả đúng kết quả cũ; đạt Level 1 thì cấp chứng nhận |
| `GET /learning/certificates`, `GET /learning/certificates/{credentialId}` | Chứng nhận của tôi |

| `GET /learning/practice/enrollments/{id}` | Trạng thái thực hành (`certified`, `theory_required`, `can_submit`, `waiting`), bài, rubric, lịch sử |
| `POST /learning/practice/files` | Tải tệp thực hành (multipart `file`, 20 lần/giờ) |
| `POST /learning/practice/submissions` | Nộp bài (10 lần/giờ); 409 `not_eligible` khi đang chờ chấm hoặc đã đạt |
| `GET /learning/practice/submissions/{id}/files/{fileId}` | Tải lại tệp của mình |

Quản trị (`admin`/`content`): `GET /admin/learning/practice?status=&q=`, `GET /admin/learning/practice/{id}`, `POST /admin/learning/practice/{id}/review` (400 thiếu tiêu chí hoặc thiếu nhận xét; 409 `not_passing`, `already_reviewed`), `GET /admin/learning/practice/{id}/files/{fileId}`, `GET /admin/learning/stats`. `POST /learning/exams/attempts` trả 409 `pending_practice` khi chưa duyệt thực hành.

Công khai: `GET /public/credentials/{credentialId}` (giới hạn theo IP; 400 mã sai dạng, 404 không có). Quản trị: `GET /admin/learning/credentials?q=&status=` (`admin`/`content`), `POST /admin/learning/credentials/{id}/revoke` `{ reason }` (chỉ `admin`).

Biến môi trường `LEARNING_ALLOW_PENDING_CONTENT=true` (chỉ ngoài production, API từ chối khởi động nếu bật ở production) cho phép dùng câu "Chờ duyệt" và câu chưa có nhóm năng lực.

## 8. Quy tắc chung

- Idempotency: `POST /companies` theo mã báo cáo; hoàn tất tải lên theo `upload_id`.
- Phân trang `limit`/`offset` cho danh sách (CRM, bài viết, bản dịch).
- Mọi mốc thời gian trả về ISO 8601 UTC; giao diện hiển thị múi giờ `Asia/Ho_Chi_Minh`.
- Không bao giờ trả băm, token, đường dẫn tệp trên đĩa ra ngoài.
