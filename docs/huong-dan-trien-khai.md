# Hướng dẫn triển khai lên máy chủ (GĐ 10)

Dành cho người triển khai lần đầu. Làm lần lượt từ bước 1. Lệnh chạy ở cmd hoặc PowerShell trên máy của bạn trừ khi ghi rõ "trên máy chủ".

Chọn đã chốt: Cloud Server của PA Việt Nam (2 vCPU, 4 GB RAM, 80 GB SSD; máy thực tế PA cấp chạy Ubuntu 22.04 LTS), DNS giữ ở PA Việt Nam, sao lưu ngoài máy lên Cloudflare R2 (làm sau, xem bước 7), email gửi từ tên miền chính qua Brevo.

Hướng dẫn này đã được làm thật ngày 09/12/2026 với tên miền `esgreportonline.com`. Những chỗ khác với dự kiến ban đầu được ghi rõ, quan trọng nhất là **SSH phải dùng cổng 2222** (bước 3b).

Thay các giá trị viết hoa trong ngoặc: `<IP>` là địa chỉ IP máy chủ, `<TEN-MIEN>` là tên miền của website (ví dụ `abc.vn`). Khóa SSH dùng cho GitHub lưu ở `D:\esg-deploy-key`.

## Bước 1. Tạo máy chủ ở PA Việt Nam

Tạo Cloud Server Ubuntu LTS (22.04 hoặc 24.04), 2 vCPU, 4 GB RAM, 80 GB SSD. Ghi lại IP và mật khẩu `root` PA gửi. Kiểm tra vào được máy:

```powershell
ssh root@<IP>
```

Gõ `exit` để thoát. Hướng dẫn đã được kiểm chứng trên Ubuntu 22.04; chưa kiểm chứng trên 24.04 (đặc biệt bước 3b, vì 24.04 chạy SSH theo `ssh.socket`).

## Bước 2. Trỏ tên miền về máy chủ

**Không làm bước này trước ngày chuyển thật** nếu website cũ vẫn chạy trên tên miền. Việc đổi DNS nằm ở phần "Chuyển tên miền thật" cuối tài liệu. Muốn thử trước, dùng tên miền phụ (ví dụ `thu.<TEN-MIEN>`) và đặt `DOMAIN` ở bước 5 là `thu.<TEN-MIEN>`.

## Bước 3. Cài Docker và tường lửa trên máy chủ

Lần đầu vào bằng mật khẩu `root`, cổng 22:

```powershell
scp -r D:\workspace\esg-website\deploy root@<IP>:/tmp/deploy
ssh root@<IP> "sed -i 's/\r$//' /tmp/deploy/scripts/*.sh /tmp/deploy/backup/scripts/*.sh && bash /tmp/deploy/scripts/setup-server.sh && rm -rf /opt/esg/deploy && mv /tmp/deploy /opt/esg/deploy"
```

Lệnh này cài Docker, mở cổng 22, 80, 443 và tạo thư mục `/opt/esg/deploy`.

### Bước 3b. Mở cổng SSH 2222 (bắt buộc với PA Việt Nam)

PA Việt Nam (hoặc mạng của họ) **chặn cổng 22 từ nước ngoài**: bạn ở Việt Nam vào được, nhưng GitHub Actions (đặt ở nước ngoài) bị `Connection timed out`, nên Deploy không SSH vào được. Cổng 80, 443 và 2222 từ nước ngoài vẫn thông. Cách xử lý: cho `sshd` nghe thêm cổng 2222. Trên máy chủ:

```bash
cp /etc/ssh/sshd_config /etc/ssh/sshd_config.bak
sed -i '1i Port 22\nPort 2222' /etc/ssh/sshd_config
ufw allow 2222/tcp
sshd -t && systemctl restart ssh
ss -tlnp | grep sshd
```

`sshd -t` không được in lỗi; lệnh cuối phải thấy `sshd` nghe ở cả `:22` và `:2222`. Giữ nguyên cửa sổ SSH cũ cho tới khi thử xong. Mở cửa sổ khác thử:

```powershell
ssh -p 2222 root@<IP> "echo ok"
```

In `ok` là xong. Từ đây mọi lệnh SSH dùng `-p 2222` và `scp` dùng `-P 2222` (viết hoa). Muốn chắc cổng thông từ nước ngoài, vào https://check-host.net/check-tcp, nhập `<IP>:2222`, các điểm ngoài Việt Nam phải báo `Connected`. Nếu `sshd -t` báo lỗi thì không restart; khôi phục bằng `cp /etc/ssh/sshd_config.bak /etc/ssh/sshd_config`.

