# ESGstudio v2: Triển khai và sao lưu

**Đã làm ở GĐ 10 (cấu hình 05/12/2026, triển khai thật 09/12/2026):** cấu hình nằm ở thư mục `deploy/`, các bước triển khai từng bước ở [huong-dan-trien-khai.md](huong-dan-trien-khai.md). Đã chốt: Cloud Server của PA Việt Nam, DNS giữ ở PA Việt Nam, sao lưu ngoài máy lên Cloudflare R2, email gửi từ tên miền chính qua Brevo. Ngày 09/12/2026 CI dựng được ảnh `api` và `web`, đẩy lên GHCR, Deploy chạy `deploy.sh` thành công, `api` và `db` báo `healthy`, đã nhập bộ câu hỏi 0.1 và dữ liệu Sheet (6 khách, 19 bài, 20 tệp ảnh, 4 số liệu, 1241 bản dịch), và tên miền `esgreportonline.com` đã chuyển từ Vercel sang máy chủ này. **Cổng SSH 22 bị PA chặn từ nước ngoài, nên SSH dùng cổng 2222** (xem mục 4).

## 1. Thành phần chạy trên VPS

| Dịch vụ | Image | Ghi chú |
| --- | --- | --- |
| `caddy` | `caddy:2` | HTTPS tự động, chuyển `/api/v1/*` thẳng về `api`, còn lại về `web` |
| `web` | build từ `apps/web` | Next.js standalone |
| `api` | build từ `apps/api` | NestJS, chạy migration lúc khởi động có khóa |
| `db` | `postgres:18` | Volume riêng, không mở cổng ra ngoài. Từ PG 18 image dùng thư mục dữ liệu theo phiên bản, nên mount volume vào `/var/lib/postgresql` (không phải `/var/lib/postgresql/data`) như `compose.dev.yaml` |
| `backup` | tiện ích `pg_dump` + công cụ đồng bộ | Chạy theo lịch, xem mục 3 |

Volume: `pgdata` (database), `files` (tệp người dùng), `backups` (bản sao tại máy). Chỉ Caddy mở cổng 80/443 cho website; SSH nghe ở cổng 22 và 2222 (tường lửa `ufw` cho phép 22, 80, 443, 2222).

Cấu hình máy chủ: 2 vCPU, 4 GB RAM, 80 GB SSD; máy PA cấp thực tế chạy Ubuntu 22.04 LTS (24.04 chưa kiểm chứng). Tăng dần theo dung lượng tệp minh chứng.

Các file: `deploy/compose.prod.yaml`, `deploy/Caddyfile`, `deploy/Dockerfile.api`, `deploy/Dockerfile.web`, `deploy/backup/` (ảnh sao lưu và script), `deploy/scripts/` (`setup-server.sh`, `deploy.sh`, `rollback.sh`, `restore-drill.sh`), bản mẫu `*.env.example`. Ảnh `api` và `web` mang cả kho mã đã cài đủ thư viện (nặng, nhưng chạy được công cụ nhập bằng `docker compose exec api node --import tsx ...`); có thể thu nhỏ sau bằng `pnpm deploy`.

## 2. Biến môi trường chính

Kiểm tra bằng schema lúc khởi động. Không có biến nào dùng chung với Apps Script cũ.

