# ESGstudio v2: Lộ trình, kiểm thử và tính năng làm sau

Làm theo từng giai đoạn. **Trước khi bạn ra lệnh "làm giai đoạn tiếp theo", tôi sẽ nói rõ giai đoạn đó sẽ làm gì, đầu ra là gì.** Mỗi giai đoạn kết thúc bằng: danh sách file thay đổi, cách kiểm thử, và commit message.

## 1. Các giai đoạn

| GĐ | Tên | Nội dung | Đầu ra | Kiểm thử |
| --- | --- | --- | --- | --- |
| 0 | Tài liệu (xong 23/11/2026) | Viết bộ tài liệu backend v2, danh sách quyết định, xóa tài liệu lỗi thời | `docs/backend-*.md`, README, bối cảnh dự án cập nhật | Rà liên kết, tên bảng/endpoint nhất quán |
| 1 | Khung dự án và database (xong 23/11/2026) | Dựng `apps/api` (NestJS 12), cấu hình/validate biến môi trường, Drizzle + migration cho toàn bộ bảng, Docker Compose cho dev, `/health`, CI cơ bản | `apps/api`, schema, migration đầu tiên | Migration chạy sạch từ database rỗng; kiểm thử khởi động |
| 2 | Xác thực người dùng, email, giới hạn tần suất (xong 24/11/2026) | OTP, phiên, `MailService` + `email_outbox`, `rate-limit` trong PostgreSQL, job dọn OTP/phiên | `/auth/*` | Kiểm thử quy tắc OTP (hạn, 5 lần thử, 60 giây, 3/giờ), giới hạn theo IP |
| 3 | Ngân hàng câu hỏi (xong 24/11/2026) | Bảng có phiên bản, công cụ nhập xlsx v0.1, API đọc, kiểm tra hợp lệ | `/survey-bank`, công cụ nhập | Nhập đủ 175 câu, `selectSurvey` cho kết quả khớp bản demo |
| 4 | Hồ sơ, báo cáo, tệp, nháp, minh chứng (xong 25/11/2026) | `companies`, `reports`, `report_exports`, `StorageService`, `files`, gắn chủ, nháp, minh chứng, job dọn mồ côi | `/companies`, `/reports/*`, `/my-reports/*`, `/drafts/*`, `/evidence/*` | Giữ 5 bản xuất, xung đột chủ 409, tải tệp đúng chủ, dọn mồ côi |
| 5 | Quản trị: tài khoản, CRM, phản hồi (xong 26/11/2026) | `admin-auth` có vai trò, `inquiries`, ghi chú, xuất file, `feedback` + job mời 5 ngày, `audit_logs` | `/admin/*` (CRM), `/inquiries`, `/feedback/*` | Phân quyền theo vai trò, xuất file đúng nội dung, ghi nhật ký |
| 6 | Nội dung (xong 26/11/2026) | `posts`, ảnh, `post_likes`, `achievement_stats` (trước 23/12/2026 là `site_stats`), `translation` (Gemini) | `/posts`, `/stats`, `/translations`, `/admin/*` (nội dung) | Chống trùng lượt thích, ưu tiên bản dịch chỉnh tay, dọn ảnh |
| 7 | Giao diện trang quản trị (xong 28/11/2026) | Làm lại giao diện admin: câu hỏi, CRM, bài viết, bản dịch, tài khoản, trạng thái hệ thống; API quản trị bộ câu hỏi, cài đặt và hệ thống | `apps/web` (admin), `/admin/*` (câu hỏi, hệ thống) | Kiểm thử luồng chính theo vai trò |
| 7.1 | Bộ câu hỏi dễ dùng hơn (xong 28/11/2026) | File Excel mẫu tiếng Việt, nhập hai định dạng, ẩn phần kỹ thuật khỏi người quản trị | `apps/api`, `apps/web` (admin) | Tải mẫu, sửa, nhập lại; dữ liệu ẩn không mất |
| 7.2 | Tải báo cáo ở trang quản trị (xong 29/11/2026) | Quản trị viên và vận hành tải PDF, Word của từng lần xuất; nâng Next.js; chú thích màu cột Excel | `apps/api`, `apps/web` (admin) | Tải đúng tệp theo vai trò, ghi nhật ký |
| 7.3 | Đổi quy tắc lưu bản xuất (xong 29/11/2026) | Giữ mọi lần xuất; bản chưa gắn email giữ 7 ngày thay vì 24 giờ | `apps/api`, `packages/shared`, `apps/web` (admin) | Không xóa bản cũ; xóa đúng bản chưa gắn email quá 7 ngày |
| 7.4 | Hiển thị dữ liệu tự xóa (xong 30/11/2026) | Trang **Dữ liệu tự xóa**, nhãn và cảnh báo hồ sơ sắp bị dọn, chú thích việc nền, một nguồn thời hạn dùng chung | `apps/api`, `packages/shared`, `apps/web` (admin) | Ngày báo trước khớp việc dọn; đúng theo vai trò |
| 7.5 | Giữ hồ sơ đang chăm sóc (xong 01/12/2026) | Việc dọn giữ hồ sơ có dữ liệu chăm sóc; xác minh email trong 7 ngày; tìm doanh nghiệp theo điện thoại | `apps/api`, `packages/shared`, `apps/web` (admin) | Giữ đúng hồ sơ, xóa đúng báo cáo; hết hạn đúng 7 ngày |
| 7.6 | Giữ hồ sơ đã xác minh và xóa hồ sơ (xong 01/12/2026) | Không tự xóa hồ sơ đã xác minh email; nút **Xóa hồ sơ**; sửa hai lỗi quyền với báo cáo chưa xác minh; `claimToken` 7 ngày; tìm yêu cầu tư vấn theo điện thoại | `apps/api`, `packages/shared`, `apps/web` (admin) | Tái hiện hai lỗi rồi sửa; xóa đúng dữ liệu theo vai trò |
| 8 | Chuyển frontend sang API v2 (xong 03/12/2026) | Thay route handler gọi Apps Script bằng gọi `/api/v1`; thêm dialog nhắc xác thực email; câu hỏi thêm theo lĩnh vực phụ và hoạt động đặc thù (QĐ-04); giữ nguyên trải nghiệm điền/xuất | `apps/web`, `apps/api` | Kiểm thử đầu-cuối: điền → xuất → xác thực → xem lại → xóa; ca định tuyến QA02–QA04 |
| 9 | Chuyển dữ liệu (xong 04/12/2026) | Công cụ `pnpm --filter api migrate:sheet` (đặt trong `apps/api/src/sheet-migration`), chạy khô và chạy thật, báo cáo đối chiếu | Công cụ nhập, báo cáo đối chiếu | Số dòng/tệp/dung lượng khớp, mẫu sha256 |
| 10 | Hạ tầng và cutover (cấu hình xong 05/12/2026, đã triển khai và chuyển tên miền 09/12/2026) | Docker Compose, Caddy, sao lưu lên R2 và diễn tập khôi phục, CI/CD, hướng dẫn DNS và email Brevo, chuyển | `deploy/`, `.github/workflows/deploy.yml`, `docs/huong-dan-trien-khai.md` | Danh sách ở `backend-deployment.md`, mục 6 |

Thứ tự 2-6 có thể đổi nếu bạn muốn ưu tiên khác. **GĐ 8 đã xong (xem mục 1.15), GĐ 9 đã xong (xem mục 1.16), GĐ 10 đã xong cấu hình và đã triển khai thật (xem mục 1.17).**

### 1.1 Kết quả giai đoạn 1 (23/11/2026)

- `apps/api`: NestJS 12.6.0 (ESM), TypeScript 6.0.3, Vitest, ESLint; biến môi trường kiểm tra bằng zod lúc khởi động; `GET /api/v1/health`.
- Database: schema Drizzle cho 29 bảng, migration `apps/api/drizzle/0000_init.sql`, chạy qua `pnpm db:migrate` (khóa advisory) hoặc `RUN_MIGRATIONS_ON_START=true`. Không tạo `evidence_reviews` (dự trữ) và `upload_sessions` (QĐ-12).
- Hạ tầng dev: `compose.dev.yaml` (PostgreSQL 18), CI `.github/workflows/ci.yml` (typecheck, lint, test, kiểm thử tích hợp trên PG 18, build và smoke test `/health`).
- Node 24 ở `package.json` gốc (`engines`, `packageManager`) và README.
- Phát hiện cần xử lý ở GĐ 3: bộ câu hỏi v0.1 có `input_type` `CONSENT`, `PERIOD`, `SECTOR`, `SECTORS` ngoài 8 kiểu của `@esg/shared`; `@esg/shared` hiện export thẳng file `.ts` nên `apps/api` chỉ dùng được sau khi cho nó build ra JS hoặc bundle.
- Điểm Sheet chưa có chỗ trong schema (chờ bạn quyết định, xem phần hỏi cuối GĐ 1): trạng thái chăm sóc/ngày liên hệ tiếp/ghi chú/người phụ trách của Sheet "Data khách hàng", trạng thái hồ sơ 4 mức, và các cột bài viết như mã bài, mục, chuyên mục, tên tác giả, phút đọc, cờ nổi bật.