## Bước 4. Tạo khóa cho GitHub được phép triển khai

Trên máy bạn (cmd; trong PowerShell thay `-N ""` bằng `-N '""'`):

```powershell
ssh-keygen -t ed25519 -f D:\esg-deploy-key -N "" -C esg-deploy
type D:\esg-deploy-key.pub | ssh -p 2222 root@<IP> "cat >> ~/.ssh/authorized_keys"
ssh -i D:\esg-deploy-key -p 2222 root@<IP> "echo ok"
```

Lệnh cuối phải in `ok` mà không hỏi mật khẩu. Giữ lại nội dung file `D:\esg-deploy-key` (khóa riêng, không đưa cho ai). Rồi lấy khóa máy chủ **trên máy chủ** (`ssh-keyscan` của Windows lỗi `unsupported KEX method`):

```bash
ssh-keyscan -p 2222 <IP>
```

Copy tất cả dòng không bắt đầu bằng `#`, dạng `[<IP>]:2222 ssh-rsa AAAA...`. Máy PA chỉ có khóa RSA (không có ed25519), nên đừng thêm `-t ed25519`, nếu không sẽ không ra dòng nào.

## Bước 5. Điền cấu hình trên máy chủ

Vào máy chủ và tạo bốn file từ bản mẫu:

```powershell
ssh -i D:\esg-deploy-key -p 2222 root@<IP>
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
- `nano api.env`: `SESSION_SECRET=` chuỗi thứ hai; `PUBLIC_BASE_URL=https://<TEN-MIEN>` (bản không `www`, vì Caddy chuyển `www` về bản không `www`); `MAIL_FROM=no-reply@<TEN-MIEN>`; `ADMIN_BOOTSTRAP_EMAIL` và `ADMIN_BOOTSTRAP_PASSWORD` (tối thiểu 12 ký tự) là tài khoản quản trị đầu tiên; `ADMIN_NOTIFY_EMAIL` là email nhận thư báo yêu cầu mới; `GEMINI_API_KEY` nếu dùng dịch máy; `MAIL_API_KEY` điền ở bước 6.
- `nano web.env`: giữ nguyên.
- `nano backup.env`: điền ở bước 7.

Kiểm tra các biến bắt buộc đã có giá trị (không in ra giá trị; mỗi dòng phải ra `1`):

```bash
for k in POSTGRES_PASSWORD SESSION_SECRET ADMIN_BOOTSTRAP_EMAIL ADMIN_BOOTSTRAP_PASSWORD ADMIN_NOTIFY_EMAIL MAIL_API_KEY; do printf '%s: ' $k; grep -h "^$k=." .env api.env 2>/dev/null | wc -l; done
```

Sau khi quản trị đầu tiên đã đăng nhập được, xóa dòng `ADMIN_BOOTSTRAP_PASSWORD` khỏi `api.env`.

## Bước 6. Email gửi đi qua Brevo

1. Đăng nhập Brevo, vào **Settings → Senders, domains, IPs → Domains**, thêm tên miền `<TEN-MIEN>`.
2. Brevo hiển thị các bản ghi cần thêm (mã xác thực Brevo, hai CNAME DKIM `brevo1._domainkey` và `brevo2._domainkey`, DMARC). Thêm đúng các bản ghi đó trong DNS của PA Việt Nam.
3. Bản ghi SPF là tùy chọn: Brevo chấp nhận khi đã có DKIM và DMARC. Nếu muốn thêm, chỉ bổ sung `include:spf.brevo.com` vào bản ghi SPF sẵn có, không tạo bản ghi SPF thứ hai. Bản ghi `_dmarc`: `v=DMARC1; p=none; rua=mailto:<email-nhận-báo-cáo>`.
4. Bấm **Authenticate** trong Brevo, chờ báo `Authenticated` (có thể mất vài giờ).
5. Vào **Senders**, tạo người gửi `no-reply@<TEN-MIEN>` (xác thực xong thì dùng được ngay). **Không dùng người gửi Gmail** (DKIM mặc định, bị cảnh báo "Freemail domain is not recommended", dễ vào thư rác); xóa người gửi Gmail nếu có.
6. Vào **SMTP & API → API keys**, tạo khóa (ví dụ tên `esg-production`), copy ngay (chỉ hiện một lần), dán vào `MAIL_API_KEY` trong `api.env`. **Không bấm "Activate for API keys"**: nút đó bật giới hạn theo IP, nếu chưa khai báo IP máy chủ ở **Security → Authorized IPs** thì thư sẽ bị Brevo chặn.

## Bước 7. Sao lưu lên Cloudflare R2