| Nhóm | Biến |
| --- | --- |
| Cơ bản (đã có từ GĐ 1) | `NODE_ENV`, `PORT` (mặc định 3001), `DATABASE_URL` (bắt buộc), `DATABASE_POOL_MAX` (mặc định 10), `RUN_MIGRATIONS_ON_START` (mặc định `false`; bật ở production để `api` tự migrate có khóa advisory) |
| Database | `DATABASE_URL` |
| Phiên (đã có từ GĐ 2) | `SESSION_SECRET` (tối thiểu 32 ký tự; băm mã OTP, IP, bắt buộc ở production), `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD` (GĐ 5, đặt cùng nhau, mật khẩu tối thiểu 12 ký tự; chỉ dùng tạo quản trị đầu tiên khi bảng `admin_users` còn trống, tạo xong nên xóa mật khẩu khỏi môi trường) |
| Tệp (đã có từ GĐ 4) | `STORAGE_DIR` (mặc định `./storage`; ở production trỏ tới ổ đĩa bền vững và nằm trong kế hoạch sao lưu). Dung lượng tối đa từng loại tệp là hằng số trong mã, không có `MAX_UPLOAD_BYTES` |
| Email (đã có từ GĐ 2) | `MAIL_PROVIDER` (`console` hoặc `brevo`; production bắt buộc `brevo`), `MAIL_API_KEY`, `MAIL_FROM`, `MAIL_FROM_NAME`, `MAIL_DAILY_LIMIT` (mặc định 300); `ADMIN_NOTIFY_EMAIL` (GĐ 5, nhận thư báo có yêu cầu tư vấn/thẩm định mới; bỏ trống thì không gửi) |
| Dịch (đã có từ GĐ 6) | `GEMINI_API_KEY` (tùy chọn; bỏ trống thì không dịch máy, web hiện tiếng Việt hoặc bản chỉnh tay), `GEMINI_MODEL` (mặc định `gemini-3.5-flash-lite`), `TRANSLATION_DAILY_LIMIT` (mặc định 200 lượt gọi/24 giờ, mỗi lượt tối đa 40 câu; `0` là tắt), `GEMINI_API_BASE_URL` (chỉ dùng khi đi qua proxy hoặc để kiểm thử). Image `api` phải mang theo `apps/api/data/glossary.json` |
| AI kiểm tra minh chứng (GĐ 11) | `EVIDENCE_AI_ENABLED` (mặc định `true`), `EVIDENCE_AI_DAILY_LIMIT` (mặc định 200 tệp/24 giờ), `EVIDENCE_AI_USER_DAILY_LIMIT` (mặc định 60); dùng chung `GEMINI_API_KEY`, `GEMINI_MODEL`. Chi tiết `ai-kiem-tra-minh-chung.md` |
| Website | `PUBLIC_BASE_URL` (GĐ 5, mặc định `http://localhost:3000`; dùng dựng liên kết trong thư mời phản hồi và thư báo yêu cầu); `TRUSTED_PROXY` (đã có từ GĐ 2: số lớp proxy tin cậy, Caddy đặt `1`) |
| Việc nền (đã có từ GĐ 2) | `JOBS_ENABLED` (mặc định `true`) |
| `web` (từ GĐ 7) | `API_INTERNAL_URL` (mặc định `http://localhost:3001`; địa chỉ `api` mà Next.js rewrite `/api/v1/*` tới, **đọc lúc build**; trong Docker đặt `http://api:3001` khi build image). `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` không còn dùng |

Ở production để Caddy chuyển `/api/v1/*` thẳng sang `api` thay vì đi qua rewrite của `web`: nhờ vậy `TRUSTED_PROXY=1` lấy đúng IP người dùng cho giới hạn tần suất và nhật ký. Thời gian chờ của proxy cho `/api/v1/admin/*` cần ít nhất 180 giây (dịch và nhập file chạy lâu).

## 3. Sao lưu tự động

| Lớp | Cách làm | Tần suất | Lưu giữ |
| --- | --- | --- | --- |
| Database | `pg_dump` định dạng custom, nén | Hằng đêm | 14 bản hằng ngày, 8 bản hằng tuần, 6 bản hằng tháng |
| Database (tùy chọn) | Lưu WAL để khôi phục theo thời điểm | Liên tục | 7 ngày |
| Tệp người dùng | Đồng bộ thư mục `files` sang kho ngoài máy (rsync/rclone) | Hằng đêm | Tăng dần, không xóa theo sau |
| Ngoài máy | Cloudflare R2 (bucket riêng, mã hóa phía máy bằng `rclone crypt` với `BACKUP_PASSPHRASE`), gói miễn phí 10 GB lưu trữ mỗi tháng | Hằng đêm 02:00 giờ Việt Nam | 14 bản ngày, 8 bản tuần, 6 bản tháng cho database; tệp chỉ thêm, không xóa theo |

Yêu cầu bắt buộc:

- **Diễn tập khôi phục** trên máy sạch ít nhất mỗi quý, ghi lại thời gian; một bản sao lưu chưa từng khôi phục thì chưa tính là có.
- Cảnh báo (email cho quản trị) khi job sao lưu thất bại hoặc bản mới nhất quá 36 giờ.
- Nơi lưu sao lưu ngoài máy: Cloudflare R2 (đã chốt 05/12/2026). Cảnh báo email khi sao lưu lỗi cần `BREVO_API_KEY`, `ALERT_FROM`, `ALERT_EMAIL` trong `backup.env`; dịch vụ `backup` báo `unhealthy` khi bản thành công gần nhất quá 36 giờ. Bản sao lưu cục bộ giữ 14 bản trong volume `backups`. Khi chưa cấu hình R2 (05/12/2026: bạn chưa có tài khoản Cloudflare cho công ty), dịch vụ chỉ sao lưu trên máy chủ và in cảnh báo; phải bật R2 trước cutover.