### 1.2 Kết quả giai đoạn 2 (24/11/2026)

- `/api/v1/auth/*`: `email/request`, `email/verify`, `me`, `logout` (cookie `esg-user`, HttpOnly, SameSite=Lax, 30 ngày; token ngẫu nhiên, chỉ lưu SHA-256 trong `user_sessions`). Mã OTP lưu HMAC-SHA256 với `SESSION_SECRET`. Luật OTP: 6 số, hạn 600 giây, tối đa 5 lần thử, cách nhau 60 giây, 3 lần/giờ/email, giới hạn IP và toàn hệ thống như demo; khóa advisory theo email chống chạy đua.
- `MailService` + `email_outbox` + `MailProvider`: adapter Brevo (API HTTP, không thêm thư viện) và `console` (dev). Mẫu thư OTP 4 ngôn ngữ giữ nguyên nội dung demo. Production bắt buộc `brevo`.
- `RateLimitService` trong PostgreSQL (cửa sổ cố định, đếm nguyên tử bằng upsert), `AllExceptionsFilter` (định dạng lỗi `{ error: { code, message, ... } }`, `Retry-After`), `UserSessionGuard` + `@CurrentUser()` cho các endpoint cần đăng nhập sau này, `JobScheduler` (khóa advisory, `job_runs`) và 5 việc nền.
- Biến mới: `SESSION_SECRET`, `MAIL_PROVIDER`, `MAIL_API_KEY`, `MAIL_FROM`, `MAIL_FROM_NAME`, `MAIL_DAILY_LIMIT`, `TRUSTED_PROXY`, `JOBS_ENABLED`.
- Chưa làm (để giai đoạn hạ tầng): xác thực tên miền gửi thư (SPF/DKIM/DMARC), adapter Resend dự phòng, `ADMIN_NOTIFY_EMAIL`.
- Kiểm thử: 53 đơn vị, 65 tích hợp trong `apps/api`.

### 1.3 Kết quả giai đoạn 3 (24/11/2026)

- Công cụ nhập: `pnpm --filter api question-bank:import -- --file data/question-bank-v0.1.xlsx [--version 0.1] [--publish] [--dry-run]`. Đọc các tab 01–10 (nội dung), 12 (logic), 18 (quy tắc minh chứng), 19 (ca kiểm thử AI); kiểm tra hợp lệ trước khi ghi (mã câu, tiền tố theo tab, kiểu nhập, route, mức khai báo, trạng thái duyệt, `order`, nhóm lưu tối đa 5 câu, nhất quán giữa tab nội dung và tab Logic); có lỗi thì không ghi gì. Bản nháp nhập lại cùng số phiên bản thì được thay thế; bản đã xuất bản hoặc lưu trữ thì không bao giờ bị ghi đè; `--publish` chuyển bản đang xuất bản trước đó sang lưu trữ.
- Migration `0001`: thêm vào `questions` các cột `source`, `pillar`, `unit`, `required`, `improvement_hint`, `report_section` (kèm ràng buộc `source`, `pillar`).
- `GET /api/v1/survey-bank?locale=vi|en|fr|zh`: trả `{ version, locale, publishedAt, survey, profile }`; `survey` đúng kiểu `Survey` của `@esg/shared` (chỉ câu đã duyệt, dựng giống bản demo, đã so khớp từng điểm với `buildSurveyBank` trên file thật); `profile` là 25 câu hồ sơ với các kiểu nhập mở rộng. ETag yếu theo nội dung, `If-None-Match` trả 304, `Cache-Control: public, max-age=60, must-revalidate`, giới hạn 120 lượt/phút/IP. Chưa có bản xuất bản thì 404 `survey_bank_unavailable`. Bản dịch lấy từ `question_texts`, thiếu thì dùng tiếng Việt.
- `@esg/shared` build ra JS bằng `tsup` (`dist/`), `apps/api` dùng qua đường dẫn con `@esg/shared/node`; đường dẫn gốc vẫn trỏ vào mã nguồn nên `apps/web` không đổi. Các script `build`, `start`, `start:dev`, `typecheck`, `test` của `apps/api` tự build `@esg/shared` trước.
- Số liệu v0.1: 175 câu, 40 nhóm lưu (25 hồ sơ, 60 chung, 90 ngành), 173 đã duyệt, 2 chờ duyệt (`C-045`, `ICT-002`, không hiển thị); khảo sát có 148 câu.
- Quyết định: không mở rộng `INPUT_TYPES` của `@esg/shared` (tránh ảnh hưởng frontend); các kiểu `CONSENT`, `PERIOD`, `SECTOR`, `SECTORS`, `SIZE`, `LEVEL`, `CAPABILITIES`, `REVENUE` chỉ được dùng ở nhóm hồ sơ và được kiểm tra riêng. `route` (kể cả `capability_any`) đã lưu nhưng chưa dùng để lọc; lọc theo ngành và quy mô vẫn do `selectSurvey` như demo, chuyển lên máy chủ ở GĐ 5.
- Kiểm thử: 74 đơn vị, 80 tích hợp trong `apps/api` (nhập đủ 175 câu; `selectSurvey` đúng tập câu cho cả 8 ngành × 5 quy mô).

### 1.4 Kết quả giai đoạn 4 (25/11/2026)

