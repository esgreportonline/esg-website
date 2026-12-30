# Kế hoạch kiểm thử và độ bao phủ (coverage)

Trạng thái (29/12/2026): đã chốt kế hoạch, chưa bắt đầu giai đoạn 1. Làm theo từng giai đoạn, chỉ bắt đầu khi Bình nói "bắt đầu giai đoạn N".

## 1. Hiện trạng (29/12/2026)

| Package | File nguồn | File test | Công cụ test | Coverage |
|---|---|---|---|---|
| `apps/api` | 268 | 67 (23 là `*.integration.spec.ts`) | Vitest 4 (`vitest.config.ts`, `vitest.config.integration.ts`) | Chưa đo |
| `packages/shared` | 37 | 10 (`tests/*.test.ts`) | `tsx --test` | Chưa đo |
| `apps/web` | 449 | 14 (`tests/*/*.test.ts`, chỉ logic thuần) | `tsx --require ./tests/setup/server-only.cjs --test` | Chưa đo |

Chưa cài gói coverage nào. Root không có script `test`.

## 2. Quyết định đã chốt

1. **Công cụ:** api dùng `@vitest/coverage-v8`; shared và web dùng `c8` bọc quanh lệnh `tsx --test` hiện có (không đổi framework, không viết lại test cũ). Root thêm script `test:all` và `coverage` chạy lần lượt ba package. Báo cáo ra `coverage/` của từng package (thêm vào `.gitignore`), định dạng text và HTML.
2. **Loại khỏi coverage:** file cấu hình, `main.ts`, schema Drizzle, file migration, `apps/web/src/i18n/messages/*.json`, `page.tsx`, `layout.tsx`. Danh sách và lý do loại ghi lại ở mục 6 của file này khi làm giai đoạn 1.
3. **Hai con số cho api:** unit riêng, và unit cộng integration. Integration chạy trên PostgreSQL thật, không giả lập database.
4. **Mục tiêu (xác nhận lại sau khi có số đo gốc):** shared 90%, api 80% cho service, web 70% cho phần logic (không test component giao diện). Ngưỡng tối thiểu đặt cao hơn hiện trạng một chút để lệnh coverage báo lỗi khi bị tụt.
5. **CI:** thêm workflow riêng chạy test và coverage trên pull request, có PostgreSQL service container. Không sửa workflow deploy.
6. **Gemini giả:** test không gọi Gemini thật; thay bằng bản giả có kiểm soát. Vẫn nên có một lần test tay với khóa thật trước khi deploy.
7. **Mỗi lỗi đã sửa kèm một test tái hiện** (ví dụ lỗi PDF cắt chữ tiếng Việt).
8. **File `*.integration.spec.ts`:** Claude được sửa và đưa vào zip (quy định từ 29/12/2026).

## 3. Thứ tự ưu tiên theo rủi ro

1. Xác thực, phiên đăng nhập, phân quyền (admin, ops, người dùng, chưa đăng nhập).
2. Dữ liệu báo cáo: lưu, đọc, xuất, xóa, dọn dữ liệu mồ côi.
3. AI kiểm tra minh chứng: hạn mức theo ngày và theo IP, chuyển model, lỗi 429, ghi đè của quản trị.
4. Migration chạy từ đầu và chạy lại không lỗi.
5. Tạo báo cáo PDF và Word, dịch vi/en/fr/zh.

## 4. Các giai đoạn

| GĐ | Nội dung | Đầu ra |
|---|---|---|
| 1 | Cài công cụ, thêm script, đo hiện trạng. Không viết test mới. | Bảng coverage từng package, danh sách file đang 0%, đề xuất thứ tự cho GĐ 2 đến 4 |
| 2 | `packages/shared` | Test mới, coverage shared đạt mục tiêu |
| 3 | `apps/api`: unit và integration | Test service theo mục 3, sửa file integration nếu cần |
| 4 | `apps/web`: logic thuần, server actions, tạo báo cáo | Test logic, không test component |
| 5 | Ngưỡng tối thiểu và workflow CI trên pull request | Cấu hình ngưỡng, workflow mới (chỉ thêm khi Bình đồng ý) |

Mỗi giai đoạn giao đủ 5 phần theo `quy-trinh-lam-viec.md` mục 10. Giai đoạn 1 cần `pnpm install`.

## 5. Lệnh tham chiếu

- shared: `pnpm --filter @esg/shared test`
- api unit: `pnpm --filter api test`
- api integration (PowerShell): `$env:TEST_DATABASE_URL = "postgres://esg:esg@localhost:5432/postgres"` rồi `pnpm --filter api test:integration`
- web: `pnpm --filter web test`
- i18n: `cd apps\web; pnpm exec tsx scripts/i18n/sync.ts --check`
- type check web: `cd apps\web; pnpm exec tsc --noEmit`

## 6. Kết quả giai đoạn

(Điền sau mỗi giai đoạn: số đo coverage, danh sách loại trừ và lý do, ngưỡng đã đặt.)
