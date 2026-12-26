# ESGstudio v2: Thiết kế database

PostgreSQL 18, ORM Drizzle `0.45.4`, migration bằng `drizzle-kit 0.31.11`. Tài liệu này mô tả bảng, cột chính, ràng buộc và việc dọn dữ liệu mồ côi. Mã Drizzle đã viết ở Giai đoạn 1 (`apps/api/src/database/schema/`), migration đầu tiên là `apps/api/drizzle/0000_init.sql` (29 bảng). Khi sửa schema, sửa mã Drizzle rồi chạy `pnpm db:generate`, không sửa tay file SQL đã sinh.

Quy ước chung:

- Khóa chính `id uuid` kiểu UUIDv7, sinh ở ứng dụng (thư viện `uuid`); cột còn có giá trị mặc định `uuidv7()` của PostgreSQL 18 để công cụ nhập dữ liệu và SQL thủ công vẫn sinh đúng. Mã dễ đọc (`ESG-...`, `RX-...`, `TV-...`) là cột riêng, duy nhất.
- Mọi bảng có `created_at timestamptz not null default now()`; bảng có sửa đổi có thêm `updated_at` (ứng dụng cập nhật khi ghi, không dùng trigger).
- Giá trị trạng thái/loại lưu bằng **mã enum tiếng Anh**, kiểu `text` kèm ràng buộc `check` (đã chọn `text` + `check` thay vì enum Postgres để thêm giá trị mới chỉ cần một migration đổi `check`). Danh sách giá trị nằm ở `schema/enums.ts`. Không lưu nhãn tiếng Việt.
- Email lưu chữ thường: ứng dụng chuẩn hóa, database chặn bằng `check (email = lower(email))` (đã chọn cách này, không dùng `citext`), có chỉ mục duy nhất.
- Xóa mềm chỉ dùng ở bảng `files` (`deleted_at`) để job dọn tệp trên đĩa; các bảng khác xóa cứng.

## 1. Người dùng và xác thực

| Bảng | Cột chính | Ràng buộc / ghi chú |
| --- | --- | --- |
| `users` | `id`, `email`, `email_verified_at`, `guest` (migration `0011`), `last_login_at` | `email` duy nhất; `guest = true` là tài khoản khách chưa xác nhận email (email giả `@guest.invalid`) |
| `user_sessions` | `id`, `user_id`, `token_hash`, `expires_at`, `user_agent`, `ip_hash` | `token_hash` duy nhất; xóa theo `user_id` cascade; hết hạn sau 30 ngày |
| `otp_challenges` | `id`, `email`, `code_hash`, `purpose`, `expires_at`, `attempts`, `consumed_at` | Mã 6 số chỉ lưu băm; hạn 600 giây; tối đa 5 lần thử; gửi lại cách 60 giây; 3 lần/giờ/email |
| `rate_limits` | `key`, `window_start`, `hits` | Khóa chính `(key, window_start)`; chỉ đếm tần suất thật (đăng nhập, gửi mã, tải lên, kiểm tra lại); thay cho `createRateWindow` trong RAM |
| `usage_budgets` | `scope`, `subject`, `window_start`, `used`, `created_at`, `updated_at` | Khóa chính `(scope, subject, window_start)`; `scope` thuộc `translation`, `evidence_review`, `evidence_review_user`, `evidence_review_ip`; `subject` là mã người dùng (hoặc băm IP) ở phạm vi theo người hoặc IP, còn lại rỗng. Giữ chỗ trọn bộ bằng `reserve`, hoàn bằng `release` (migration `0022`, chỉ nới ràng buộc `scope` và `reason`). Hạn mức gọi AI theo ngày, tách khỏi `rate_limits` từ migration `0015` |
| `admin_users` | `id`, `email`, `name`, `password_hash`, `role`, `active`, `failed_attempts`, `locked_until` | `role` thuộc `admin`, `content`, `ops`; email duy nhất |
| `admin_sessions` | `id`, `admin_id`, `token_hash`, `expires_at` | Cascade theo `admin_id` |

## 2. Ngân hàng câu hỏi (có phiên bản)

