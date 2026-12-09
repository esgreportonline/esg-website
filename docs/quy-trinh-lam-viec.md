# Quy trình làm việc với Bình (đọc đầu tiên khi bắt đầu phiên mới)

Áp dụng cho mọi phiên làm việc về ESGstudio. Bình viết tiếng Việt; trả lời bằng tiếng Việt, giao diện web cũng tiếng Việt (trang quản trị luôn tiếng Việt, trang công khai theo `da-ngon-ngu.md`, mục 9).

## 1. Thứ tự đọc

1. File này.
2. `boi-canh-du-an.md` (bối cảnh, mục 14 là tình trạng bản v2).
3. `backend-roadmap.md`: bảng giai đoạn, mục kết quả giai đoạn gần nhất (hiện là 1.13) và mục việc đã chốt cho giai đoạn kế tiếp (hiện là 1.14).
4. `backend-quyet-dinh-can-chot.md`, `backend-api.md`, `backend-database.md`, `huong-dan-trang-quan-tri.md` khi việc đụng tới.
5. `da-ngon-ngu.md`, mục 9, khi làm tính năng có chữ người dùng nhìn thấy ở trang công khai.

Không đọc hết một lần; đọc 1 đến 3 rồi đọc thêm theo việc.

## 2. Cách làm việc

- Làm theo từng giai đoạn. Trước khi code, nói ngắn gọn giai đoạn này làm gì và đầu ra là gì.
- Xong giai đoạn thì nói giai đoạn kế tiếp làm gì rồi dừng, chờ Bình nói "làm giai đoạn tiếp theo". Không tự làm trước.
- Khi Bình nói "khoan code" hoặc cần quyết định: đề xuất phương án, nêu rõ chỗ thay đổi so với hiện tại, rồi chờ. Không tự quyết thay đổi hành vi của hệ thống (đã có lần tự đổi quy tắc xóa hồ sơ rồi phải sửa lại).
- Chỉ hỏi khi thật sự bị chặn; hỏi tối đa vài câu, mỗi câu kèm đề xuất.
- Chẩn đoán nguyên nhân gốc trước khi sửa. Với lỗi, viết test tái hiện trước rồi mới sửa.
- Sửa tối thiểu, giữ cấu trúc code hiện có, không đổi ngoài yêu cầu.

## 3. Quy tắc code

- TypeScript nghiêm ngặt, không `any`; dữ liệu ngoài qua Zod; kiểu và schema dùng chung ở `@esg/shared`.
- **Không viết comment trong code.**
- Trả file đầy đủ, không đoạn rời.
- Mọi dữ liệu có lưu trữ phải có cách dọn dữ liệu mồ côi (xóa khi chủ sở hữu bị xóa hoặc đổi), làm ngay, không chờ nhắc.
- Giai đoạn backend (GĐ 1 đến 7.6) không sửa `apps/web`, trừ giai đoạn có ghi rõ là đổi giao diện quản trị. Từ GĐ 8 sửa `apps/web`, hành vi trang công khai phải giữ nguyên trừ chỗ đã chốt.
- Test tích hợp dùng PostgreSQL thật, không giả lập database.

## 4. Mỗi giai đoạn phải trả về đủ 4 phần

**(a) File nén các file thay đổi** (đúng đường dẫn trong repo, không kèm `node_modules`, `.next`, `.env`, `dist`), tên dạng `esg-gdXX-<mô-tả-ngắn>.zip`, kèm lệnh giải nén chạy ở thư mục gốc repo:

```powershell
Expand-Archive -Path "D:\<tên>.zip" -DestinationPath . -Force
```

Trước khi gửi: kiểm tra zip bằng cách giải nén lên bản sao sạch rồi so từng file.

**(b) Các bước chạy chi tiết.** Nói rõ có hay không: biến môi trường mới (ghi biến nào vào `apps/api/.env` hoặc `apps/web/.env.local`, kèm lệnh thêm, và cập nhật `.env.example` cùng README), migration mới (`pnpm db:migrate`), thư viện mới (`pnpm install`).

**(c) Danh sách test cần chạy**, gồm test tự động với số kết quả mong đợi, test API bằng lệnh, và test trên giao diện từng bước.

**(d) Commit message tiếng Anh theo Conventional Commits** (`type(scope): subject`, có phần thân), kết thúc bằng hai dòng:

```
Co-Authored-By: Claude <tên model> <noreply@anthropic.com>
Claude-Session: <đường dẫn phiên hiện tại>
```

Hai dòng này lấy đúng theo chỉ dẫn attribution của phiên đang chạy (tên model và đường dẫn phiên khác nhau mỗi phiên). Dạng lệnh PowerShell đã dùng:

```powershell
git add apps packages docs
git commit -m "feat(scope): subject" -m "Body." -m "Co-Authored-By: Claude <tên model> <noreply@anthropic.com>`nClaude-Session: <đường dẫn>"
```

Phần thân không chứa dấu nháy kép.

Ngoài 4 phần: cập nhật tài liệu trong `docs/` (kèm mục "Kết quả giai đoạn" ở `backend-roadmap.md`) và đồng bộ lên Project (xem mục 6); nêu rõ chỗ nào Claude chưa chạy thử trên Windows.

## 5. Quy tắc lệnh PowerShell

Bình chạy PowerShell 5.1 trên Windows, thư mục `D:\workspace\esg-website`.

- Mọi lệnh copy-paste là chạy được, giá trị thật, không mô tả chung chung như "gọi POST X multipart".
- Curl với JSON: ghi JSON ra file rồi gửi `--data-binary "@file"`, vì chuỗi có dấu cách bị lỗi ở PowerShell 5.1. Dùng `curl.exe -sS -i` (không dùng `-s` đơn, vì ẩn lỗi).
- Lệnh cần người dùng nhập (như `Read-Host`) phải tách khỏi khối lệnh chạy sau nó.
- Lệnh test tích hợp luôn kèm `$env:TEST_DATABASE_URL = "postgres://esg:esg@localhost:5432/postgres"`.
- Dev: `pnpm db:up`, `pnpm dev:api`, `pnpm dev`. Với `MAIL_PROVIDER=console` mã OTP in trong cửa sổ `pnpm dev:api`.

## 6. Tài liệu và Project

- Tài liệu nằm ở `docs/` trong repo và được đồng bộ lên Project "esg website" (đường dẫn `claude/<tên file>.md`). Sửa file trong repo trước, rồi ghi toàn bộ nội dung lên Project bằng cùng tên. Nếu công cụ từ chối vì chưa đọc bản trên Project, đọc bản đó rồi ghi lại.
- Tài liệu phải khớp mã: mỗi giai đoạn rà `backend-api.md`, `backend-database.md`, `huong-dan-trang-quan-tri.md`, `backend-roadmap.md`, `backend-quyet-dinh-can-chot.md` khi có đổi liên quan.
- Thời hạn dữ liệu (7 ngày, 12 tháng...) chỉ sửa ở `packages/shared/src/retention.ts`, rồi rà `huong-dan-trang-quan-tri.md`, mục 7.

## 7. Môi trường kiểm thử của Claude

- Claude làm trên bản sao cloud (Linux), không phải repo Git có remote, không truy cập được Google; Bình tự commit và push.
- Phiên mới cần Bình gửi **file nén toàn bộ repo** (không kèm `node_modules`, `.next`, `.env`, `dist`, `storage`). Claude giải nén, chạy `pnpm install`, `git init` và commit một mốc ban đầu để so sánh khi đóng gói.
- Kiểm thử đã dùng: typecheck, lint (web có 6 cảnh báo cũ, 0 lỗi), test đơn vị, test tích hợp trên PostgreSQL 18, build web, trình duyệt tự động.
- Lệnh PowerShell cho Windows Claude không chạy được; chỉ thử cùng yêu cầu bằng curl trên Linux và nói rõ.
- Mỗi lần chạy lại test tích hợp mất khoảng 3 phút.

## 8. Việc đang chờ (cập nhật 02/12/2026)

- Đã xong: GĐ 1 đến 7.6. Kế tiếp: **GĐ 8** (phạm vi ở `backend-roadmap.md`, mục 1.13 và 1.14).
- Chưa làm, đã ghi để sau: AI đánh giá minh chứng, quét virus tệp, chấm điểm, xóa tài khoản theo yêu cầu, 2FA quản trị, thông báo trên website về việc giữ thông tin liên hệ (làm cùng phần chính sách), xem logo doanh nghiệp ở trang quản trị, sửa mẫu báo cáo từ trang quản trị.
- Bình chưa báo kết quả chạy thử GĐ 7.6 trên giao diện (bước 3 đến 6 trong danh sách test).