- Tệp: `StorageService` ghi tệp lên đĩa dưới `STORAGE_DIR` (mặc định `./storage`) theo khóa `năm/tháng/uuid`, chặn khóa thoát khỏi thư mục; `FilesService` kiểm tra loại bằng chữ ký đầu tệp (PNG, JPEG, WEBP, PDF, DOCX) và dung lượng theo từng loại (logo 2 MB, minh chứng 10 MB, PDF/Word 25 MB), tính SHA-256, ghi dòng `files` (chưa tham chiếu), tải về dạng luồng. Tệp bị bỏ đi chỉ đánh dấu `deleted_at`; việc xóa trên đĩa do job làm.
- `POST /api/v1/companies` (multipart: các trường của `companyProfileSchema`, `reportCode` tùy chọn, `logo` tùy chọn): upsert theo mã báo cáo, tạo `companies` + `reports` gắn bản bộ câu hỏi đang xuất bản (không có thì 503 `survey_bank_unavailable`); trả `{ reportCode, claimToken }`. Ngành ánh xạ sang mã nguồn câu hỏi (`manufacturing` → `MAN`...), quy mô giữ nguyên, các trường còn lại vào `companies.profile`. Đồng ý B2B ghi `consents.kind = matching`, đồng ý tổng hợp dữ liệu ghi `research`; chỉ ghi dòng mới khi đổi ý hoặc khi đồng ý lần đầu (không ghi dòng "chưa đồng ý" ban đầu). Báo cáo đã có chủ thì chỉ chủ mới cập nhật được (403).
- `POST /api/v1/reports/exports` (multipart: `reportCode`, `locale`, `status` = `draft|complete`, `theme`, `snapshot` là JSON, tệp `pdf` và/hoặc `docx`): kiểm tra snapshot bằng `reportSnapshotSchema`, kiểm tra chữ ký tệp, tạo bản xuất `RX-YYYYMMDD-XXXXXX`, giữ 5 bản mới nhất mỗi báo cáo (bản thừa bị xóa dòng và đánh dấu xóa tệp, trong cùng giao dịch). Người đã đăng nhập thì trở thành chủ ngay; người chưa đăng nhập nhận `attachToken` (HMAC, 6 giờ). Một thay đổi so với bản demo: bỏ cơ chế tải theo đoạn (QĐ-12), một yêu cầu duy nhất mang cả hai tệp.
- Gắn chủ: `POST /reports/exports/:exportId/attach` (cần đăng nhập, body `{ attachToken }`) trả `attached` hoặc `already`; chủ khác thì 409 `owner_conflict`; token sai hoặc hết hạn thì 403. Thêm `POST /reports/claim` (`{ reportCode, claimToken }`, token HMAC 24 giờ) để người đã xác thực email nhận báo cáo chưa có bản xuất, vì mã báo cáo (khoảng 1 triệu khả năng mỗi ngày) không đủ bí mật để làm chứng quyền sở hữu; cần cho nháp và minh chứng trước khi xuất.
- `/my-reports` (cần đăng nhập, người không phải chủ luôn nhận 404 `report_not_found` để không lộ sự tồn tại): `GET /` đúng `myReportListSchema` của `@esg/shared`, `GET /:exportId/snapshot`, `GET /:exportId/files/pdf|docx` (luồng, `Cache-Control: private, no-store`, `nosniff`), `DELETE /:exportId`. Xóa bản xuất cuối cùng thì xóa luôn báo cáo, minh chứng, nháp và hồ sơ doanh nghiệp (nếu không còn báo cáo nào dùng) kèm đánh dấu xóa mọi tệp liên quan.
- `/drafts` (cần đăng nhập, QĐ-03): `GET ?reportCode=`, `PUT` (`{ reportCode|null, schemaVersion: 2, data, baseUpdatedAt?, overwrite? }`), `DELETE ?reportCode=`. `data` kiểm tra bằng `draftSnapshotSchema`. Đã có nháp trên máy chủ mà `baseUpdatedAt` không khớp thì 409 `draft_conflict` kèm `updatedAt`, để giao diện hỏi người dùng rồi gửi lại với `overwrite: true`. Nháp có `reportCode` chỉ dùng được với báo cáo của chính mình; một nháp chung (`reportCode: null`) mỗi người.
- `/evidence` (cần đăng nhập và là chủ báo cáo, QĐ-01 và QĐ-02): `POST` (multipart `reportCode`, `questionCode`, `file`), `GET ?reportCode=`, `GET /:id/file`, `DELETE /:id`. Tối đa 10 tệp mỗi câu hỏi mỗi báo cáo (409 `evidence_limit`), PDF/PNG/JPEG/WEBP tối đa 10 MB, mã câu phải có trong bộ câu hỏi của báo cáo.
- Migration `0002`: thêm `report_exports.status` (`draft` hoặc `complete`, mặc định `draft`) cho trạng thái từng bản xuất như demo; `reports.status` giữ 2 mức `draft`/`exported`. Cột chăm sóc khách hàng (trạng thái, ngày liên hệ tiếp, ghi chú, người phụ trách) làm ở GĐ 5.
- Việc nền mới (tổng cộng 8 việc có theo dõi hoặc không): `cleanup-unattached-exports` (hằng giờ: bản xuất chưa có chủ quá 24 giờ bị xóa, QĐ-02; báo cáo ẩn danh không có bản xuất quá 7 ngày bị xóa), `cleanup-orphan-files` (hằng giờ: tệp chưa tham chiếu quá 24 giờ bị đánh dấu xóa; tệp đã đánh dấu quá 7 ngày bị xóa khỏi đĩa rồi xóa dòng), `cleanup-stale-drafts` (hằng ngày: nháp quá 12 tháng, QĐ-13).
- Thay đổi chung: thân JSON tối đa 1 MB; `AppError` cho phép phần phụ là chuỗi; `AuthService.userFromRequest` đọc phiên tùy chọn cho các endpoint công khai.
- Cần làm ở GĐ 8 phía frontend: gọi một endpoint multipart thay vì tải theo đoạn, đường dẫn gắn chủ mới (`/reports/exports/:id/attach`), lưu `claimToken` cùng mã báo cáo.
- Kiểm thử: 88 đơn vị, 109 tích hợp trong `apps/api` (giữ 5 bản xuất, 409 chủ, tải đúng chủ, dọn mồ côi, nháp và minh chứng).

### 1.5 Kết quả giai đoạn 5 (26/11/2026)

- Tài khoản quản trị: `POST /admin/login` (email + mật khẩu, băm scrypt N=16384 r=8 p=1 chuẩn hóa NFKC, tối thiểu 12 ký tự), `POST /admin/logout`, `GET /admin/me`. Phiên 7 ngày, lưu `admin_sessions` (băm SHA-256 của token), cookie `esg-admin` (httpOnly, sameSite lax, secure ở production), tách hẳn khỏi phiên người dùng. Sai 5 lần thì khóa 15 phút (429 `admin_locked`, ghi `admin.locked`); email lạ và sai mật khẩu trả cùng lỗi 401 `invalid_credentials` và cùng thời gian xử lý; giới hạn 20 lần đăng nhập mỗi 15 phút mỗi IP.
- Phân quyền: `AdminSessionGuard` + `@Roles(...)`; `admin` được vào mọi nơi, `ops` vào CRM (yêu cầu, khách hàng, phản hồi, xuất file), `content` chưa có endpoint riêng (bài viết, thống kê, dịch ở GĐ 6). Chưa đăng nhập 401 `unauthorized`, sai vai trò 403 `forbidden`.
- `GET/POST/PATCH /admin/users` (chỉ `admin`): tạo tài khoản, đổi tên, vai trò, mật khẩu, bật/tắt. Đổi vai trò, đổi mật khẩu hoặc vô hiệu hóa thì đóng mọi phiên của người đó; không được tự hạ quyền mình và luôn còn ít nhất một quản trị viên hoạt động (409 `last_admin`). Tài khoản đầu tiên tạo từ `ADMIN_BOOTSTRAP_EMAIL`/`ADMIN_BOOTSTRAP_PASSWORD` khi khởi động, chỉ khi bảng `admin_users` còn trống.
- `audit_logs`: `AuditService.record` ghi đăng nhập, đăng xuất, khóa, tạo/sửa tài khoản, tạo yêu cầu, cập nhật yêu cầu, ghi chú, cập nhật khách hàng, mọi lần xuất file; IP chỉ lưu dạng HMAC, không ghi mật khẩu.
- `POST /inquiries` (công khai, 10 yêu cầu/giờ/IP): `kind` consulting|verification, `companyName`, ít nhất `contactEmail` hoặc `contactPhone`, `message`, `headcountTier`, `sector`, `contactConsent`, `reportCode` tùy chọn (để gắn hồ sơ); trả `{ code }` dạng `TV-YYYYMMDD-XXXXX` hoặc `KD-...`; có `ADMIN_NOTIFY_EMAIL` thì xếp thư `inquiry_notice` vào hộp thư đi cùng giao dịch. Quản trị: `GET /admin/inquiries` (lọc `status`, `kind`, `assignedAdminId`, `q`; phân trang `limit`/`offset`), `GET/PATCH /admin/inquiries/:id` (trạng thái, ưu tiên, người phụ trách, hẹn gọi lại, kết quả; lần đầu rời `new` thì ghi `first_contacted_at`), `POST /admin/inquiries/:id/notes`, `GET /admin/inquiries/export`.
- CRM: `GET /admin/customers` (lọc `careStatus`, `assignedAdminId`, `q`), `GET/PATCH /admin/customers/:id` (cột chăm sóc `care_status`, `next_contact_at`, `first_contacted_at`, `care_note`, `assigned_admin_id` của `companies`), kèm số báo cáo, đồng ý tư vấn gần nhất, lịch sử đồng ý và danh sách báo cáo; `GET /admin/customers/export`.
- Xuất file: `?format=csv|xlsx` (mặc định csv), tối đa 10.000 dòng, theo đúng bộ lọc đang chọn; CSV có BOM để Excel đọc tiếng Việt, ô bắt đầu bằng `= + - @` được thêm dấu `'` chống chèn công thức; `Cache-Control: private, no-store`.
- Phản hồi: `POST /feedback` (trực tiếp, điểm 1-5, nhận xét và email tùy chọn, 10 lượt/giờ/IP), `GET /feedback/invite/:token` và `POST /feedback/invite/:token` (liên kết mời, dùng đúng một lần: lần hai 409 `feedback_used`, token lạ hoặc sai định dạng 404), `GET /admin/feedback` (kèm số đã trả lời và điểm trung bình), `GET /admin/feedback/export`. Cập nhật token là một câu lệnh `UPDATE ... WHERE submitted_at IS NULL`, nên hai lượt gửi đồng thời chỉ một lượt thành công. Đường dẫn là `/feedback/invite/:token` thay cho `/feedback/:token` ở bản thiết kế đầu để không đụng `POST /feedback`.
- Việc nền mới `send-feedback-invites` (hằng giờ): báo cáo đã xuất từ 5 đến 30 ngày trước, có chủ sở hữu có email, chưa có thư mời thì tạo dòng `feedbacks` (kind `invite`) và xếp thư `feedback_invite` theo ngôn ngữ bản xuất gần nhất; chỉ mời một lần cho mỗi báo cáo (chỉ mục duy nhất từng phần `feedbacks_invite_report_key`). Mốc 30 ngày để lần triển khai đầu không gửi hàng loạt cho báo cáo cũ. Thư `feedback_invite` xóa payload sau khi gửi vì chứa liên kết dùng một lần.
- Migration `0003`: thêm cột chăm sóc vào `companies`; thêm `code`, `kind`, `email`, `source` vào `feedbacks` (kèm ràng buộc, chỉ mục).
- Biến môi trường mới: `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD` (đặt cùng nhau), `ADMIN_NOTIFY_EMAIL`, `PUBLIC_BASE_URL` (mặc định `http://localhost:3000`, dùng dựng liên kết trong thư).
- Chưa làm ở giai đoạn này: trang quản trị trên frontend, `GET /admin/jobs|outbox|files/health`, `GET/PATCH /admin/settings`, đổi mật khẩu tự phục vụ (đều đã làm ở GĐ 7) và đặt lại mật khẩu khi quên.
- Kiểm thử: 102 đơn vị, 143 tích hợp trong `apps/api` (phân quyền theo vai trò, khóa sau 5 lần sai, xuất CSV/XLSX đúng nội dung, nhật ký, liên kết phản hồi một lần, mời đúng một lần).