| Bảng | Cột chính | Ghi chú |
| --- | --- | --- |
| `question_banks` | `id`, `version`, `status` (`draft`/`published`/`archived`), `published_at`, `note` | Chỉ một bản `published` tại một thời điểm (chỉ mục duy nhất từng phần) |
| `question_groups` | `id`, `bank_id`, `code` (ví dụ `P-G01`), `title`, `position`, `track` (`profile`/`core`/`sector`) | Nhóm lưu theo từng 5 câu cho việc lưu nháp; `(bank_id, code)` duy nhất |
| `questions` | `id`, `bank_id`, `group_id`, `code` (ví dụ `P-001`, `C-001`), `source` (`PROFILE`/`COMMON`/mã ngành), `pillar` (`E`/`S`/`G`, null ở hồ sơ), `topic`, `input_type`, `unit`, `required`, `text`, `guidance`, `evidence_hint`, `improvement_hint`, `report_section`, `declaration_level`, `evidence_rule` (`jsonb`, nullable), `review_status`, `review_note`, `reviewed_by`, `reviewed_on`, `rollout_status`, `position`, `source_ref` | `(bank_id, code)` duy nhất; điều kiện hiển thị (`route`) từ migration `0019` nằm ở bảng `question_route_tags`; không có thẻ nào nghĩa là hiển thị cho mọi doanh nghiệp (cột `ALL` trong xlsx); cột `questions.route` jsonb chỉ còn là bản sao lưu cũ, mã không đọc hay ghi; `declaration_level` là `basic`/`extended`; `review_status` là `pending`/`changes`/`approved`/`rejected` ("Chờ duyệt"/"Cần sửa"/"Đã duyệt"/"Loại bỏ"), chỉ `approved` vào khảo sát; `rollout_status` là `not_started`/`in_progress`/`testing`/`done`, chỉ để theo dõi (bốn cột duyệt và triển khai, hai trạng thái mới thêm ở migration `0005`); `input_type` **không** ràng buộc `check`, vì bộ v0.1 còn có `CONSENT`, `PERIOD`, `SECTOR`, `SECTORS` ngoài 8 kiểu của `@esg/shared` (kiểm tra ở công cụ nhập: ngoài hồ sơ chỉ được dùng 8 kiểu của `@esg/shared`); `evidence_rule` nạp từ tab 18 (quy tắc) và tab 19 (`testCases`), chưa dùng; `pillar` và `topic` tách từ cột "Chủ đề" (`E · Quản lý` → `E`, `Quản lý`), chủ đề không có tiền tố E/S/G xếp vào `G` như bản demo (thêm ở migration `0001`) |
| `question_route_tags` | `question_id` (cascade), `kind` (`sector`/`capability`), `code`, `position` | Khóa chính `(question_id, kind, code)`, duy nhất `(question_id, kind, position)`, chỉ mục `(kind, code)` để tìm câu theo ngành hoặc hoạt động. Câu ở tab ngành có một thẻ `sector` là mã ngành và các thẻ `capability`; mã ứng dụng dựng lại dạng `{"sector_any":[...],"capability_any":[...]}` ở `question-bank/question-routes.ts`, nên API và file xlsx không đổi (migration `0019`, 24/12/2026) |
| `question_texts` | `question_id`, `locale`, `text`, `guidance` | Bản dịch chỉnh tay theo câu; bản tự động nằm ở `translations` |

Khi admin xuất bản một bản nháp, hệ thống kiểm tra tính hợp lệ (id không trùng, route đúng cú pháp, nhóm không rỗng) rồi chuyển bản cũ sang `archived`. Báo cáo cũ vẫn tham chiếu được đúng bản đã dùng.

## 3. Doanh nghiệp, báo cáo, bản nháp

| Bảng | Cột chính | Ghi chú |
| --- | --- | --- |
| `companies` | `id`, `user_id` (nullable), `legal_name`, `trade_name`, `tax_code`, `legal_form`, `countries`, `primary_sector`, `secondary_sectors` (mảng), `headcount_tier`, `revenue_band`, `contact_name`, `contact_email`, `contact_phone`, `logo_file_id`, các cột hồ sơ mở rộng (`industry`, `address`, `report_period`, `report_year`, `report_scope`, `advisory_need`, `assessment_need`, `sites`, `activities`, `capabilities` mảng, `has_employees`, `has_contractors` (chỉ `yes`/`no`/`unknown`), `markets`, `supplier_groups`, `downstream_groups`, `data_limitations`, `confirming_role`; từ migration `0018`), `profile` (`jsonb`, chỉ còn là bản sao lưu cũ, mã không đọc hay ghi), `care_status` (`new`/`contacting`/`following_up`/`converted`/`closed`, mặc định `new`), `next_contact_at`, `first_contacted_at`, `care_note`, `assigned_admin_id` (nullable, đặt null khi xóa quản trị viên; thêm ở GĐ 5), `retention_held_at` (nullable; có giá trị nghĩa là quản trị đã bấm Giữ lại, không tự xóa; migration `0006`) | Mọi trường hồ sơ là cột thật. `trade_name`, `legal_form`, `countries` (tách từ chữ tự do theo dấu phẩy, chấm phẩy, xuống dòng), `secondary_sectors`, `revenue_band` là các cột có sẵn nay mới được điền; chuỗi rỗng lưu là null. Migration `0018` (23/12/2026) chuyển dữ liệu từ `profile`, có bước kiểm tra giá trị từng trường, lệch thì hủy toàn bộ |
| `consents` | `id`, `company_id`, `kind` (`advisory`/`verification`/`matching`/`research`), `granted`, `granted_at`, `text_version`, `form_version` | Ứng với P-017 đến P-020; lịch sử đổi ý giữ lại (mỗi lần đổi một dòng) |
| `reports` | `id`, `code` (`ESG-YYYYMMDD-XXXX`), `company_id`, `owner_user_id` (nullable), `status` (`draft`/`exported`), `bank_version_id`, `last_export_at` | `code` duy nhất; `owner_user_id` đặt qua luồng gắn email; nếu chủ khác thì báo xung đột |
| `report_exports` | `id`, `export_code` (`RX-YYYYMMDD-XXXXXX`), `report_id`, `bank_version_id`, `snapshot` (`jsonb`), `pdf_file_id`, `docx_file_id`, `locale`, `brand`, `status` (`draft`/`complete`, thêm ở migration `0002`: bản xuất này làm từ khảo sát chưa hoàn tất hay đã hoàn tất) | Giữ mọi lần xuất (từ GĐ 7.3); chỉ xóa khi người dùng tự xóa hoặc báo cáo chưa gắn email quá 7 ngày (mục 8) |
| `report_drafts` | `id`, `user_id`, `report_id` (nullable), `data` (`jsonb`, định dạng nháp v2), `schema_version`, `updated_at` | Chỉ cho người dùng đã xác thực; mỗi `(user_id, report_id)` một dòng |
| ~~`upload_sessions`~~ | (không tạo) | Đã bỏ theo QĐ-12 (chốt theo đề xuất): tải báo cáo một lần qua multipart, không còn tải theo đoạn |

