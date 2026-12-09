# Hướng dẫn triển khai lên máy chủ (GĐ 10)

Dành cho người triển khai lần đầu. Làm lần lượt từ bước 1. Mọi lệnh chạy ở PowerShell trên máy của bạn trừ khi ghi rõ "trên máy chủ".

Chọn đã chốt: Cloud Server của PA Việt Nam (Ubuntu 24.04 LTS, 2 vCPU, 4 GB RAM, 80 GB SSD), DNS giữ ở PA Việt Nam, sao lưu ngoài máy lên Cloudflare R2, email gửi từ tên miền chính qua Brevo.

Thay các giá trị viết hoa trong ngoặc: `<IP>` là địa chỉ IP máy chủ, `<TEN-MIEN>` là tên miền của website (ví dụ `abc.vn`).

## Bước 1. Tạo máy chủ ở PA Việt Nam

Tạo Cloud Server Ubuntu 24.04 LTS, 2 vCPU, 4 GB RAM, 80 GB SSD. Ghi lại IP và mật khẩu `root` PA gửi. Kiểm tra vào được máy:

```powershell
ssh root@<IP>
```

Gõ `exit` để thoát.

## Bước 2. Trỏ tên miền về máy chủ

Trong trang quản lý DNS của PA Việt Nam, thêm hai bản ghi:

| Loại | Tên | Giá trị |
| --- | --- | --- |
| A | `@` | `<IP>` |
| A | `www` | `<IP>` |

Đừng đổi bản ghi A khi website cũ vẫn đang chạy trên tên miền này và bạn chưa sẵn sàng chuyển. Nếu muốn thử trước, dùng tên miền phụ (ví dụ `thu` thay cho `@`) và đặt `DOMAIN` ở bước 5 là `thu.<TEN-MIEN>`.

## Bước 3. Cài Docker và tường lửa trên máy chủ

```powershell
scp -r D:\workspace\esg-website\deploy root@<IP>:/tmp/deploy
ssh root@<IP> "sed -i 's/\r$//' /tmp/deploy/scripts/*.sh /tmp/deploy/backup/scripts/*.sh && bash /tmp/deploy/scripts/setup-server.sh && rm -rf /opt/esg/deploy && mv /tmp/deploy /opt/esg/deploy"
```

Lệnh này cài Docker, mở cổng 22, 80, 443 và tạo thư mục `/opt/esg/deploy`.

## Bước 4. Tạo khóa cho GitHub được phép triển khai

Trên máy bạn:

```powershell
ssh-keygen -t ed25519 -f D:\esg-deploy-key -N '""' -C esg-deploy
type D:\esg-deploy-key.pub | ssh root@<IP> "cat >> ~/.ssh/authorized_keys"
ssh-keyscan -H <IP>
```

Giữ lại: nội dung file `D:\esg-deploy-key` (khóa riêng, không đưa cho ai) và kết quả của `ssh-keyscan`.

## Bước 5. Điền cấu hình trên máy chủ

Vào máy chủ và tạo bốn file từ bản mẫu:

```powershell
ssh root@<IP>
```

Trên máy chủ:

```bash
cd /opt/esg/deploy
cp .env.example .env
cp api.env.example api.env
cp web.env.example web.env
cp backup.env.example backup.env
chmod 600 .env api.env web.env backup.env
openssl rand -hex 24
openssl rand -hex 32
```

Hai lệnh `openssl` in ra hai chuỗi: chuỗi thứ nhất dùng cho `POSTGRES_PASSWORD`, chuỗi thứ hai dùng cho `SESSION_SECRET`. Mở từng file bằng `nano` để điền (Ctrl+O lưu, Enter, Ctrl+X thoát):

- `nano .env`: `DOMAIN=<TEN-MIEN>`, `GHCR_OWNER=` tên tài khoản hoặc tổ chức GitHub chứa repo (viết thường), `POSTGRES_PASSWORD=` chuỗi thứ nhất.
- `nano api.env`: `SESSION_SECRET=` chuỗi thứ hai; thay `TEN-MIEN-CUA-BAN` bằng `<TEN-MIEN>` ở `PUBLIC_BASE_URL` và `MAIL_FROM`; `ADMIN_BOOTSTRAP_EMAIL` và `ADMIN_BOOTSTRAP_PASSWORD` (tối thiểu 12 ký tự) là tài khoản quản trị đầu tiên; `ADMIN_NOTIFY_EMAIL` là email nhận thư báo yêu cầu mới; `GEMINI_API_KEY` nếu dùng dịch máy; `MAIL_API_KEY` điền ở bước 6.
- `nano web.env`: giữ nguyên.
- `nano backup.env`: điền ở bước 7.

