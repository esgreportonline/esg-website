# Bối cảnh dự án ESGstudio (file bàn giao cho phiên làm việc mới)

Đọc [quy-trinh-lam-viec.md](quy-trinh-lam-viec.md) trước (cách làm việc và cách trả kết quả), rồi đọc file này. Cập nhật 29/12/2026. Phần mô tả bản demo cũ (Google Sheet, Apps Script, Vercel, `ADMIN_PASSWORD`) đã bỏ khỏi file này; nó chỉ còn ở [backend-migration.md](backend-migration.md) và trong lịch sử Git.

## 1. Dự án và tình trạng

Website khảo sát ESG miễn phí cho doanh nghiệp: điền thông tin, trả lời bộ câu hỏi, đính kèm minh chứng, rồi xuất **báo cáo PDF và Word**. Có thêm module Học và Chứng nhận ESG cho cá nhân, trang nội dung (bài viết, thành tựu, báo chí) và trang quản trị.

- **Đang chạy production** tại https://esgreportonline.com từ 09/12/2026: Cloud Server PA Việt Nam (Ubuntu 22.04, Docker Compose, Caddy, PostgreSQL 18), DNS ở PA Việt Nam, email qua Brevo.
- **Triển khai tự động:** đẩy mã lên `main`, CI xanh thì GitHub Actions dựng ảnh, đẩy GHCR và SSH vào máy chủ qua cổng 2222; API chạy migration lúc khởi động (có khóa). Chi tiết và sự cố đã gặp: [huong-dan-trien-khai.md](huong-dan-trien-khai.md).
- Bình tự commit và push (Claude làm trên bản sao cloud, không có remote Git).

## 2. Kiến trúc và lệnh

Monorepo pnpm (Node 24):

- `apps/web`: Next.js 16 (App Router), Tailwind v4, `@react-pdf/renderer` và `docx` dựng báo cáo ngay ở trình duyệt, zod 4. Gọi API qua rewrite `/api/v1/*` tới `API_INTERNAL_URL`.
- `apps/api`: NestJS 12 + Drizzle ORM + PostgreSQL 18; việc nền tự viết (`JobScheduler`); tệp lưu trên đĩa (`STORAGE_DIR`).
- `packages/shared` (`@esg/shared`): kiểu, schema zod, quy tắc câu trả lời, `buildReportModel`, thời hạn lưu giữ (`retention.ts`).
- `tools/esg-agents`: công cụ dòng lệnh cũ, còn trong workspace.
- `deploy/`: Compose, Caddy, sao lưu, script triển khai.

Lệnh (PowerShell, `D:\workspace\esg-website`): `pnpm db:up`, `pnpm dev:api`, `pnpm dev`; test `pnpm --filter @esg/shared test`, `pnpm --filter api test`, `pnpm --filter web test`; integration cần `$env:TEST_DATABASE_URL = "postgres://esg:esg@localhost:5432/postgres"` rồi `pnpm --filter api test:integration`; type check `cd apps\web; pnpm exec tsc --noEmit`; i18n `cd apps\web; pnpm exec tsx scripts/i18n/sync.ts --check`. Root không có script `test`. Kế hoạch đo coverage: [ke-hoach-kiem-thu-coverage.md](ke-hoach-kiem-thu-coverage.md).

## 3. Bản đồ tài liệu

| Cần biết | Đọc |
| --- | --- |
| Cách làm việc, cách trả kết quả | `quy-trinh-lam-viec.md` |
| Kiến trúc, module, nguyên tắc backend | `backend-spec.md` |
| Bảng PostgreSQL, ràng buộc, dọn dữ liệu mồ côi | `backend-database.md` |
| Hợp đồng API | `backend-api.md` |
| Lộ trình, kết quả từng giai đoạn | `backend-roadmap.md` |
| Quyết định đã chốt và việc chờ xác nhận | `backend-quyet-dinh-can-chot.md` |
| Triển khai, sao lưu, sự cố | `huong-dan-trien-khai.md`, `backend-deployment.md` |
| Chuyển dữ liệu từ Sheet cũ | `backend-migration.md` |
| Cách dùng trang quản trị | `huong-dan-trang-quan-tri.md` |
| Học và Chứng nhận cá nhân | `hoc-va-chung-nhan.md` |
| AI kiểm tra tệp minh chứng | `ai-kiem-tra-minh-chung.md` |
| Đa ngôn ngữ vi/en/fr/zh, checklist tính năng mới | `da-ngon-ngu.md` (mục 9) |
| Giao diện báo cáo theo thương hiệu | `thuong-hieu-bao-cao.md` |
| Công cụ AI điền dữ liệu thử, xuất Word | `ban-giao-ai-va-xuat-word.md`, `quy-trinh-du-lieu-thu-ai.md` |
| Kế hoạch kiểm thử và coverage | `ke-hoach-kiem-thu-coverage.md` |