**Trạng thái (09/12/2026): chưa bật**, vì công ty chưa có tài khoản Cloudflare. Nếu để trống các dòng `R2_*` và `BACKUP_PASSPHRASE` trong `backup.env`, dịch vụ vẫn sao lưu database mỗi đêm ngay trên máy chủ (giữ 14 bản trong volume `backups`) và in cảnh báo. Bản này chỉ bảo vệ khi dữ liệu bị xóa hoặc hỏng, **không bảo vệ khi mất máy chủ**, nên bật R2 càng sớm càng tốt. Khi có thông tin R2, điền vào `backup.env` rồi chạy `docker compose -f compose.prod.yaml up -d backup` để bật.

1. Đăng nhập Cloudflare, vào **R2 Object Storage**, tạo bucket tên `esg-backup`. Gói miễn phí gồm 10 GB lưu trữ mỗi tháng; vượt thì tính $0,015 mỗi GB mỗi tháng. R2 không cần chuyển DNS sang Cloudflare.
2. Trong R2 chọn **Manage API tokens**, tạo token quyền **Object Read & Write**, giới hạn cho bucket `esg-backup`. Ghi lại Access Key ID, Secret Access Key. Account ID hiện ở trang R2.
3. Chọn một cụm mật khẩu dài làm `BACKUP_PASSPHRASE`. Bản sao lưu được mã hóa bằng cụm này; **mất nó thì không giải mã được bản sao lưu**. Lưu ở ít nhất hai nơi ngoài máy chủ (ví dụ trình quản lý mật khẩu và một bản in cất kỹ).
4. Trên máy chủ, `nano backup.env` và điền `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=esg-backup`, `BACKUP_PASSPHRASE`. Để nhận email cảnh báo khi sao lưu lỗi: `BREVO_API_KEY` (cùng khóa ở bước 6), `ALERT_FROM=no-reply@<TEN-MIEN>`, `ALERT_EMAIL=` email của bạn.

## Bước 8. Cho GitHub triển khai tự động

Trong GitHub, repo của bạn, **Settings → Environments**, tạo environment tên `production`. Trong chính environment đó, mục **Environment secrets**, thêm các secret:

| Tên | Giá trị |
| --- | --- |
| `VPS_HOST` | `<IP>` |
| `VPS_USER` | `root` |
| `VPS_PORT` | `2222` |
| `VPS_SSH_KEY` | toàn bộ nội dung file `D:\esg-deploy-key` (lấy bằng `type D:\esg-deploy-key`, gồm cả dòng `BEGIN` và `END`) |
| `VPS_KNOWN_HOSTS` | các dòng `[<IP>]:2222 ssh-rsa ...` lấy ở bước 4 |

`VPS_KNOWN_HOSTS` phải ở dạng có cổng (`[<IP>]:2222 ...`); dạng không có cổng chỉ khớp khi SSH dùng cổng 22. Ảnh Docker được lưu ở GitHub (GHCR) dạng riêng tư; không cần thêm gì, quy trình tự đăng nhập GHCR trên máy chủ khi triển khai.

## Bước 9. Triển khai lần đầu

1. Đưa mã lên nhánh `main`. Nếu mã còn ở nhánh khác, merge vào `main` ở máy bạn (sửa xung đột trong VS Code nếu có), kiểm tra `pnpm install --frozen-lockfile` và `pnpm -r build` chạy được, rồi `git push origin main`. Nếu `pnpm -r build` báo lỗi TypeScript ở `.next/dev/types/validator.ts` về các route `src/app/api/...` không còn tồn tại, đó là cache cũ: xóa thư mục `apps\web\.next` rồi build lại.
2. Vào tab **Actions** trong GitHub: quy trình **CI** chạy xong màu xanh (có cả bước dựng ảnh Docker), sau đó **Deploy** tự chạy: dựng ảnh, đẩy lên GHCR, đăng nhập máy chủ, chạy `deploy.sh`. Lần đầu mất khoảng 10 phút.
3. Nếu Deploy không tự chạy, bấm **Run workflow** ở quy trình Deploy. Nếu job "Deploy to server" lỗi, bấm **Re-run jobs → Re-run failed jobs** sau khi sửa (ảnh đã dựng được dùng lại).

Kiểm tra trên máy chủ:

```powershell
ssh -i D:\esg-deploy-key -p 2222 root@<IP>
```

```bash
cd /opt/esg/deploy
docker compose -f compose.prod.yaml ps
docker compose -f compose.prod.yaml exec -T api node -e "fetch('http://localhost:3001/api/v1/health').then(r=>r.text()).then(console.log)"
```