## 4. Tệp, minh chứng

| Bảng | Cột chính | Ghi chú |
| --- | --- | --- |
| `files` | `id`, `storage_key`, `kind` (`logo`/`evidence`/`export_pdf`/`export_docx`/`post_image`/`post_cover`/`press_video`), `mime`, `size`, `sha256`, `owner_user_id`, `original_name`, `referenced_at`, `deleted_at` | `storage_key` duy nhất; tệp chưa được tham chiếu sau 24 giờ bị dọn |
| `evidence_files` | `id`, `report_id`, `question_code`, `file_id`, `uploaded_by_user_id` | `(report_id, question_code, file_id)` duy nhất; tối đa số tệp theo QĐ-01; chỉ người dùng đã xác thực |
| `evidence_reviews` | `id`, `evidence_file_id`, `status` (`pending`/`valid`/`invalid`/`unchecked`), `reason` (thêm `awaiting_report`), `confidence`, `note`, `model`, `prompt_version`, `attempts`, `reviewed_at`, `override_status` (`valid`/`invalid`/null), `override_note`, `overridden_by_admin_id` (set null khi xóa tài khoản), `overridden_at` | `evidence_file_id` duy nhất; ghi đè do quản trị (migration `0021`, 26/12/2026, chỉ thêm cột); xóa theo `evidence_files`; xem `ai-kiem-tra-minh-chung.md` (migration `0012`, 21/12/2026) |

## 5. CRM, phản hồi, nội dung