### 1.6 Kết quả giai đoạn 6 (26/11/2026)

- Bài viết: `GET /posts`, `GET /posts/:section/:slug`, quản trị `/admin/posts` và `/admin/upload` cho vai trò `content` và `admin`, kiểm tra bằng `postInputSchema` của `@esg/shared`, ghi `audit_logs`. Slug duy nhất theo mục; `publishedAt` giữ dạng `YYYY-MM-DD` theo giờ Việt Nam. Thân JSON của riêng endpoint bài viết tối đa 2 MB, nơi khác vẫn 1 MB.
- Ảnh: `files` loại `post_image` (PNG/JPEG/WEBP ≤ 3 MB), phục vụ công khai ở `GET /files/:id`. `post_files` ghi ảnh đang dùng; gỡ ảnh hoặc xóa bài thì đánh dấu xóa ảnh không còn bài nào dùng, gắn lại trong 6 ngày thì khôi phục. `@esg/shared` chấp nhận đường dẫn ảnh `/api/v1/files/<uuid>` ngoài địa chỉ `https` (file mới `post-image.ts`); `apps/web` không đổi.
- Lượt thích: mỗi cookie `esg-viewer` một lần cho mỗi bài, bỏ thích được, chỉ lưu HMAC của mã cookie, giới hạn theo IP (QĐ-06). Số lượt thích cũ giữ ở `posts.like_base`.
- Số liệu: `GET /stats`, `GET/PUT /admin/stats`.
- Dịch (`translation`): Gemini `generateContent` với đầu ra JSON theo schema (`generationConfig.responseFormat`), mặc định `gemini-3.5-flash-lite`. Giữ nguyên khóa băm của bản demo; ưu tiên chỉnh tay > thuật ngữ cố định > máy dịch > tiếng Việt. Gom câu từ bộ câu hỏi đang xuất bản (cả câu hồ sơ), bài đã đăng và số liệu; chia lô tối đa 40 câu hoặc khoảng 6.000 ký tự; bản trả về bị loại nếu rỗng, sai biến `{...}`, mất từ phải giữ nguyên hoặc dài bất thường, rồi thử lại có giãn cách. Có giới hạn số lượt gọi mỗi ngày. Request công khai chỉ đọc bản đã có, không chờ Gemini.
- `/survey-bank` với `en`/`fr`/`zh` nay lấy bản dịch từ `translations` khi `question_texts` chưa có.
- Bảng thuật ngữ chép sang `apps/api/data/glossary.json`. Bản ở `apps/web/src/i18n/glossary.json` vẫn dùng cho chữ giao diện; GĐ 8 cần quyết định còn giữ một hay hai bản, trong lúc đó sửa thì sửa cả hai.
- Việc nền mới: `cleanup-post-images`, `translate-content`, `prune-translations` (tổng cộng 12).
- Migration `0004`: thêm cột bài viết và `translations.failed_attempts`, `retry_after`; đổi chỉ mục duy nhất của `posts` thành `(locale, section, slug)`.
- Biến mới (đều tùy chọn): `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_API_BASE_URL`, `TRANSLATION_DAILY_LIMIT`.
- Chưa làm ở giai đoạn này: giao diện quản trị và API quản trị ngân hàng câu hỏi (`/admin/question-banks...`), cả hai đã làm ở GĐ 7; chưa thử gọi Gemini thật trong kiểm thử tự động (dùng bộ dịch giả).
- Cần làm ở GĐ 8 phía frontend: đường dẫn đọc bài `/posts/:section/:slug`, thích/bỏ thích bằng `POST`/`DELETE /posts/:id/like`, ảnh tải qua `/admin/upload` với trường `image`.
- Kiểm thử: 121 đơn vị, 172 tích hợp trong `apps/api`; 81 kiểm thử của `@esg/shared`.

### 1.7 Kết quả giai đoạn 7 (28/11/2026)