Các dịch vụ `db`, `api`, `web`, `caddy`, `backup` phải chạy, `api` và `db` hiện `healthy`; lệnh thứ hai in `{"status":"ok","database":"up",...}`. Khi DNS đã trỏ, mở `https://<TEN-MIEN>/api/v1/health` cũng phải thấy `ok`.

## Bước 10. Nhập bộ câu hỏi

Trên máy chủ, trong `/opt/esg/deploy`:

```bash
docker compose -f compose.prod.yaml exec api node --import tsx src/question-bank/import-cli.ts --file data/question-bank-v0.1.xlsx --version 0.1 --publish
```

Kết quả mong đợi (09/12/2026): phiên bản 0.1 đã xuất bản, 175 câu, 40 nhóm, 173 câu đã duyệt, 2 câu chờ duyệt. Ba cảnh báo (`OTH-001` xếp vào nhóm G, `C-045` và `ICT-002` chờ duyệt nên không hiển thị) là đúng dữ liệu của file.

## Bước 11. Chuyển dữ liệu từ Google Sheet

Trên máy bạn, chép file lên máy chủ (`scp` dùng `-P` viết hoa):

```powershell
scp -i D:\esg-deploy-key -P 2222 D:\drive-cu.xlsx root@<IP>:/tmp/drive-cu.xlsx
```

Trên máy chủ:

```bash
cd /opt/esg/deploy
docker compose -f compose.prod.yaml cp /tmp/drive-cu.xlsx api:/tmp/drive-cu.xlsx
docker compose -f compose.prod.yaml exec api node --import tsx src/sheet-migration/migrate-cli.ts --file /tmp/drive-cu.xlsx --download-images --dry-run
```

Chạy thử không ghi gì; kết quả phải giống lần chạy ở máy bạn. Nếu đúng, chạy thật bằng cùng lệnh nhưng bỏ `--dry-run`. Kết quả thực tế (09/12/2026): 6 khách, 19 bài, 4 số liệu, 1241 bản dịch, 20 tệp ảnh đã lưu (khoảng 4,5 MB). Dòng "Tệp sẽ lưu: 0" khi chạy thử là bình thường vì chế độ thử không tải ảnh. Cảnh báo `JOBS_ENABLED đang bật` là bình thường khi file Sheet không có lần xuất chưa gắn email. Cảnh báo "cột không được chuyển" (cột chăm sóc khách, tiến độ) là các cột chưa có chỗ trong schema.

Xong thì xóa file dữ liệu khách khỏi máy chủ:

```bash
rm /tmp/drive-cu.xlsx
docker compose -f compose.prod.yaml exec -T api rm -f /tmp/drive-cu.xlsx
```

Trên máy chủ này, nếu chạy lại thì khách và báo cáo đã nhập được bỏ qua. Bài viết thì không nhập chồng được lên bài đã có: muốn nhập lại từ file mới phải xóa các bài chuyển từ Sheet trước.

## Bước 12. Kiểm tra sau triển khai

1. Mở `https://<TEN-MIEN>`: trang chủ, mục Tin tức và Thành tựu hiện đủ 19 bài và ảnh. Mở `https://www.<TEN-MIEN>`: phải tự chuyển về bản không `www`.
2. Điền thử và xuất một báo cáo ngắn, xác thực email: thư OTP phải về hộp thư chính (không vào thư rác). Nếu vào thư rác, kiểm tra bước 6.
3. Đăng nhập `https://<TEN-MIEN>/quan-tri` bằng tài khoản quản trị đã đặt, xem Doanh nghiệp và Bài viết.
4. Chạy sao lưu thử một lần và xem kết quả (trên máy chủ):

```bash
docker compose -f compose.prod.yaml exec backup /scripts/backup.sh
```

Dòng cuối phải là `Sao lưu xong`. Khi đã bật R2, vào R2 xem bucket có thư mục `db` và `files` (tên đã mã hóa).

5. Diễn tập khôi phục (làm ngay lần đầu, rồi mỗi quý một lần), trên máy chủ:

```bash
bash ./scripts/restore-drill.sh
```

Hai bảng số dòng (khôi phục thử và đang chạy) phải khớp nhau. Ghi lại thời gian khôi phục.

## Việc hằng ngày