| Bảng | Cột chính | Ghi chú |
| --- | --- | --- |
| `inquiries` | `id`, `code` (`TV-...`/`KD-...`), `kind` (`consulting`/`verification`), `status`, `priority`, `source` (mặc định `website`), `form_version`, `company_id` (nullable), `company_name`, `headcount_tier`, `sector`, `contact_phone`, `contact_email`, `message`, `contact_consent`, `contact_consent_at`, `assigned_admin_id`, `first_contacted_at`, `follow_up_at`, `outcome` | Đã chốt ở Giai đoạn 1 theo các cột và danh sách chọn của Sheet "Đăng ký Tư vấn & Kiểm định". `status` (9 giá trị): `new` (Mới tiếp nhận), `contacting` (Đang liên hệ), `awaiting_customer` (Chờ khách phản hồi), `scheduled` (Đã hẹn tư vấn), `quoted` (Đã gửi báo giá), `in_progress` (Đang thực hiện), `done` (Hoàn tất), `declined` (Không tiếp tục), `invalid` (Trùng / không hợp lệ). `priority`: `normal` (Bình thường), `high` (Cao), `urgent` (Khẩn). `contact_consent`: `yes`/`no`/`unconfirmed` (Có/Không/Chưa xác nhận). Cột `contact jsonb` trong bản thiết kế đầu được thay bằng các cột riêng để lọc và xuất file theo cột Sheet (QĐ-18). Nhãn tiếng Việt ánh xạ ở giao diện |
| `inquiry_notes` | `id`, `inquiry_id`, `admin_id`, `body` | Ghi chú nội bộ của người xử lý |
| `feedbacks` | `id`, `code` (`FB-...`), `kind` (`direct`/`invite`), `email`, `source`, `report_id`, `export_id`, `token_hash`, `invite_sent_at`, `submitted_at`, `rating`, `comment`, `form_version` | Thư mời gửi sau 5 ngày (job `send-feedback-invites`); token một lần cho liên kết đánh giá; chỉ mục duy nhất từng phần cho phép đúng một thư mời cho mỗi báo cáo |
| `posts` | `id`, `slug`, `locale` (mặc định `vi`), `section` (`thanh-tuu`/`tin-tuc`), `category`, `author_name`, `read_minutes` (1–120), `featured`, `popular`, `spotlight`, `like_base`, `legacy_code`, `title`, `excerpt`, `body` (`jsonb` ProseMirror), `cover_file_id`, `cover_url`, `status` (`draft`/`published`), `published_at`, `author_admin_id` | `slug` duy nhất theo `(locale, section)`; `legacy_code` duy nhất, giữ mã bài cũ để nhập dữ liệu; `like_base` là số lượt thích cũ; ảnh bìa trong hệ thống nằm ở `cover_file_id`, ảnh bìa ngoài ở `cover_url`; chỉ nhập bài tiếng Việt, ngôn ngữ khác lấy từ `translations` (cột mới thêm ở migration `0004`) |
| `post_files` | `post_id`, `file_id` | Cho biết ảnh nào đang được bài dùng, phục vụ dọn ảnh không còn dùng |
| `post_likes` | `post_id`, `voter_key_hash`, `created_at` | Khóa chính `(post_id, voter_key_hash)`; `voter_key_hash` là HMAC của mã trong cookie `esg-viewer`; xóa theo bài; xem QĐ-06 |
| `achievement_stats` | `id`, `value`, `label`, `position` (duy nhất), `created_at`, `updated_at` | Số liệu dải màu xanh trang Thành tựu, tối đa 8 dòng (kiểm tra ở ứng dụng), thay khóa `achievements` của bảng `site_stats` (migration `0014`, 23/12/2026); bảng `site_stats` đã bị xóa |
| `reference_standards` | `id`, `code` (duy nhất, mã cũ như `gri`), `name`, `subtitle`, `description`, `logo_file_id` (khóa ngoại `files`, `set null`), `overview`, `scope`, `benefits`, `position` (duy nhất), `created_at`, `updated_at` | Chuẩn và khung tham chiếu (migration `0013`, 22/12/2026), thay khóa `reference-standards` của `site_stats` (JSON cũ chỉ bị xóa cùng bảng `site_stats` ở migration `0014`); logo bắt buộc là tệp trong hệ thống, không nhận URL ngoài |
| `reference_standard_links` | `standard_id` (`cascade`), `label`, `url`, `position` | Liên kết tài liệu tham khảo của từng chuẩn; duy nhất `(standard_id, position)` |
| `reference_placements` | `placement` (`general`/`strip`/`group_e`/`group_s`/`group_g`), `standard_id` (`cascade`), `position` | Vị trí hiển thị của chuẩn; khóa chính `(placement, standard_id)`, duy nhất `(placement, position)` |
| `reference_group_extras` | `group_code` (`E`/`S`/`G`), `extra`, `updated_at` | Dòng chữ bổ sung dưới mỗi nhóm môi trường, xã hội, quản trị |
| `featured_client_tabs` | `id`, `code` (duy nhất), `name`, `position` (duy nhất), `created_at`, `updated_at` | Tab ngành nghề của khối khách hàng và đối tác (migration `0013`), thay khóa `featured-clients` |
| `featured_client_settings` | `singleton` (khóa, luôn `true`), `display_mode` (`tabs` hoặc `all`), `updated_at` | Một dòng duy nhất: chế độ hiển thị khối khách hàng, đối tác trên website (migration `0020`) |
| `post_categories` | `id`, `code` (duy nhất, mã ASCII cố định, không đổi khi đổi tên), `section` (`thanh-tuu`/`tin-tuc`), `name`, `position`, `created_at`, `updated_at` | Chuyên mục bài viết do quản trị viên quản lý; duy nhất `(section, name)`; `posts.category_id` trỏ tới đây (`restrict`), cột `posts.category` cũ giữ lại một bản phát hành, không còn đọc, ghi |
| `press_items` | `id`, `code` (duy nhất), `kind` (`video`/`article`), `title`, `source`, `description`, `article_url`, `video_file_id` (khóa ngoại `files`, `cascade`), `video_link`, `position` (duy nhất) | Mục tab Báo chí và Truyền hình; ràng buộc: bài báo có `article_url`, không có video; video có đúng một trong tệp hoặc link |
| `featured_client_logos` | `id`, `code` (duy nhất), `tab_id` (`cascade`), `file_id` (khóa ngoại `files`, `cascade`), `name`, `position` | Logo thuộc tab; duy nhất `(tab_id, position)` |
| `translations` | `source_hash`, `locale` (`en`/`fr`/`zh`), `source_text`, `auto_text`, `manual_text`, `failed_attempts`, `retry_after`, `updated_at` | Khóa chính `(source_hash, locale)`; `source_hash` là 16 ký tự đầu của sha256 trên văn bản NFC như hiện tại, để dữ liệu cũ nhập vào nguyên vẹn; thứ tự ưu tiên: `manual_text` > bảng thuật ngữ `apps/api/data/glossary.json` (`exact`) > `auto_text` > tiếng Việt; `failed_attempts` và `retry_after` giãn cách các lần thử lại khi bản máy trả về không hợp lệ (1, 6, 24, 72 giờ, sau 5 lần thì dừng tới khi bấm thử lại) |