- Quyết định đã chốt (27/11/2026): làm một lần; thay hẳn `/quan-tri` cũ; quản trị bộ câu hỏi đủ chức năng so với lúc dùng Sheet; có cài đặt số ngày mời đánh giá và email nhận yêu cầu mới; hai trang mẫu carbon đưa sau đăng nhập; ưu tiên dễ dùng.
- Giao diện `/quan-tri` làm lại: đăng nhập bằng tài khoản API, menu theo vai trò, yêu cầu tư vấn, doanh nghiệp, phản hồi (có xuất CSV/Excel), bài viết, số liệu, bản dịch, bộ câu hỏi, tài khoản, đổi mật khẩu, trạng thái và cài đặt. Cách dùng: `huong-dan-trang-quan-tri.md`.
- Web gọi API qua rewrite `/api/v1/*` → `API_INTERNAL_URL` (mặc định `http://localhost:3001`, đọc khi build); `experimental.proxyTimeout` 180 giây cho lượt dịch và nhập file. Các route `app/api/admin/*`, `server/admin/session.ts`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` đã bỏ.
- API ngân hàng câu hỏi `/admin/question-banks`: danh sách, tạo bản nháp từ một phiên bản, nhập xlsx (có chạy thử), xuất xlsx, thêm, sửa, xóa, sửa hàng loạt, sắp xếp câu, kiểm tra, xuất bản (kể cả xuất bản lại bản lưu trữ). Chỉ bản nháp sửa được; mã câu đã từng xuất bản không đổi được.
- Nhóm lưu và `order` tự tính lại từ chủ đề (tối đa 5 câu mỗi nhóm); `option_set_id` và `validation_rule` suy ra từ loại trả lời.
- API hệ thống: `GET /admin/jobs`, `POST /admin/jobs/:name/run`, `GET /admin/outbox`, gửi lại và xóa thư lỗi, `GET /admin/files/health`, `DELETE /admin/files/untracked`, `GET/PATCH /admin/settings`, `GET /admin/assignees`, `POST /admin/me/password`.
- Thư báo yêu cầu mới dẫn tới `/quan-tri/yeu-cau/:id`. Email nhận thư và số ngày mời đánh giá lấy từ bảng `settings`, thiếu thì dùng `ADMIN_NOTIFY_EMAIL` và 5 ngày.
- Migration `0005`: `questions` thêm `review_note`, `reviewed_by`, `reviewed_on`, `rollout_status`; trạng thái duyệt mở rộng thành `pending`, `changes`, `approved`, `rejected`.
- Không có biến môi trường mới cho `apps/api`.
- Không quản trị được: tab 00, 11, 13–17 của file Excel (website không đọc); không có lịch sử sửa từng ô; thêm ngành mới vẫn cần lập trình viên.
- Chưa làm: đặt lại mật khẩu khi quên (nhờ quản trị viên khác đặt lại).
- **Website công khai chưa chuyển:** cho tới GĐ 8, bài viết, số liệu, bản dịch, bộ câu hỏi và form công khai vẫn đọc, ghi Google Sheet/Apps Script, nên thay đổi ở trang quản trị mới chưa hiện ra ngoài. Không triển khai bản này lên website đang chạy. Nút dịch sẵn nội dung Sheet cũ không còn; route `/api/cron/translations` vẫn chạy.
- Kiểm thử: 129 đơn vị, 201 tích hợp trong `apps/api`; 64 kiểm thử của `apps/web`; chạy thử 42 kịch bản trên trình duyệt (chưa gọi Gemini thật).

### 1.8 Kết quả giai đoạn 7.1 (28/11/2026)

- Quyết định đã chốt (28/11/2026): ẩn tab 18, 19 khỏi trang quản trị, giữ dữ liệu, sửa qua file kỹ thuật; định tuyến theo lĩnh vực phụ và hoạt động đặc thù làm ở GĐ 8; chữ giao diện cố định giữ trong mã nguồn.
- File Excel định dạng đơn giản: tab `Hướng dẫn`, 10 tab câu hỏi, tên cột tiếng Việt, danh sách chọn. Nút **Tải file mẫu trống** và tải bộ câu hỏi đang có.
- Nhập nhận cả định dạng mới và định dạng Google Sheet cũ; bước kiểm tra hiện số câu thêm mới, có sửa, đã bỏ. Dữ liệu không có trong file mới được giữ theo mã câu (chi tiết ở `backend-api.md`, mục 6.2).
- Trang quản trị bỏ **Quy tắc minh chứng**, **Ca kiểm thử AI**, **Chỉ hỏi doanh nghiệp có hoạt động đặc thù** (chưa có tác dụng vì QĐ-04 chưa làm), **Phần trong báo cáo** (không có tác dụng) và cảnh báo xuất bản về tab 18. **Triển khai**, **Nguồn tham chiếu** chuyển vào **Nâng cao**. Quản trị viên có nút **Tải file kỹ thuật**.
- Sửa lỗi có từ GĐ 7: file Excel tải về có vùng danh sách chọn chồng nhau, Excel có thể báo file hỏng.
- Tab `12 Logic cho Bình` giữ nguyên tên vì website đang chạy đọc theo tên này.
- Không có biến môi trường mới, không có migration mới.
- Kiểm thử: 138 đơn vị, 206 tích hợp trong `apps/api`; 81 kiểm thử của `@esg/shared`; 64 kiểm thử của `apps/web`; chạy thử 12 kịch bản trên trình duyệt.
- Chưa kiểm tra file bằng Microsoft Excel thật (đã mở bằng LibreOffice và đọc bằng thư viện).

### 1.9 Kết quả giai đoạn 7.2 (29/11/2026)

- Trang chi tiết doanh nghiệp có bảng **Báo cáo đã xuất** với nút **Tải PDF**, **Tải Word** cho `admin` và `ops` (chi tiết ở `backend-api.md`, mục 6.4). Bản demo có sẵn liên kết mở tệp trong Google Sheet; trang quản trị v2 thiếu chức năng này từ GĐ 5.
- Quy tắc lưu giữ không đổi (QĐ-02): 5 bản mới nhất mỗi báo cáo, bản chưa gắn email bị xóa sau 24 giờ.
- Nâng `next` và `eslint-config-next` từ 16.4.3 lên 16.4.6 để nhận các bản vá bảo mật phát hành ngày 03/11/2026 (từ 16.4.5). Cần chạy `pnpm install`.
- Tab `Hướng dẫn` của file Excel giải thích hai màu tiêu đề cột.
- Không có biến môi trường mới, không có migration mới.
- Kiểm thử: 139 đơn vị, 210 tích hợp trong `apps/api`; 81 kiểm thử của `@esg/shared`; 64 kiểm thử của `apps/web`; chạy thử 8 kịch bản trên trình duyệt.

### 1.10 Kết quả giai đoạn 7.3 (29/11/2026)

- Giữ mọi lần xuất của một báo cáo; bỏ việc xóa bản cũ khi vượt 5 bản (sửa QĐ-16).
- Bản xuất của báo cáo chưa gắn email đã xác minh được giữ 7 ngày thay vì 24 giờ (sửa QĐ-02). Chọn 7 ngày thay vì 72 giờ để qua được cuối tuần và nghỉ lễ ngắn, và trùng hạn xóa báo cáo ẩn danh bỏ dở.
- Không đổi: ghi nhật ký mỗi lượt tải; `attachToken` 6 giờ; `claimToken` 24 giờ; người dùng tự xóa được báo cáo của mình.
- Bản xuất đã bị xóa trước giai đoạn này không khôi phục được.
- Website đang chạy (Apps Script) vẫn giữ 5 lần xuất mới nhất cho tới khi xong giai đoạn 8.
- Không có biến môi trường mới, không có migration mới.
- Kiểm thử: 139 đơn vị, 210 tích hợp trong `apps/api`; 81 kiểm thử của `@esg/shared`; 64 kiểm thử của `apps/web`; chạy thử 9 kịch bản trên trình duyệt.

### 1.11 Kết quả giai đoạn 7.4 (30/11/2026)

- Trang `/quan-tri/du-lieu-tu-xoa` cho mọi vai trò: khi nào xóa, mất gì, cách giữ, thứ không bao giờ tự xóa; quản trị viên và vận hành thấy số hồ sơ đang chờ.
- Doanh nghiệp: nhãn ngày tự xóa, lọc **Chờ tự xóa**, cột trong file xuất, khung cảnh báo ở hồ sơ, gợi ý khi hồ sơ không còn.
- Trang hệ thống giải thích từng việc nền và ghi số đã dọn bằng chữ; ghi chú ở thư, tệp, ảnh bài viết, dọn bản dịch.
- Thời hạn gom vào `RETENTION` (`@esg/shared`). Quy tắc xóa không đổi.
- Không có biến môi trường mới, không có migration mới.
- Kiểm thử: 139 đơn vị, 212 tích hợp trong `apps/api`; 81 kiểm thử của `@esg/shared`; 64 kiểm thử của `apps/web`; chạy thử 11 kịch bản trên trình duyệt.
- Việc cần làm ở GĐ 8: bỏ câu nói về website công khai và Google Drive ở trang **Dữ liệu tự xóa** (`retention-page.tsx`) và hướng dẫn mục 7.6; đảm bảo website công khai báo cho người dùng hạn xác minh email (6 giờ lúc đó, đổi thành 7 ngày ở GĐ 7.5, xem mục 1.12).

### 1.12 Kết quả giai đoạn 7.5 (01/12/2026)

- Việc nền không còn xóa hồ sơ doanh nghiệp có dữ liệu chăm sóc, chỉ xóa báo cáo quá hạn. Người dùng tự xóa báo cáo cuối cùng thì vẫn xóa hồ sơ.
- Hồ sơ không còn báo cáo và không còn dữ liệu chăm sóc bị xóa sau 7 ngày (`RETENTION.emptyCompanyDays`).
- `attachToken` hạn 7 ngày; `claimToken` vẫn 24 giờ.
- Ô tìm doanh nghiệp tìm được theo số điện thoại.
- Trang quản trị: cảnh báo, thông báo giữ hồ sơ và trang **Dữ liệu tự xóa** cập nhật theo quy tắc mới.
- Không có biến môi trường mới, không có migration mới.
- Kiểm thử: 140 đơn vị, 217 tích hợp trong `apps/api`; 81 kiểm thử của `@esg/shared`; 64 kiểm thử của `apps/web`; chạy thử trên trình duyệt.
- Việc cần làm ở GĐ 8: website công khai phải giữ `attachToken` trong trình duyệt đủ 7 ngày và có chỗ để người dùng xác minh email sau khi đã rời trang xuất báo cáo; nếu không, hạn 7 ngày không dùng được.

### 1.13 Kết quả giai đoạn 7.6 (01/12/2026)

- Hồ sơ đã xác minh email (`companies.user_id` khác rỗng) không còn bị tự xóa, kể cả khi người dùng xóa hết báo cáo. Quy tắc cho hồ sơ chưa xác minh không đổi.
- Quản trị viên xóa được hồ sơ bằng nút **Xóa hồ sơ** (`DELETE /admin/customers/:id`).
- Sửa lỗi: ai biết mã báo cáo cũng sửa được hồ sơ chưa xác minh và lấy được `claimToken`. Nay cập nhật hồ sơ và xuất báo cáo chưa có chủ phải kèm `claimToken`.
- Sửa lỗi: bản xuất tải lên đúng lúc báo cáo vừa được nhận có thể xóa mất hoặc ghi đè chủ. Nay chủ được đọc lại trong giao dịch có khóa dòng.
- `claimToken` hạn 7 ngày (`RETENTION.claimTokenDays`).
- Ô tìm yêu cầu tư vấn tìm được theo số điện thoại.
- Không có biến môi trường mới, không có migration mới.
- Kiểm thử: 141 đơn vị, 227 tích hợp trong `apps/api`; 81 kiểm thử của `@esg/shared`; 64 kiểm thử của `apps/web`; chạy thử 11 kịch bản trên trình duyệt.

### 1.14 Việc đã chốt cho giai đoạn 8 và sau đó

- Gửi kèm `claimToken` khi cập nhật hồ sơ và khi xuất báo cáo chưa có chủ; luôn lưu mã mới nhất máy chủ trả về. Gặp `invalid_claim_token` thì tạo hồ sơ mới (gửi không kèm `reportCode`) thay vì báo lỗi cho người dùng.
- Giữ `attachToken` trong trình duyệt đủ 7 ngày và có chỗ để người dùng xác minh email sau khi đã rời trang xuất báo cáo.
- Thêm dòng về hạn 7 ngày vào hộp nhập email hiện ra khi người dùng xuất báo cáo, đủ 4 ngôn ngữ (`da-ngon-ngu.md`, mục 9). **Đã bỏ ngày 03/12/2026:** bản lưu 7 ngày là để quản trị xem báo cáo đã tạo, người dùng chỉ cần biết báo cáo gắn với email; xem mục 1.15 và `backend-quyet-dinh-can-chot.md`.
- Để sau, làm cùng phần chính sách: thông báo trên website rằng thông tin liên hệ được giữ lại sau khi người dùng xóa báo cáo.

**Phạm vi GĐ 8 (đã làm, xem mục 1.15):** chuyển website công khai sang API v2 (bộ câu hỏi, hồ sơ, bản xuất, OTP, Báo cáo của tôi, form liên hệ và phản hồi, bài viết, lượt thích, số liệu, bản dịch), thêm lưu nháp trên máy chủ và tải minh chứng kèm dialog nhắc xác thực email, thêm định tuyến câu hỏi theo lĩnh vực phụ và hoạt động đặc thù (ROUTE-01: luôn hỏi hồ sơ và câu chung; thêm nhóm ngành nếu lĩnh vực chính, lĩnh vực phụ hoặc mã hoạt động khớp; doanh nghiệp có thể thấy nhiều câu hơn trước), bỏ các route gọi Apps Script.

### 1.15 Kết quả giai đoạn 8 (02/12/2026)

- Website công khai chuyển hết sang API v2 (`/api/v1`, cùng nguồn gốc qua rewrite): bộ câu hỏi (`/survey-bank`, cache 60 giây, giữ bản cũ khi API lỗi), hồ sơ doanh nghiệp, xuất báo cáo, OTP, Báo cáo của tôi, liên hệ, góp ý, bài viết, lượt thích, số liệu.
- Xuất báo cáo gửi PDF và Word trong một yêu cầu multipart tới `/reports/exports`, bỏ cơ chế tải từng mảnh. `next.config.ts` đặt `proxyClientMaxBodySize` 60 MB vì mỗi file tối đa 25 MB.
- `claimToken` gửi kèm khi cập nhật hồ sơ và xuất báo cáo chưa có chủ, luôn lưu mã mới nhất; gặp `invalid_claim_token` thì tạo hồ sơ mới không báo lỗi. `attachToken` giữ trong trình duyệt 7 ngày; thanh nhắc "báo cáo chưa gắn email" cho phép xác minh email sau khi rời trang xuất. Hộp email không còn dòng về hạn 7 ngày (bỏ ngày 03/12/2026); biểu ngữ "chưa gắn email" cũng bỏ chữ về hạn 7 ngày (04/12/2026), chỉ nói xác nhận email để lưu và xem lại báo cáo đã xuất.
- Định tuyến ROUTE-01: `/survey-bank` trả thêm `route` cho từng câu; `selectSurvey` nhận `secondarySectors` và `capabilities`. Thêm giá trị `unknown` ("Chưa xác định") cho hoạt động đặc thù.
- Lưu nháp trên máy chủ cho người đã xác minh email (`PUT/GET /drafts`, hộp chọn khi trùng bản nháp), tải minh chứng lên máy chủ khi đã xác minh và báo cáo đã có chủ; người chưa xác minh thấy hộp nhắc và nháp ở lại trong trình duyệt.
- Góp ý có chọn 1-5 sao (API bắt buộc); thêm trang `/feedback?token=` (noindex) cho thư mời góp ý.
- Đã xóa: các route `app/api/{auth,company,contact,cron,likes,my-reports,reports}`, `server/{auth,company/save-company,contact,about,my-reports,reports,translation}`, `fetch-sheet-tab`, dữ liệu bài viết mẫu. Giữ `parse-csv`, `build-survey-bank`, `constants` cho `tools/esg-agents`.
- Biến môi trường: bỏ `GOOGLE_SHEET_QUESTIONS_ID`, `GOOGLE_APPS_SCRIPT_URL/SECRET`, `SURVEY_REVALIDATE_SECONDS`, `CRON_SECRET`, `USER_SESSION_SECRET` khỏi `apps/web`; thêm `API_INTERNAL_URL` (đọc cả lúc chạy). Không có migration mới.
- Thay đổi hành vi chưa được bạn duyệt, ghi ở mục "Cần xác nhận khi làm GĐ 8" của [backend-quyet-dinh-can-chot.md](backend-quyet-dinh-can-chot.md) cùng cách hoàn lại: form liên hệ gửi `contactConsent: true`; góp ý chỉ cần số sao; bài viết không còn bản mẫu khi API trống; nháp trên máy chủ ưu tiên bản mới hơn theo `savedAt`.
- Lỗi tìm ra khi chạy trình duyệt thật và đã sửa kèm test: `POST /companies` trả 400 từ lần lưu thứ hai vì giới hạn `fields` của multer (30) nhỏ hơn số trường gửi lên (nay 40); 15 trường mở rộng của hồ sơ bị API bỏ rơi (nay kiểm tra bằng `profileSchema` và lưu vào `companies.profile`); thanh nhắc "chưa gắn email" không biến mất sau khi xác minh trong hộp thoại tải; ngày trong "Báo cáo của tôi" hiện dạng ISO thô.
- Kiểm thử đã chạy: typecheck, lint, test shared (93), web (31), api đơn vị (145), tích hợp 228/228 trên PostgreSQL 18 (còn 1 lỗi teardown 57P01 khi xóa database thử, không làm test nào hỏng), `next build`, và Playwright với API thật và web thật: điền, xuất, xác minh email, gắn báo cáo, "Báo cáo của tôi", xóa.
- Bổ sung 03/12/2026: QĐ-21 đã hoàn lại (form liên hệ có ô tích đồng ý, mặc định không tích); QĐ-22, QĐ-23, QĐ-24 đã chốt giữ nguyên. Thêm nút "Điền báo cáo mẫu" ở trang chủ để kiểm thử nhanh, chỉ hiện khi `ENABLE_SAMPLE_FILL=true` (mặc định tắt, chỉ dùng máy cá nhân hoặc staging; không dành cho quản trị trên production vì sẽ làm bẩn dữ liệu khách hàng).
- Còn lại cho sau: thông báo giữ thông tin liên hệ sau khi xóa báo cáo (làm cùng phần chính sách); chưa thử bằng trình duyệt: xung đột bản nháp, tải minh chứng, các ca QA02-QA04, trang `/feedback?token=`; trang hiển thị đa ngôn ngữ chỉ kiểm tra dòng giữ 7 ngày ở tiếng Việt.

### 1.16 Kết quả giai đoạn 9 (04/12/2026)

- Quyết định đã chốt (04/12/2026): Google Sheet vẫn trống hoặc chỉ có dữ liệu thử, nên làm công cụ gọn; tệp Drive được tải cả thư mục về máy rồi đưa cho công cụ qua `--drive-dir`.
- Công cụ `pnpm --filter api migrate:sheet -- --file <xlsx> [--drive-dir <thư-mục>] [--dry-run] [--allow-missing-files] [--rejects <file>]`, mã nguồn ở `apps/api/src/sheet-migration` (đặt trong `apps/api` thay vì `tools/` để dùng chung schema, kết nối và lưu trữ tệp, giống công cụ nhập bộ câu hỏi).
- Chuyển: hồ sơ doanh nghiệp + đồng ý + logo + báo cáo, lần xuất (ghép nội dung khảo sát, PDF, Word), email xác thực thành người sở hữu, yêu cầu tư vấn/kiểm định, góp ý, số liệu thành tựu, bản dịch. Chạy lại được; không ghi đè dòng đã có. Chạy khô thực hiện toàn bộ rồi hoàn tác một giao dịch, mỗi dòng nằm trong một savepoint nên một dòng lỗi không làm hỏng cả lần chạy.
- Dòng bị từ chối ghi vào `migration-rejects.xlsx`; cột lạ, nhãn không nhận ra, tệp thiếu, lần xuất sắp bị việc dọn dẹp xóa đều có cảnh báo.
- Bổ sung 04/12/2026 sau khi có file Sheet thật: chuyển cả bài viết (mã bài → `legacy_code`, ảnh bìa và ảnh trong bài lấy từ thư mục Drive thành `post_image`, không có thì giữ liên kết Google kèm cảnh báo), nhận cột `Email đã xác thực` của tab `Data khách hàng` làm chủ sở hữu hồ sơ, báo ngay khi đường dẫn file hoặc thư mục sai. Chạy khô trên file thật: 6 hồ sơ, 19 bài, 4 số liệu, 1241 bản dịch, không dòng nào bị từ chối.
- Thêm cờ `--download-images` (04/12/2026): tải ảnh bài viết thẳng từ liên kết Google khi tên file Drive tải về không khớp Id.
- Cột chăm sóc khách hàng (Người phụ trách, Trạng thái chăm sóc, Ngày liên hệ tiếp, Ghi chú) và cột tiến độ/đếm câu trả lời trong Sheet thật chưa có chỗ trong schema; hiện chỉ in cảnh báo "cột không được chuyển", và các cột này đang trống.
- Không có biến môi trường mới, không có migration mới.
- Kiểm thử đã chạy: typecheck, lint, test api đơn vị (150), kiểm thử tích hợp mới `sheet-migration.integration.spec.ts` (7 kịch bản, kể cả bài viết: chạy khô không ghi gì, nhập và từ chối đúng dòng, chủ sở hữu và đồng ý và tệp, ánh xạ các tab còn lại, chạy lại không nhập thêm, `--allow-missing-files`). Chạy trên PostgreSQL 16 có hàm `uuidv7()` giả vì sandbox không còn PostgreSQL 18.

### 1.17 Kết quả giai đoạn 10 (05/12/2026)

- Quyết định đã chốt (05/12/2026): Cloud Server của PA Việt Nam; DNS giữ ở PA Việt Nam; sao lưu ngoài máy lên Cloudflare R2 (gói miễn phí 10 GB đủ lúc đầu, R2 không cần chuyển DNS sang Cloudflare); email gửi từ tên miền chính qua Brevo (tên miền cụ thể điền ở `deploy/.env` và `deploy/api.env`).
- Thư mục `deploy/`: `compose.prod.yaml` (db, api, web, caddy, backup; chỉ Caddy mở cổng 80 và 443), `Caddyfile` (HTTPS tự động, `/api/v1/*` thẳng về `api` với thời gian chờ 180 giây, thân yêu cầu tối đa 60 MB, `www` chuyển về tên miền chính), `Dockerfile.api`, `Dockerfile.web`, ảnh `backup` (pg_dump hằng đêm 02:00, kiểm tra đọc lại bản dump, mã hóa và đẩy lên R2, giữ 14/8/6 bản, đồng bộ tệp người dùng không xóa theo, email cảnh báo khi lỗi), script `setup-server.sh`, `deploy.sh`, `rollback.sh`, `restore-drill.sh`, bản mẫu `*.env.example`.
- `.github/workflows/deploy.yml` (dựng ảnh, đẩy GHCR, SSH triển khai sau khi CI xanh) và thêm bước `docker-build` vào CI. Thêm `.gitattributes` ép dòng mới kiểu Unix cho script, tránh lỗi khi sửa trên Windows.
- Hướng dẫn từng bước: `docs/huong-dan-trien-khai.md` (máy chủ, DNS, Brevo SPF/DKIM/DMARC, R2, secret GitHub, lần triển khai đầu, nhập bộ câu hỏi, chuyển dữ liệu Sheet, kiểm tra, diễn tập khôi phục, cutover).
- Chưa kiểm chứng được ở môi trường phát triển: dựng ảnh Docker (không có Docker daemon), chạy Caddy, sao lưu lên R2 thật, gửi thư Brevo thật, triển khai thật. Những mục này kiểm chứng ở lần triển khai đầu theo hướng dẫn. Đã kiểm tra: cú pháp YAML và script, `docker compose config` với cấu hình mẫu.
- Triển khai thật 09/12/2026 (máy chủ PA Việt Nam 103.1.238.96, tên miền `esgreportonline.com`): CI xanh, Deploy xanh, `api` và `db` `healthy`; nhập bộ câu hỏi 0.1 (175 câu, 173 đã duyệt); chuyển dữ liệu Sheet (6 khách, 19 bài, 4 số liệu, 1241 bản dịch, 20 tệp ảnh); đổi DNS từ Vercel sang máy chủ (`@` A và `www` A).
- Phát hiện khi triển khai: PA chặn cổng 22 từ nước ngoài, nên GitHub Actions không SSH vào được; đã cho `sshd` nghe thêm cổng 2222, thêm secret `VPS_PORT=2222`, `VPS_KNOWN_HOSTS` dạng `[IP]:2222 ssh-rsa ...` (máy chỉ có khóa RSA). Nhánh `backend` đã merge vào `main` (có xung đột bản dịch `en/fr/zh.json` đã sửa tay). Các thay đổi này ghi trong `huong-dan-trien-khai.md`, không đổi mã.
- Từ giờ: mỗi lần `main` nhận mã, CI chạy, CI xanh thì Deploy tự cập nhật máy chủ.
- Còn lại, do bạn thực hiện: bật sao lưu Cloudflare R2 (hiện chỉ sao lưu cục bộ trên cùng máy chủ), diễn tập khôi phục, kiểm tra thư OTP về hộp thư chính và đăng nhập quản trị trên tên miền thật, xóa `ADMIN_BOOTSTRAP_PASSWORD` khỏi `api.env` sau khi đăng nhập được, giữ Sheet/Drive chỉ đọc 90 ngày, xóa tên miền khỏi dự án Vercel sau vài ngày ổn định.

### 1.18 Nút Giữ lại, không tự xóa (10/12/2026, sau GĐ 10)

- Yêu cầu: doanh nghiệp chưa xác minh email trong 7 ngày bị xóa dữ liệu; cần nút ở trang quản trị để dừng việc tự xóa một doanh nghiệp cụ thể.
- Đã chốt (10/12/2026): giữ đến khi tắt thủ công; phạm vi là mọi thứ liên quan (hồ sơ, báo cáo, bản xuất), doanh nghiệp được đối xử như đã xác minh email; quản trị viên và vận hành đều bấm được.
- Cột mới `companies.retention_held_at` (migration `0006`, chạy tự động khi `api` khởi động). Các việc dọn `removeUnattachedExports`, `removeAbandonedReports`, `removeEmptyCompanies` và dọn công ty rỗng bỏ qua doanh nghiệp đang giữ.
- `PATCH /admin/customers/:id` nhận `retentionHold`; bộ lọc `retentionHold=held`; cột xuất `Đang giữ lại`; nhật ký `customer.retention_hold`.
- Giao diện: khung "Giữ lại, không tự xóa" ở cột phải trang hồ sơ (bỏ giữ có hộp xác nhận), nhãn "Đang giữ lại" và ô lọc "Giữ lại" ở danh sách, cập nhật trang Dữ liệu tự xóa.
- Kiểm thử đã chạy: typecheck, lint, test web (35), test api đơn vị (150), tích hợp (238 đạt; riêng bài "chạy trên PostgreSQL 18" không chạy được vì sandbox dùng PostgreSQL 16), thêm 3 kịch bản tích hợp mới. `next build` không chạy được trong sandbox (chặn Google Fonts), CI sẽ dựng.

### 1.19 Kết quả AI kiểm tra minh chứng, giai đoạn 1 (21/12/2026)

- Làm: bảng `evidence_reviews` (migration `0012`, điền sẵn `unchecked/ai_unavailable` cho tệp cũ), `EvidenceReviewService` và `GeminiEvidenceReviewer` (đọc ảnh, PDF), hàng đợi tối đa 2 lượt gọi AI cùng lúc, hạn mức ngày toàn hệ thống và theo người, `POST /evidence/:id/recheck`, trường `review` ở `/evidence`, nhãn trạng thái và nút "Kiểm tra lại" trên thẻ tệp (dịch en/fr/zh).
- Biến mới (tùy chọn): `EVIDENCE_AI_ENABLED`, `EVIDENCE_AI_DAILY_LIMIT`, `EVIDENCE_AI_USER_DAILY_LIMIT`.
- Chưa làm: ghi chú trong báo cáo PDF/Word (GĐ 2), quản trị ghi đè, công tắc trong trang quản trị, bộ ca thử (GĐ 3).
- Kiểm thử đã chạy: typecheck, lint, test web (45), shared, api đơn vị (224), tích hợp trên PostgreSQL 16 với hàm `uuidv7()` giả lập (8 kịch bản mới), trình duyệt ở 1280 và 375 px với Gemini giả. Chưa chạy: Gemini thật, `next build` (sandbox chặn Google Fonts), tiếng vi/fr/zh trên giao diện.

### 1.20 Các việc sau GĐ 10 (12/2026, tóm tắt)

- Học và Chứng nhận cá nhân (migration `0007` đến `0011`, 5 cấp, thi, thực hành, chứng nhận, học viên khách): xem [hoc-va-chung-nhan.md](hoc-va-chung-nhan.md).
- Nội dung: chuẩn và khung tham chiếu, khách hàng và đối tác tiêu biểu (migration `0013`), số liệu thành tựu tách bảng (`0014`), chuyên mục bài viết và báo chí (`0020`); cách dùng ở [huong-dan-trang-quan-tri.md](huong-dan-trang-quan-tri.md), mục 5.6 đến 5.9.
- AI kiểm tra minh chứng (migration `0012`, `0021`, `0022`): giai đoạn 1 ở mục 1.19; giai đoạn 2 đến 4 ở [ai-kiem-tra-minh-chung.md](ai-kiem-tra-minh-chung.md). Đến 29/12/2026 migration `0021` và `0022` chưa chạy trên production.
- Dọn dẹp cấu trúc dữ liệu (migration `0015` đến `0019`): xem mục 4.
- Kiểm thử và coverage: [ke-hoach-kiem-thu-coverage.md](ke-hoach-kiem-thu-coverage.md).

## 2. Nguyên tắc kiểm thử

- Kiểm thử đơn vị cho quy tắc nghiệp vụ (OTP, route, thời hạn lưu bản xuất, hợp nhất bản dịch).
- Kiểm thử tích hợp với PostgreSQL thật trong container (không giả lập database).
- Kiểm thử hợp đồng: schema `@esg/shared` là nguồn duy nhất giữa web và api.
- Mỗi giai đoạn nêu rõ lệnh chạy kiểm thử và kết quả mong đợi.

## 3. Tính năng làm sau (chưa làm, đã thiết kế chừa chỗ)

### 3.1 AI đánh giá tệp minh chứng

Trạng thái: **đang làm từ 21/12/2026** theo `ai-kiem-tra-minh-chung.md` (giai đoạn 1 xong; giai đoạn 2 đưa vào báo cáo và 3 quản trị chưa làm). Phần dưới là thiết kế gốc, khác thiết kế gốc ở chỗ: kết quả AI quyết định chữ trong báo cáo, người dùng thay tệp hoặc kiểm tra lại, quản trị ghi đè ở giai đoạn 3.

Dữ liệu sẵn có để mở rộng:

- Tệp minh chứng gắn `report_id` + `question_code`, kèm `sha256`, `mime`, `size`.
- Quy tắc minh chứng theo từng câu (tab 18) và ca kiểm thử AI (tab 19) của bộ câu hỏi đã nhập vào `questions.evidence_rule`, chưa được dùng. Từ GĐ 7.1 chỉ sửa qua file kỹ thuật; khi làm tính năng này cần quyết định có đưa lại lên trang quản trị không.
- Sự kiện nội bộ `evidence.uploaded`, chưa có bên nghe.

Khi làm sẽ gồm:

1. Bảng `evidence_reviews`: kết quả, mô hình, phiên bản prompt, độ tin cậy, lý do, trạng thái duyệt của người, thời điểm.
2. Worker nghe `evidence.uploaded`, đọc tệp (PDF/ảnh), áp quy tắc câu hỏi, gọi Gemini, ghi kết quả.
3. Hàng đợi duyệt trong trang quản trị: AI chỉ **gợi ý**, người quyết định; chưa tự động thay đổi câu trả lời hoặc điểm.
4. Dùng ca kiểm thử tab 19 làm bộ đánh giá chất lượng trước khi bật.
5. Quyết định cần chốt lúc đó: gửi nội dung tệp tới dịch vụ AI bên ngoài có cần đồng ý riêng không (quyền riêng tư, P-020), và chi phí.

### 3.2 Quét virus tệp tải lên

ClamAV chạy cạnh `api`; tệp ở trạng thái `pending_scan` cho tới khi quét xong. Chưa làm vì tệp chỉ được người dùng đã xác thực tải lên và chỉ chủ sở hữu tải lại; nên làm trước khi mở rộng AI/chia sẻ tệp.

### 3.3 Chấm điểm

Chưa có logic chấm điểm trong bản demo. Nếu cần, thêm sau khi bộ quy tắc điểm được chốt; schema hiện tại không cản.

### 3.4 Khác

- Xóa tài khoản và xóa toàn bộ dữ liệu theo yêu cầu người dùng (hiện người dùng xóa từng báo cáo, quản trị viên xóa từng hồ sơ doanh nghiệp; tài khoản, yêu cầu tư vấn và phản hồi chưa xóa được từ giao diện).
- Xác thực hai bước cho tài khoản quản trị.
- Nâng Drizzle lên 1.0 khi ổn định.
- Bình luận bài viết (chưa có trong bản demo).

## Dọn dẹp cấu trúc dữ liệu (23/12/2026)

- GĐ 3 xong: hạn mức gọi AI theo ngày (dịch nội dung, kiểm tra minh chứng toàn hệ thống và theo người dùng) chuyển từ `rate_limits` sang bảng `usage_budgets` (migration `0015`, có kiểm tra khớp số dòng và số lượt, sai thì hủy). `rate_limits` chỉ còn đếm tần suất thật. Dịch vụ `UsageBudgetService.consume`; job `cleanup-rate-limits` dọn cả hai bảng.
- GĐ 4 xong: bài thực hành và tiêu chí chấm tách từ `learning_releases.config.practiceTasks` sang `learning_practice_tasks` và `learning_practice_criteria` (migration `0016`, có kiểm tra khớp số bài, số tiêu chí, số tiêu chí bắt buộc và tổng trọng số, sai thì hủy). Khóa JSON cũ được giữ một đợt phát hành rồi bỏ ở bước sau. Kho `learning/practice-tasks.ts`; API giữ nguyên hình dạng.
- GĐ 5 xong: cấu hình học (ngưỡng, cấp mở, video bắt buộc, ma trận đề) tách khỏi `learning_releases.config` sang cột thật và ba bảng `learning_release_open_levels`, `learning_release_mandatory_videos`, `learning_exam_matrix` (migration `0017`, có kiểm tra khớp số dòng và giá trị, sai thì hủy). Cột JSON cũ được giữ một đợt phát hành. Nhập file xlsx kiểm tra thêm khoảng giá trị. Kho `learning/release-config.ts`; API giữ nguyên hình dạng.
- GĐ 6 xong: 22 trường hồ sơ doanh nghiệp tách khỏi `companies.profile` sang cột thật (migration `0018`, có kiểm tra từng trường, sai thì hủy); `profile` jsonb được giữ một đợt phát hành làm bản sao lưu. Công cụ chuyển dữ liệu Sheet ghi thẳng vào cột mới. Trước đó `profile` chỉ được ghi, không có mã nào đọc.
- GĐ 7 xong (24/12/2026): `questions.route` tách sang bảng `question_route_tags` (migration `0019`; mỗi câu dựng lại JSON cũ để đối chiếu, lệch thì hủy toàn bộ). Cột `route` jsonb giữ một đợt phát hành làm bản sao lưu. Kho `question-bank/question-routes.ts`; API, file xlsx và `survey-bank` giữ nguyên hình dạng. Hoàn tất đợt dọn dẹp cấu trúc dữ liệu 7 giai đoạn; bước tiếp theo là bỏ các cột JSON cũ (`site_stats` đã bỏ; còn `learning_releases.config`, `companies.profile`, `questions.route`) sau khi triển khai ổn định.