## 4. CI/CD

Đã làm ở GĐ 10 (`.github/workflows/deploy.yml`): sau khi CI thành công trên `main`, dựng ảnh `esg-api` và `esg-web`, đẩy lên GHCR với tag `sha-<12 ký tự>` và `latest`, SSH vào máy chủ chạy `deploy.sh` (kéo ảnh, `up -d`, chờ `api` khỏe, lưu tag trước vào `.previous-tag`; `rollback.sh` quay lui). Secret (đặt trong environment `production`): `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`, `VPS_PORT`. Thực tế đang dùng `VPS_PORT=2222` vì PA chặn cổng 22 từ nước ngoài (GitHub Actions bị `Connection timed out`), và `VPS_KNOWN_HOSTS` ở dạng `[IP]:2222 ssh-rsa ...` (máy PA chỉ có khóa RSA). Quy trình bắt đầu khi `main` nhận mã (đẩy trực tiếp hoặc merge Pull Request): CI chạy trên `main`, CI xanh thì Deploy tự chạy; Pull Request và nhánh khác chỉ chạy CI; có thể chạy tay Deploy bằng `workflow_dispatch`. Quy trình tự đăng nhập GHCR trên máy chủ bằng `GITHUB_TOKEN`, ảnh để riêng tư. Ý định ban đầu: GitHub Actions: build `@esg/shared` (`pnpm --filter @esg/shared build`, các script của `apps/api` tự gọi), kiểm tra kiểu, lint, kiểm thử → build image → đẩy lên GHCR → SSH vào VPS chạy `docker compose pull && docker compose up -d`. Migration chạy bởi `api` khi khởi động; có khóa advisory để tránh hai instance chạy cùng lúc. Có bước quay lui (`docker compose` giữ tag image trước).

## 5. Tên miền, DNS, Cloudflare

- Tên miền mua ở PA Việt Nam. **Đã chốt (05/12/2026): giữ DNS ở PA Việt Nam**, trỏ bản ghi A về IP máy chủ. Cloudflare chỉ dùng cho R2 (sao lưu), không giữ DNS.
- **Đã chuyển 09/12/2026** cho `esgreportonline.com`: `@` loại A `216.198.79.1` (Vercel) đổi thành `103.1.238.96`; `www` CNAME `a62f05302b50c89d.vercel-dns-017.com.` (Vercel) đổi thành A `103.1.238.96`. Các bản ghi khác (Brevo, `_dmarc`, MX, `mail`, `ftp`, `*`, SPF, Google) giữ nguyên. Đường lui: đặt lại hai giá trị Vercel cũ (TTL 360 giây). Caddy chuyển `www` về tên miền chính, nên `PUBLIC_BASE_URL` là `https://esgreportonline.com`.
- Cloudflare miễn phí cho nhu cầu cơ bản (DNS, proxy, chứng chỉ); đăng ký bằng email, rồi đổi nameserver của tên miền ở PA Việt Nam sang nameserver Cloudflare. Thiết kế hiện tại chạy đúng cả hai cách, chỉ cần cấu hình `TRUSTED_PROXY` để lấy IP thật cho giới hạn tần suất.
- Email gửi đi cần bản ghi SPF, DKIM, DMARC cho tên miền (QĐ-14).

## 6. Danh sách kiểm tra trước cutover

1. Chạy nhập dữ liệu thử và đối chiếu (xem `backend-migration.md`).
2. Khôi phục thử từ sao lưu thành công.
3. Kiểm tra gửi/nhận OTP từ tên miền thật, không vào thư rác. Đã làm: Brevo báo tên miền `Authenticated` (DKIM và DMARC đã có), người gửi `no-reply@esgreportonline.com` đã xác minh, `MAIL_FROM` đã đổi. **Chưa kiểm tra thực tế thư OTP về hộp thư chính.** Không bấm "Activate for API keys" ở Brevo (giới hạn theo IP sẽ chặn thư nếu chưa khai báo IP máy chủ).
4. Kiểm thử tải: nhiều người cùng điền và xuất báo cáo.
5. Đã thông báo thời điểm chuyển và việc đăng nhập lại.
6. Sheet/Drive đã chuyển sang chỉ đọc và đã có bản sao nguyên trạng.