## 6. Hệ thống

| Bảng | Cột chính | Ghi chú |
| --- | --- | --- |
| `email_outbox` | `id`, `to_email`, `template`, `payload` (`jsonb`), `status` (`pending`/`sent`/`failed`), `attempts`, `next_attempt_at`, `sent_at`, `error` | Thử lại có giãn cách; OTP không ghi mã rõ vào `payload` ngoài thời gian cần gửi |
| `audit_logs` | `id`, `actor_type`, `actor_id`, `action`, `entity`, `entity_id`, `meta` (`jsonb`), `ip_hash` | Ghi mọi thao tác quản trị đổi dữ liệu và xuất file CRM |
| `job_runs` | `id`, `job`, `started_at`, `finished_at`, `status`, `detail` | Theo dõi việc nền, kèm advisory lock |
| `settings` | `key`, `value` (`jsonb`) | Cấu hình sửa được từ admin (đã làm GĐ 7): `feedback.invite_delay_days` (1–29), `inquiry.notify_email`; không có dòng thì dùng mặc định (5 ngày, `ADMIN_NOTIFY_EMAIL`) |

## 7. Chỉ mục quan trọng

- `users(email)`, `reports(code)`, `report_exports(export_code)`, `inquiries(code)`, `files(storage_key)`: duy nhất.
- `reports(owner_user_id, updated_at desc)` cho "Báo cáo của tôi".
- `report_exports(report_id, created_at desc)` cho việc liệt kê bản xuất của một báo cáo, mới nhất trước.
- `inquiries(status, created_at desc)`, `inquiries(kind, created_at desc)` cho CRM.
- `otp_challenges(email, created_at desc)`, `rate_limits(window_start)`, `usage_budgets(window_start)` cho dọn dẹp và kiểm tra tần suất.
- `questions(bank_id, group_id, position)`.

## 7.1 Học và chứng nhận (migration `0007_learning_content`, 14/12/2026)

| Bảng | Nội dung |
| --- | --- |
| `learning_releases` | Phiên bản nội dung học: `version` duy nhất, `status` (draft/published/archived, chỉ một bản published), các cột ngưỡng (`gate_version`, `overall_pass_rate`, `platform_pass_rate`, `platform_score_share`, `video_coverage_ratio`, `video_max_speed`, `read_active_seconds`, `retry_cooldown_hours`, có ràng buộc khoảng giá trị), `content_version`; `config` jsonb chỉ còn là bản sao lưu cũ (null ở bản mới), xem migration `0017` bên dưới |
| `learning_assets` | Học liệu theo release: `code` (IMG-/VID-), `kind`, `duration_seconds`, `file_id` → `files` (kind `learning_media`), `asset_version` (tăng khi tệp đổi, tính lúc xuất bản) |
| `learning_asset_files` | Tệp riêng theo ngôn ngữ của một học liệu (migration `0010`): `asset_id` → `learning_assets` (xóa theo), `locale` (`en`, `fr`, `zh`), `file_id` → `files`, `duration_seconds` (video); duy nhất theo (`asset_id`, `locale`). Không có dòng = dùng `learning_assets.file_id` chung |
| `learning_questions` | Câu hỏi theo release: cấp, ngành, cụm (esg/platform), `domain` (5 nhóm năng lực, có thể rỗng ở môi trường thử), `options`, `answer_key` (chỉ số 0 đến 3), `approval`, mã học liệu và điều kiện học |
| `learning_enrollments` | Ghi danh: `user_id`, `level`, `industry`, `display_name` đã xác nhận; duy nhất theo (user, level, industry) |
| `learning_asset_progress` | Tiến độ: `user_id`, `asset_code`, `asset_version`, đoạn đã xem gộp `intervals`, `coverage_seconds`, `active_seconds`, mốc phiên, `completed_at`; duy nhất theo (user, code, version) |

GĐ D không thêm bảng. Phần soạn nội dung ghi vào `learning_questions`, `learning_assets` `learning_practice_tasks`, `learning_practice_criteria` và cấu hình của bản nháp (cột ngưỡng trên `learning_releases`, bảng `learning_release_open_levels`, `learning_release_mandatory_videos`, `learning_exam_matrix`); nhật ký ở `audit_logs` với các hành động `learning.question_*`, `learning.asset_*`, `learning.config_update`, `learning.practice_*`, `learning.clone`.

Migration `0008_learning_exams` (GĐ B):