Sau khi quản trị đầu tiên đã đăng nhập được, xóa dòng `ADMIN_BOOTSTRAP_PASSWORD` khỏi `api.env`.

## Bước 6. Email gửi đi qua Brevo

1. Đăng nhập Brevo, vào **Senders, Domains & Dedicated IPs → Domains**, thêm tên miền `<TEN-MIEN>`.
2. Brevo hiển thị các bản ghi cần thêm (DKIM, mã xác thực Brevo). Thêm đúng các bản ghi đó trong DNS của PA Việt Nam.
3. Thêm bản ghi SPF và DMARC nếu tên miền chưa có. Nếu đã có bản ghi SPF, chỉ bổ sung `include:spf.brevo.com`, không tạo bản ghi SPF thứ hai:

| Loại | Tên | Giá trị |
| --- | --- | --- |
| TXT | `@` | `v=spf1 include:spf.brevo.com ~all` |
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:<email-nhận-báo-cáo>` |

4. Bấm **Authenticate** trong Brevo, chờ báo xác thực thành công (có thể mất vài giờ).
5. Tạo người gửi `no-reply@<TEN-MIEN>` (**Senders**), rồi tạo API key (**SMTP & API → API keys**) và dán vào `MAIL_API_KEY` trong `api.env`.

## Bước 7. Sao lưu lên Cloudflare R2

Bước này có thể làm sau. Nếu để trống các dòng `R2_*` và `BACKUP_PASSPHRASE` trong `backup.env`, dịch vụ vẫn sao lưu database mỗi đêm ngay trên máy chủ (giữ 14 bản trong volume `backups`) và in cảnh báo. Bản này chỉ bảo vệ khi dữ liệu bị xóa hoặc hỏng, **không bảo vệ khi mất máy chủ**, nên bật R2 trước khi chuyển tên miền thật. Khi có thông tin R2, điền vào `backup.env` rồi chạy `docker compose -f compose.prod.yaml up -d backup` để bật.

1. Đăng nhập Cloudflare, vào **R2 Object Storage**, tạo bucket tên `esg-backup`. Gói miễn phí gồm 10 GB lưu trữ mỗi tháng; vượt thì tính $0,015 mỗi GB mỗi tháng. R2 không cần chuyển DNS sang Cloudflare.
2. Trong R2 chọn **Manage API tokens**, tạo token quyền **Object Read & Write**, giới hạn cho bucket `esg-backup`. Ghi lại Access Key ID, Secret Access Key. Account ID hiện ở trang R2.
3. Chọn một cụm mật khẩu dài làm `BACKUP_PASSPHRASE`. Bản sao lưu được mã hóa bằng cụm này; **mất nó thì không giải mã được bản sao lưu**. Lưu ở ít nhất hai nơi ngoài máy chủ (ví dụ trình quản lý mật khẩu và một bản in cất kỹ).
4. Trên máy chủ, `nano backup.env` và điền `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=esg-backup`, `BACKUP_PASSPHRASE`. Để nhận email cảnh báo khi sao lưu lỗi: `BREVO_API_KEY` (cùng khóa ở bước 6), `ALERT_FROM=no-reply@<TEN-MIEN>`, `ALERT_EMAIL=` email của bạn.

## Bước 8. Cho GitHub triển khai tự động

Trong GitHub, repo của bạn, **Settings → Environments**, tạo environment tên `production`. Trong **Settings → Secrets and variables → Actions**, thêm các secret:

| Tên | Giá trị |
| --- | --- |
| `VPS_HOST` | `<IP>` |
| `VPS_USER` | `root` |
| `VPS_SSH_KEY` | nội dung file `D:\esg-deploy-key` |
| `VPS_KNOWN_HOSTS` | kết quả `ssh-keyscan -H <IP>` ở bước 4 |

Ảnh Docker được lưu ở GitHub (GHCR) dạng riêng tư; không cần thêm gì, quy trình tự đăng nhập khi triển khai.

## Bước 9. Triển khai lần đầu

Commit và đẩy mã lên nhánh `main` (xem phần commit trong tin nhắn bàn giao). Vào tab **Actions** trong GitHub:

1. Quy trình **CI** chạy xong màu xanh (có cả bước dựng ảnh Docker).
2. Quy trình **Deploy** tự chạy sau đó: dựng ảnh, đẩy lên GHCR, đăng nhập máy chủ, chạy `deploy.sh`.

Nếu Deploy không tự chạy, bấm **Run workflow** ở quy trình Deploy. Lần đầu mất khoảng 10 đến 15 phút.

Kiểm tra trên máy chủ:

```powershell
ssh root@<IP> "cd /opt/esg/deploy && docker compose -f compose.prod.yaml ps"
```

Các dịch vụ `db`, `api`, `web`, `caddy`, `backup` phải ở trạng thái chạy, `api` hiện `healthy`. Mở `https://<TEN-MIEN>/api/v1/health` trên trình duyệt: có chữ `ok`.