- **Tự triển khai:** mỗi lần merge hoặc đẩy mã lên `main` (kể cả merge Pull Request), CI chạy; khi CI xanh, Deploy tự dựng ảnh, đẩy GHCR và cập nhật máy chủ, không cần làm thêm gì. Migration database chạy tự động khi `api` khởi động. Pull Request và các nhánh khác chỉ chạy CI, không triển khai. Muốn triển khai tay: **Actions → Deploy → Run workflow**. Nếu CI đỏ thì Deploy không chạy.
- Quay lui về bản trước (trên máy chủ, trong `/opt/esg/deploy`): `bash ./scripts/rollback.sh`.
- Xem nhật ký: `docker compose -f compose.prod.yaml logs --tail 100 api` (đổi `api` thành `web`, `caddy`, `backup`).
- Sao lưu chạy lúc 02:00 giờ Việt Nam hằng đêm. Nếu bản thành công gần nhất quá 36 giờ, dịch vụ `backup` báo `unhealthy` ở `docker compose ps`; nếu sao lưu lỗi, bạn nhận email nếu đã điền `ALERT_EMAIL`.

## Chuyển tên miền thật (cutover)

Đã thực hiện ngày 09/12/2026 cho `esgreportonline.com` (từ Vercel sang máy chủ mới, chấp nhận gián đoạn ngắn). Các bản ghi A và CNAME của website đang trỏ về Vercel được đổi như sau; mọi bản ghi khác (Brevo, `_dmarc`, MX, `mail`, `ftp`, `*`, SPF, Google) giữ nguyên:

| Tên | Trước | Sau |
| --- | --- | --- |
| `@` loại A | `216.198.79.1` (Vercel) | `<IP>` |
| `www` | CNAME `a62f05302b50c89d.vercel-dns-017.com.` (Vercel) | xóa CNAME, thêm A `<IP>` |

Các bản ghi có TTL 360 giây nên gián đoạn khoảng vài phút. Quy trình:

1. Trước đó: chắc chắn website cũ không có dữ liệu mới chưa được chuyển (nếu có, xuất lại Sheet và làm lại bước 11), bật R2 nếu được (bước 7), báo người dùng việc đăng nhập lại (phiên cũ không còn hợp lệ).
2. Đổi hai bản ghi như bảng trên, rồi trên máy bạn `ipconfig /flushdns` và `nslookup <TEN-MIEN>`, `nslookup www.<TEN-MIEN>` đều phải ra `<IP>`.
3. Trên máy chủ: `docker compose -f compose.prod.yaml restart caddy`, rồi `docker compose -f compose.prod.yaml logs --tail=40 caddy`: phải thấy đã lấy được chứng chỉ cho cả hai tên. Caddy cần DNS trỏ đúng mới xin được chứng chỉ; trước đó nó thử lại rất thưa, nên cần khởi động lại để thử ngay.
4. Làm bước 12.
5. Giữ Sheet và Drive chỉ đọc ít nhất 90 ngày làm đường lui; giữ nguyên dự án trên Vercel vài ngày.
6. **Quay lui:** đặt lại `@` loại A về `216.198.79.1` và `www` loại CNAME về `a62f05302b50c89d.vercel-dns-017.com.`; trong khoảng 6 phút website cũ chạy lại.

## Sự cố đã gặp khi triển khai và cách xử lý

| Hiện tượng | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| Deploy báo `ssh: connect to host ... port 22: Connection timed out` | PA chặn cổng 22 từ nước ngoài | Bước 3b: dùng cổng 2222 và secret `VPS_PORT` |
| `ssh-keyscan -t ed25519` không ra khóa | Máy PA chỉ có khóa RSA | Chạy `ssh-keyscan -p 2222 <IP>` không chọn loại |
| `ssh-keyscan` trên Windows báo `unsupported KEX method` | Bản OpenSSH Windows không tương thích | Chạy lệnh trên máy chủ |
| Deploy báo lỗi xác thực khóa máy chủ | `VPS_KNOWN_HOSTS` ở dạng không có cổng | Dạng `[<IP>]:2222 ssh-rsa ...` |
| `ssh-keygen -N '""'` tạo khóa có mật khẩu lạ trong cmd | cmd không hiểu nháy đơn | Trong cmd dùng `-N ""` |
| Script tải lên bị `\r` hoặc mất quyền chạy | Windows đổi dòng mới, `scp` mất quyền thực thi | `sed -i 's/\r$//'` và chạy bằng `bash ./scripts/...`; `.gitattributes` ép LF cho `*.sh`, `*.yaml`, `Caddyfile` |
| `pnpm -r build` báo `TS2307` ở `.next/dev/types/validator.ts` | Cache `next dev` cũ nhắc tới route đã xóa | Xóa `apps\web\.next` và build lại |
| Caddy không có chứng chỉ HTTPS dù DNS đã trỏ | Caddy đang chờ thử lại lâu sau các lần xin thất bại | `docker compose -f compose.prod.yaml restart caddy` |
| `rm` trong container hỏi `remove write-protected file?` | Chạy không có `-f` | Dùng `rm -f` và `exec -T` |