| Bảng | Nội dung |
| --- | --- |
| `learning_attempts` | Lượt thi: `user_id`, `enrollment_id` (cascade), `release_id` (restrict), `level`, `industry`, `status` (in_progress/submitted), `started_at`, `deadline_at`, `submitted_at`, `exam` jsonb (mã câu và ánh xạ đảo đáp án), `answers`, `result`, `score_total`, `passed_theory`; duy nhất một lượt `in_progress` cho mỗi (user, level, industry) |
| `learning_credentials` | Chứng nhận: `credential_id` duy nhất, `user_id` (nullable, set null), `attempt_id` (nullable, set null, duy nhất), tên người nhận đã chụp, cấp, ngành, hạng, điểm, nhóm, phiên bản nội dung, `status` (issued/revoked), thông tin thu hồi; duy nhất một chứng nhận `issued` cho mỗi (user, level, industry) |
| `learning_credential_counters` | `level`, `year`, `last_number`: cấp số thứ tự mã |

| `learning_practice_submissions` | Lượt nộp thực hành: `user_id`, `enrollment_id`, `attempt_id` (cascade), `release_id`, cấp, ngành, `task_code`, `task_title`, `round` (duy nhất theo lượt thi), `status` (submitted/revision/approved/rejected), tóm tắt, liên kết, ngôn ngữ; chỉ một dòng `submitted` mỗi lượt thi (chỉ mục duy nhất một phần) |
| `learning_practice_files` | Tệp đính kèm lượt nộp: `submission_id`, `file_id` (kind `practice_file`, duy nhất) |
| `learning_practice_reviews` | Kết quả chấm: `submission_id` duy nhất, người chấm, điểm từng tiêu chí (jsonb), phần trăm, `required_met`, quyết định, nhận xét |

Migration `0009_learning_practice`. Bài thực hành và rubric lúc đầu nằm trong `learning_releases.config.practiceTasks`; từ migration `0016` (23/12/2026) nằm ở bảng `learning_practice_tasks` (`release_id` cascade, `code`, `level`, `industry`, `title`, `deliverables`, `format`, `condition`, `position`; duy nhất `(release_id, code)` và `(release_id, level, industry)`) và `learning_practice_criteria` (`task_id` cascade, `code`, `title`, `weight` 0 đến 100, `required`, `description`, `position`). Khóa JSON cũ `practiceTasks` trong `config` của các bản đã có được giữ nguyên làm bản sao lưu một đợt phát hành, mã không còn đọc hay ghi nó (bản sao chép và bản nhập mới không mang theo). Xóa người dùng thì xóa ghi danh, tiến độ, lượt thi (cascade); chứng nhận được giữ với tên đã chụp.

Migration `0017_release_config_tables` (23/12/2026): cấu hình học tách khỏi `learning_releases.config`. Các ngưỡng thành cột thật; `learning_release_open_levels` (`release_id` cascade, `level` 1 đến 5, khóa chính cả hai); `learning_release_mandatory_videos` (`release_id` cascade, `asset_code`, `position`; khóa chính `(release_id, asset_code)`, duy nhất `(release_id, position)`; không có khóa ngoại vì mã video có thể chưa nhập); `learning_exam_matrix` (`release_id` cascade, `level` 1 đến 5, `total`, `esg`, `platform`, `minutes`, `note`; ràng buộc `total = esg + platform`). Migration có bước kiểm tra số dòng và giá trị, lệch hoặc vi phạm ràng buộc thì hủy toàn bộ. Cột `config` được giữ (cho phép null) làm bản sao lưu một đợt phát hành, mã không đọc hay ghi nó; bản sao chép và bản nhập mới để null. Kho `learning/release-config.ts` (`loadReleaseConfig`, `writeReleaseConfig`); API giữ nguyên hình dạng.

## 8. Dọn dữ liệu mồ côi (job nền)