## Bước 10. Nhập bộ câu hỏi

```powershell
ssh root@<IP> "cd /opt/esg/deploy && docker compose -f compose.prod.yaml exec api node --import tsx src/question-bank/import-cli.ts --file data/question-bank-v0.1.xlsx --version 0.1 --publish"
```

## Bước 11. Chuyển dữ liệu từ Google Sheet

```powershell
scp D:\drive-cu.xlsx root@<IP>:/tmp/drive-cu.xlsx
ssh root@<IP> "cd /opt/esg/deploy && docker compose -f compose.prod.yaml cp /tmp/drive-cu.xlsx api:/tmp/drive-cu.xlsx"
ssh root@<IP> "cd /opt/esg/deploy && docker compose -f compose.prod.yaml exec api node --import tsx src/sheet-migration/migrate-cli.ts --file /tmp/drive-cu.xlsx --download-images --dry-run"
```

Kết quả giống lần chạy thử ở máy bạn. Nếu đúng, chạy thật bằng cùng lệnh nhưng bỏ `--dry-run`. Cảnh báo `JOBS_ENABLED đang bật` là bình thường vì file Sheet của bạn không có lần xuất chưa gắn email.

Trên máy chủ này, nếu chạy lại thì dữ liệu đã nhập được bỏ qua.

## Bước 12. Kiểm tra sau triển khai

1. Mở `https://<TEN-MIEN>`: trang chủ, mục Tin tức và Thành tựu hiện đủ 19 bài và ảnh.
2. Điền thử và xuất một báo cáo ngắn, xác thực email: thư OTP phải về hộp thư chính (không vào thư rác). Nếu vào thư rác, kiểm tra bước 6.
3. Đăng nhập `https://<TEN-MIEN>/quan-tri` bằng tài khoản quản trị đã đặt, xem Doanh nghiệp và Bài viết.
4. Chạy sao lưu thử một lần và xem kết quả:

```powershell
ssh root@<IP> "cd /opt/esg/deploy && docker compose -f compose.prod.yaml exec backup /scripts/backup.sh"
```

Dòng cuối phải là `Sao lưu xong`. Vào R2 xem bucket có thư mục `db` và `files` (tên đã mã hóa).

5. Diễn tập khôi phục (làm ngay lần đầu, rồi mỗi quý một lần):

```powershell
ssh root@<IP> "cd /opt/esg/deploy && bash ./scripts/restore-drill.sh"
```

Hai bảng số dòng (khôi phục thử và đang chạy) phải khớp nhau. Ghi lại thời gian khôi phục.

## Việc hằng ngày

- Mỗi lần đẩy mã lên `main`, CI chạy rồi Deploy tự cập nhật máy chủ.
- Quay lui về bản trước: `ssh root@<IP> "cd /opt/esg/deploy && bash ./scripts/rollback.sh"`.
- Xem nhật ký: `docker compose -f compose.prod.yaml logs --tail 100 api` (đổi `api` thành `web`, `caddy`, `backup`).
- Sao lưu chạy lúc 02:00 giờ Việt Nam hằng đêm. Nếu bản thành công gần nhất quá 36 giờ, dịch vụ `backup` báo `unhealthy` ở `docker compose ps`; nếu sao lưu lỗi, bạn nhận email nếu đã điền `ALERT_EMAIL`.

## Chuyển tên miền thật (cutover)

1. Trước đó 1 ngày: hạ TTL các bản ghi A ở PA xuống thấp nhất.
2. Báo người dùng thời điểm chuyển và việc đăng nhập lại.
3. Đóng băng Google Sheet (chuyển sang chỉ đọc), tải xuống bản `.xlsx` mới nhất, chạy lại bước 11.
4. Đổi bản ghi A của `@` và `www` sang `<IP>`. Caddy tự xin chứng chỉ HTTPS khi DNS đã trỏ đúng.
5. Giữ Sheet và Drive chỉ đọc ít nhất 90 ngày làm đường lui.