## 4. Mô hình câu trả lời

Theo `input_type`: `PRACTICE` (Có / Có một phần / Chưa có / Chưa rõ / Không áp dụng); `NUMBER`, `INTEGER`, `FUEL_TABLE`, `WORKFORCE_TABLE` (đã có / chưa có dữ liệu / không áp dụng); `TEXT`; `INCIDENT` (Có/Không sự cố); `PRESENCE` (Có/Không). Quy tắc nằm ở `packages/shared/src/answer-rules.ts`. Mỗi câu có ghi chú tùy chọn và tối đa 10 tệp minh chứng (PDF, PNG, JPEG, WEBP, mỗi tệp 10 MB). Chọn bộ câu theo ngành chính, lĩnh vực phụ, hoạt động đặc thù và quy mô (`selectSurvey`, ROUTE-01); chỉ câu trạng thái "Đã duyệt" được hiển thị. Bộ câu hỏi có phiên bản, soạn và xuất bản ở trang quản trị.

Bản nháp: người đã xác minh email lưu trên máy chủ; người chưa xác minh giữ trong trình duyệt, có hộp nhắc. Báo cáo chưa gắn email giữ 7 ngày; hồ sơ đã xác minh không tự xóa.

## 5. Báo cáo PDF và Word

`buildReportModel` (hàm thuần trong `@esg/shared`) tạo model, rồi `ReportDocument` dựng PDF bằng react-pdf **hai lượt** (để có số trang mục lục); Word dựng từ cùng model (`report/generate-docx.ts`), trình bày đơn giản hơn. Phông DejaVu Sans ở `apps/web/public/fonts` (không có chữ Hán). Câu chữ diễn giải sinh theo quy tắc, **không dùng AI**; chữ cố định ở `report/copy.ts`. Chữ trong báo cáo không nhắc AI hay kỹ thuật, tránh thuật ngữ pháp lý và kiểm toán.

Quyết định đã chốt: bìa nền trắng; không chữ "BẢN NHÁP" ở header từng trang; danh sách hiển thị đầy đủ (ngoại lệ: 3 ưu tiên, 3 trọng tâm); mục "cần làm rõ" dùng chữ dễ hiểu; có kế hoạch cải thiện ESG tùy chọn; trang minh chứng nhóm ảnh theo câu hỏi (tối đa 8 ảnh); phần Scope 1/2 ghi rõ do doanh nghiệp tự khai, báo cáo không tự tính; khoảng trống và gợi ý ưu tiên tính theo loại câu trả lời.

Bẫy react-pdf đã gặp: `lineHeight` không đơn vị ở Page hoặc phần fixed gây lỗi hoặc chữ chồng đè; `minPresenceAhead` chỉ nhìn phần tử anh em nên tiêu đề phải là con phẳng của Page; khối `wrap={false}` quá dài làm chữ tràn và đè chân trang; tiêu đề bảng lặp lại dùng `fixed`. PDF tiếng Việt từng bị cắt giữa từ khi dev (29/12/2026), hết sau khi xóa `apps\web\.next` và chạy lại `pnpm dev`; nguyên nhân gốc chưa xác nhận (nghi cache dev cũ).

## 6. Các tính năng đã có (từ 12/2026)