| Dữ liệu | Điều kiện dọn | Tần suất |
| --- | --- | --- |
| `otp_challenges` | Đã hết hạn hoặc đã dùng quá 1 ngày | Hằng giờ (đã làm GĐ 2) |
| `user_sessions`, `admin_sessions` | Hết hạn | Hằng giờ (đã làm GĐ 2) |
| `rate_limits`, `usage_budgets` | `window_start` cũ hơn 2 ngày | Hằng ngày (đã làm GĐ 2; job `cleanup-rate-limits` dọn cả hai bảng) |
| `files` chưa tham chiếu | `referenced_at` rỗng sau 24 giờ → xóa mềm, 7 ngày sau xóa tệp trên đĩa rồi xóa dòng | Hằng giờ (đã làm GĐ 4, `cleanup-orphan-files`) |
| `companies` | Báo cáo cuối cùng bị xóa → xóa hồ sơ trong cùng giao dịch, chỉ khi hồ sơ chưa xác minh email (`user_id` rỗng) và không có dữ liệu chăm sóc (từ GĐ 7.6); kể cả `consents`; logo đánh dấu xóa; `inquiries.company_id` đặt null. Danh sách quản trị báo trước ngày xóa (GĐ 7.4). Quản trị viên xóa tay được mọi hồ sơ (GĐ 7.6, `backend-api.md` mục 6.6) | Cùng giao dịch xóa báo cáo |
| `companies` không còn báo cáo | Chưa xác minh email, không có dữ liệu chăm sóc và `updated_at` cũ hơn 7 ngày → xóa hồ sơ, logo đánh dấu xóa | Hằng giờ (đã làm GĐ 7.5, trong `cleanup-unattached-exports`) |
| `report_exports` chưa gắn email | Báo cáo chưa có chủ, bản xuất quá 7 ngày thì xóa dòng và đánh dấu xóa tệp PDF/Word (QĐ-02, sửa ở GĐ 7.3); báo cáo ẩn danh không có bản xuất quá 7 ngày | Hằng giờ (đã làm GĐ 4, `cleanup-unattached-exports`) |
| `files` ảnh bài viết | Gỡ ảnh khỏi bài hoặc xóa bài: đánh dấu xóa ngay trong cùng giao dịch nếu không bài nào khác dùng (khôi phục được nếu gắn lại trong 6 ngày). Việc `cleanup-post-images` quét sót: ảnh từng được dùng, không còn trong `post_files` (thay `trashUnusedImages_`). Ảnh tải lên mà chưa bài nào dùng thuộc dòng `files` chưa tham chiếu. Logo chuẩn tham chiếu (`reference_standards.logo_file_id`) và logo khách hàng, đối tác (`featured_client_logos.file_id`) là khóa ngoại tới `files`, không nằm trong `post_files` nên việc này bỏ qua mọi tệp còn được hai bảng đó trỏ tới (kiểm tra bằng khóa ngoại, không còn quét chuỗi trong JSON), và khôi phục (`deleted_at = null`) tệp bị đánh dấu xóa nhầm mà còn được trỏ tới nếu chưa bị xóa khỏi đĩa | Ngay khi sửa/xóa bài và hằng ngày (đã làm GĐ 6) |
| `post_likes` | Bài bị xóa → xóa theo | Cascade (đã làm GĐ 6) |
| `translations` | Không có `manual_text`, câu nguồn không còn trong bộ câu hỏi đang xuất bản, bài viết (kể cả nháp) hay số liệu. Việc nền chỉ xóa dòng không đổi trong 24 giờ, nút dọn trong quản trị xóa ngay. Chưa có bộ câu hỏi xuất bản thì không xóa gì. Bản chỉnh tay luôn được giữ | Hằng ngày, hoặc bấm dọn trong quản trị (đã làm GĐ 6, `prune-translations`) |
| `evidence_files` | Báo cáo bị xóa → xóa theo, `files` tương ứng thành mồ côi | Cascade, rồi job tệp |
| `evidence_reviews` | Tệp minh chứng bị gỡ hoặc báo cáo bị xóa → xóa theo. Dòng `pending` quá 5 phút chuyển thành `unchecked/ai_error` khi liệt kê | Cascade (GĐ 11); `GET /evidence` |
| `learning_releases` bản nháp | Nhập file mới thay bản nháp cũ; xóa bản nháp xóa luôn câu hỏi, học liệu (cascade) và đánh dấu xóa tệp không còn bản nào dùng | Ngay khi thao tác (GĐ A) |
| `learning_attempts` | Lượt đang làm quá hạn: việc nền `submit-expired-attempts` tự nộp (2 phút/lần); lượt chưa trả lời câu nào quá 30 ngày xóa (`cleanup-empty-attempts`). Kết quả đã chấm và chứng nhận không tự xóa | 2 phút / hằng ngày (GĐ B) |
| `learning_asset_files` của release lưu trữ | Xóa cùng lúc với liên kết tệp chung khi release bị gỡ khỏi 2 bản lưu trữ gần nhất; tệp không còn dùng bị đánh dấu xóa | Khi xuất bản |
| `learning_assets.file_id` của release lưu trữ | Chỉ giữ 2 bản lưu trữ gần nhất; các bản cũ hơn bỏ liên kết tệp và đánh dấu xóa tệp không còn dùng | Khi xuất bản (GĐ A) |
| `files` kind `practice_file` | Tệp tải lên nhưng không gắn vào lượt nộp nào: đánh dấu xóa | Hằng ngày (`cleanup-empty-attempts`) |
| `email_outbox` | `sent` quá 30 ngày (thư `failed` được giữ để quản trị xem) | Hằng tuần (đã làm GĐ 2) |
| Bản nháp | Người dùng xóa báo cáo → xóa nháp; nháp quá 12 tháng không cập nhật (QĐ-13) | Hằng ngày (đã làm GĐ 4, `cleanup-stale-drafts`) |

Mọi thời hạn ở bảng trên lấy từ `RETENTION` trong `packages/shared/src/retention.ts` (GĐ 7.4); hằng số trong `apps/api` và chữ trên trang quản trị cùng đọc từ đó. Đổi một thời hạn chỉ sửa ở file này, rồi rà lại `huong-dan-trang-quan-tri.md`, mục 7. Giải thích cho người quản trị ở mục đó và trang **Dữ liệu tự xóa**.

### 8.1 Cơ chế việc nền (đã làm ở GĐ 2)

- `JobScheduler` chạy trong tiến trình `api` (tắt bằng `JOBS_ENABLED=false`). Mỗi lần chạy một việc, `api` giữ khóa advisory `job:<tên>` nên chạy nhiều bản `api` cũng không chạy trùng; việc có `track` ghi `job_runs` (running, succeeded, failed, kèm `detail`).
- Các việc: `deliver-outbox` (30 giây, không ghi `job_runs`), `cleanup-otp-challenges` và `cleanup-sessions` (1 giờ), `cleanup-rate-limits` và `cleanup-guests` (1 ngày; xóa tài khoản khách quá 45 ngày, từ 19/12/2026), `cleanup-sent-emails` (7 ngày); từ GĐ 4 thêm các việc dọn dẹp tệp, bản xuất và nháp, từ GĐ 5 thêm `send-feedback-invites` (1 giờ), từ GĐ 6 thêm `cleanup-post-images` (1 ngày), `translate-content` (15 phút, mỗi lượt tối đa khoảng 60 giây) và `prune-translations` (1 ngày). Tổng cộng 12 việc, mỗi việc chạy lần đầu sau 10 giây tới 9 phút kể từ lúc khởi động.
- `translate-content` và dọn bản dịch dùng chung khóa advisory `translation:run`, nên việc nền và nút bấm trong quản trị không chạy chồng nhau.
- Hộp thư đi: thư được ghi vào `email_outbox` rồi gửi ngay; việc `deliver-outbox` gửi lại thư còn `pending` đến hạn. Mỗi lần lấy thư, `attempts` tăng và `next_attempt_at` lùi 120 giây (thuê tạm) để hai tiến trình không gửi trùng. Thử lại sau 30 giây, 2 phút, 10 phút, 1 giờ; quá số lần của mẫu thư hoặc gặp lỗi không thử lại được (ví dụ sai khóa API) thì `failed`. Mẫu `otp` chỉ thử một lần (mã quá hạn nhanh) và xóa mã khỏi `payload` sau khi gửi xong hoặc thất bại.
- Hạn mức thư: đếm thư `sent` trong 24 giờ gần nhất so với `MAIL_DAILY_LIMIT`. Hết hạn mức thì không tạo thêm OTP (`503 mail_daily_limit`); thư không phải OTP chỉ được gửi khi còn lại nhiều hơn 20% hạn mức dành cho OTP.

Kiểm tra hai chiều chạy khi quản trị viên mở mục **Trạng thái và cài đặt** (đã làm GĐ 7, không phải việc nền): dòng `files` mà tệp đã mất được liệt kê; tệp trên đĩa không có dòng trong `files` không tự xóa, quản trị viên bấm xóa các tệp cũ hơn 24 giờ. Chỉ xét tên tệp đúng dạng `năm/tháng/uuid` trong `STORAGE_DIR`.

Bản ngân hàng câu hỏi nháp xóa được từ trang quản trị (nhóm, câu, bản dịch riêng xóa theo); bản đã xuất bản hoặc lưu trữ được giữ.

## 9. Quy tắc xóa khóa ngoại (đã cài ở Giai đoạn 1)

| Quan hệ | Khi xóa bản ghi cha |
| --- | --- |
| `user_sessions`, `report_drafts` → `users` | Xóa theo (cascade) |
| `admin_sessions` → `admin_users` | Xóa theo |
| `companies.user_id`, `reports.owner_user_id`, `files.owner_user_id`, `evidence_files.uploaded_by_user_id` → `users` | Đặt null; dữ liệu doanh nghiệp, báo cáo, tệp vẫn còn |
| `inquiries.assigned_admin_id`, `inquiry_notes.admin_id`, `posts.author_admin_id` → `admin_users` | Đặt null |
| `reports.company_id` → `companies` | Chặn xóa hồ sơ khi còn báo cáo; xóa báo cáo cuối cùng thì ứng dụng xóa luôn hồ sơ, trừ hồ sơ đã xác minh email hoặc có dữ liệu chăm sóc (mục 8) |
| `report_exports`, `evidence_files`, `report_drafts` → `reports` | Xóa theo; tệp trong `files` thành mồ côi và do job dọn |
| `reports.bank_version_id`, `report_exports.bank_version_id` → `question_banks` | Chặn xóa: không xóa được bản ngân hàng câu hỏi đã có báo cáo dùng |
| `consents` → `companies` | Xóa theo |
| `inquiries.company_id`, `feedbacks.report_id`, `feedbacks.export_id` → bảng cha | Đặt null; giữ yêu cầu tư vấn và đánh giá |
| `companies.logo_file_id`, `posts.cover_file_id`, `report_exports.pdf_file_id`, `report_exports.docx_file_id` → `files` | Đặt null |
| `evidence_files.file_id`, `post_files.file_id` → `files` | Xóa theo |
| `question_groups`, `questions`, `question_texts` → ngân hàng câu hỏi/nhóm/câu | Xóa theo |