- **Học và Chứng nhận cá nhân** (5 cấp, thi, thực hành, chứng nhận PDF, LinkedIn, soạn nội dung trên web; học viên khách không cần email để học và thi): `hoc-va-chung-nhan.md`.
- **AI kiểm tra minh chứng** (4 giai đoạn, chạy một lần khi Tạo hoặc Xuất báo cáo, hạn mức theo ngày và theo IP, danh sách model do quản trị cấu hình, quản trị ghi đè, nút "Vẫn đưa vào báo cáo"): `ai-kiem-tra-minh-chung.md`. Giai đoạn 1 đã lên production; migration `0021`, `0022` của các giai đoạn sau chưa chạy ở đó. Bản sửa ảnh mẫu 29/12/2026 chưa thử với Gemini thật.
- **Nội dung:** chuẩn và khung tham chiếu (logo, hộp 4 tab), khách hàng và đối tác tiêu biểu, chuyên mục bài viết, báo chí và truyền hình, giải pháp carbon (Trồng rừng, Tín chỉ carbon, nay quản trị ở `/quan-tri`), bài viết ProseMirror, số liệu thành tựu.
- **Đa ngôn ngữ** vi/en/fr/zh: chữ cố định dịch bằng script `sync.ts`, nội dung động dịch bằng Gemini; trang quản trị chỉ tiếng Việt.
- **Công cụ phụ:** `/cong-cu-ai` (điền dữ liệu thử bằng AI, chỉ bật bằng `ENABLE_AI_TOOLS`, không bật ở production); nút "Điền báo cáo mẫu" (`ENABLE_SAMPLE_FILL`, mặc định tắt, không dùng trên production vì làm bẩn dữ liệu khách).

## 7. Việc đang chờ (29/12/2026)

- **Bình:** áp dụng các zip gần nhất; thử AI minh chứng với khóa Gemini thật (cả hai tệp mẫu "relevant" phải được chấp nhận); rồi nói "deploy" nếu ổn. Khi đó cần: sao lưu, kiểm tra trước, migration `0021`, `0022` chưa chạy trên production, biến `EVIDENCE_AI_MODELS`, `EVIDENCE_AI_IP_DAILY_LIMIT`, `EVIDENCE_AI_SPACING_MS`.
- **Hạ tầng:** bật sao lưu Cloudflare R2 (hiện chỉ sao lưu cục bộ, không bảo vệ khi mất máy chủ), diễn tập khôi phục, xóa `ADMIN_BOOTSTRAP_PASSWORD` khỏi `api.env`, xoay khóa Gemini từng bị dán vào chat, xác thực tên miền Brevo và đổi `MAIL_FROM`.
- **Nội dung:** duyệt nội dung chuẩn tham chiếu và chữ chứng nhận; tải ảnh, video học liệu rồi duyệt câu hỏi và xuất bản.
- **Mã:** API và cột để quản trị thấy lựa chọn "Vẫn đưa vào báo cáo" (hiện chỉ lưu ở trình duyệt); migration "contract" bỏ các cột JSON cũ (`learning_releases.config`, `companies.profile`, `questions.route`), cần Bình đồng ý; chưa kiểm tra lỗi cắt chữ ở PDF en/fr/zh và Word.
- **Chưa làm:** quét virus tệp tải lên, xóa tài khoản theo yêu cầu, xác thực hai bước cho quản trị, đặt lại mật khẩu quản trị khi quên, chấm điểm theo nhóm, đính kèm PDF chứng nhận vào email, bình luận bài viết.
- **Kiểm thử:** kế hoạch coverage đã chốt, chờ "bắt đầu giai đoạn 1".

## 8. Quy ước code

TypeScript nghiêm ngặt, không `any`; dữ liệu ngoài qua Zod; kiểu và schema dùng chung ở `@esg/shared`; tổ chức theo tính năng; màu và bo góc dùng token trong `globals.css`; component UI từ `@/components/ui` (`Select` bắt buộc có `placeholder`); không comment trong code; mọi dữ liệu có lưu trữ phải có đường dọn dữ liệu mồ côi; mọi chữ người dùng thấy phải dịch được. Chi tiết: `quy-trinh-lam-viec.md` mục 3, 9, 10.

## 9. Bắt đầu phiên mới

1. Mở cuộc trò chuyện trong Project "esg website" (để đọc được các tài liệu trên).
2. Gửi file nén toàn bộ repo (không kèm `node_modules`, `.next`, `.env`, `dist`, `storage`).
3. Nói rõ việc cần làm; với việc chia giai đoạn, chờ "duyệt" rồi "bắt đầu giai đoạn N".
