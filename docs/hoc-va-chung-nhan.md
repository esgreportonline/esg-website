# Học và Chứng nhận ESG cho cá nhân: thiết kế (GĐ L0)

Ngày 13/12/2026, cập nhật 16/12/2026. Trạng thái: **giai đoạn A, B, C và D đều đã làm** (nội dung, thi, cấp Level 1; thực hành và cấp Level 2 đến 5; soạn nội dung trên web). Tài liệu này thay thế phần "dành cho dev" của `ESG_Elearning_Tich_hop_Web_Cho_Dev.md` (viết ngày 05/12/2026, cho bản Google Sheet và Next.js route handler, đã cũ). Phần yêu cầu tính năng của file đó vẫn đúng và được giữ lại ở đây.

Nguồn nội dung: file `ESG_Report_Online_-_Ngân_hàng_câu_hỏi_cá_nhân_5_Level.xlsx` (200 câu, 40 câu mỗi cấp). Mẫu chứng nhận: `ESG_Report_Online_Digital_Certificate.pdf` (2 trang). Giao diện tham khảo bố cục: trang danh sách khóa học của OpenLearn (chỉ lấy bố cục lưới thẻ, bộ lọc bên trái, huy hiệu cấp; màu sắc và kiểu chữ theo website hiện tại).

## 1. Quyết định đã chốt (13/12/2026)

| Mã | Nội dung |
| --- | --- |
| L-01 | Không dùng Google Sheet. Quản trị viên nhập nội dung bằng **file xlsx đúng mẫu hiện có** qua trang quản trị (chạy thử, bản nháp, xuất bản phiên bản cố định), giống cách nhập bộ câu hỏi ESG |
| L-02 | Ảnh và video tự lưu trên máy chủ (bảng `files`, thư mục tệp của `api`), tải lên ở trang quản trị theo mã học liệu. Video MP4 (H.264/AAC), phát bằng thẻ `video` HTML5 qua đường dẫn yêu cầu đăng nhập, hỗ trợ `Range`. Không dùng dịch vụ video ngoài. Bộ đếm xem do component riêng của website đảm nhiệm |
| L-03 | Làm **Level 1 trước** (tự cấp khi đạt). Level 2 đến 5 hiện "Chờ đánh giá thực hành", chưa cấp chứng nhận |
| L-04 | Câu "Chờ duyệt" chỉ dùng được khi bật `LEARNING_ALLOW_PENDING_CONTENT=true` ở môi trường **không phải production**. `api` từ chối khởi động nếu biến này bật khi `NODE_ENV=production` |
| L-05 | Phí: miễn phí; ẩn mọi mục phí. `fee_levels` (phí Level 3) để mở, không tự đặt giá |
| L-06 | Giao diện 4 ngôn ngữ (vi, en, fr, zh) theo `da-ngon-ngu.md`. Nội dung học và câu hỏi gốc tiếng Việt, bản dịch lưu ở bảng `translations`, quản trị chỉnh tay được. **PDF chứng nhận tiếng Anh** như mẫu (bản theo ngôn ngữ người học làm sau nếu cần) |
| L-07 | Họ tên trên chứng nhận: người học nhập khi ghi danh và **xác nhận lại trước khi cấp**; nhận mọi chữ cái Unicode (có dấu tiếng Việt, tiếng Pháp, chữ Hán), 2 đến 80 ký tự; in đúng như đã nhập, không ép bỏ dấu. PDF dùng Noto Serif/Noto Sans và Noto Sans SC làm phông dự phòng. Xác thực email không phải xác minh giấy tờ tùy thân |

## 2. Phát hiện khi đọc file xlsx (cần xử lý trước khi chạy thật)

1. **Thiếu cột nhóm năng lực.** Trang 2 chứng nhận cần 5 nhóm (Environment, Social, Governance, Data & Evidence, Reporting & Action) nhưng file không có cột này. Không suy từ từ khóa. Thêm cột **Nhóm năng lực** vào 5 tab `LEVEL_x` (giá trị `ENVIRONMENT`, `SOCIAL`, `GOVERNANCE`, `DATA_EVIDENCE`, `REPORTING_ACTION`); chuyên gia duyệt. GĐ L1 sẽ kèm một bản **đề xuất gán nhóm** cho 200 câu để chuyên gia rà. Cần chốt: 40 câu "Nền tảng" (cách dùng ESG Report Online) thuộc nhóm nào (đề xuất: Data & Evidence hoặc Reporting & Action theo chủ đề từng câu).
2. **Mẫu PDF ghi "Domain scores are equally weighted".** Điều này chỉ đúng khi mỗi nhóm có cùng điểm tối đa trong đề; ma trận 80/20 không bảo đảm. PDF thật phải tính từ dữ liệu: câu chú thích thay đổi theo thực tế, nhóm không có câu hiển thị N/A, không gán 0.
3. **Tất cả 200 câu "Chờ duyệt"**; mọi `Người duyệt` trống. Production chỉ nhận câu "Đã duyệt".
4. **Học liệu chỉ có đường dẫn Drive** (11 ảnh, 5 video). Cần các tệp gốc để tải lên (L-02). Video là "video chữ" 60 giây, 4 video bắt buộc (`VID-START`, `VID-BRAND`, `VID-ACTION`, `VID-CYCLE`), `VID-CASE` là tình huống kiến thức.
5. **Mỗi cấp có 40 câu: 32 ESG và 8 nền tảng**, đủ cho ma trận (Level 1: 16+4; L2: 20+5; L3: 20+5; L4: 12+3; L5: 16+4). Level 4: 16 câu ESG chung + 4 câu mỗi ngành (Sản xuất, Giáo dục, Thực phẩm, Lưu trú); đề lấy 8 câu chung + đủ 4 câu ngành, nên đề của một ngành luôn dùng cả 4 câu ngành đó. Cần ít nhất 1 câu ngoài đề để "đề khác" khi thi lại: mỗi ngành hiện có đúng 4 nên **không có câu dự phòng** (xem mục 11, câu hỏi 2).
6. Có 1 câu "Nhiều đáp án" mỗi cấp (đáp án dạng `B|C|D`); câu "Hình ảnh" và "Video" gắn với mã học liệu.
7. Ngưỡng 80/80, thời lượng 30–45 phút, `retry_cooldown_hours` = 12 là **đề xuất pilot**, lưu thành cấu hình (không hard-code) và quản trị sửa được.

## 3. Màn hình (web)

Đường dẫn dùng tiền tố ngôn ngữ như các trang khác (`/vi/...`), slug tiếng Việt theo menu hiện có.

| Đường dẫn | Màn hình | Trạng thái |
| --- | --- | --- |
| `/chung-chi-esg-ca-nhan` | Danh mục 5 cấp: lưới thẻ, bộ lọc trạng thái, ghi danh (xác nhận email, nhập họ tên, chọn ngành Level 4). Mục menu “Chứng chỉ ESG cho cá nhân” trỏ về đây | Đã làm (A) |
| `/chung-chi-esg-ca-nhan/khoa-hoc-cua-toi` | Khóa học của tôi: tiến độ từng học liệu bắt buộc | Đã làm (A) |
| `/chung-chi-esg-ca-nhan/hoc/{mã học liệu}` | Học liệu: trình phát video đo độ phủ duy nhất, ảnh đọc đếm giây hoạt động | Đã làm (A) |
| `/chung-chi-esg-ca-nhan/thi/{id}` và `/ket-qua` | Bài thi tự lưu, kết quả riêng tư | Giai đoạn B |
| `/chung-chi-esg-ca-nhan/chung-nhan` | Chứng nhận của tôi: xem, tải PDF, LinkedIn | Giai đoạn B và C |
| `/verify/{credentialId}` | Xác thực công khai, không tiền tố ngôn ngữ (QR in trên PDF) | Giai đoạn B |
| `/quan-tri/hoc-tap`, `/quan-tri/hoc-tap/{id}` | Quản trị: nhập xlsx, tải học liệu, xuất bản | Đã làm (A); chấm thực hành ở C |

Điều kiện được thi ở giai đoạn A: học liệu bắt buộc của cấp = bốn video bắt buộc (cấu hình `mandatory_videos`) cộng học liệu của các câu có “Bắt buộc học = Có” (ảnh đọc ít nhất 45 giây hoạt động). Câu kiểm tra hiểu của ảnh đọc chính là câu nền tảng gắn ảnh đó trong bài thi.

## 4. Mô hình dữ liệu (bảng mới, migration `0007` trở đi)

| Bảng | Nội dung chính |
| --- | --- |
| `learning_releases` | Phiên bản nội dung: `version`, `status` (draft/published/archived), `published_at`, các cột ngưỡng và cooldown, `gate_version` (ma trận, cấp mở, video bắt buộc ở ba bảng riêng từ 23/12/2026). Mỗi lần một bản đang xuất bản |
| `learning_questions` | Theo release: `code`, `level`, `industry`, `cluster` (ESG/PLATFORM), `domain`, `kind` (single/multi/image/video), nội dung, 4 lựa chọn, `answer_key`, `explanation`, `points`, `asset_code`, `approval_status`, `source` |
| `learning_assets` | Theo release: `code`, `kind` (image/video), tên, `duration_seconds`, `mandatory`, `file_id`, `asset_version` |
| `learning_practice_tasks`, `learning_rubric_criteria` | Bài thực hành và tiêu chí theo cấp/ngành (dùng ở GĐ L5) |
| `learning_enrollments` | `user_id`, `level`, `industry`, `release_id`, `display_name` (đã xác nhận), `name_confirmed_at` |
| `learning_asset_progress` | `user_id`, `asset_code`, `asset_version`: các đoạn thời gian hợp lệ đã gộp (`intervals` jsonb), `coverage_seconds`, `completed_at`, `quiz_passed_at` |
| `exam_attempts` | `user_id`, `enrollment_id`, `level`, `industry`, `release_id`, `started_at`, `deadline_at`, `submitted_at`, `status`, `snapshot` (jsonb: câu, thứ tự, ánh xạ đảo đáp án, điểm tối đa), `score_*`, `domain_scores` |
| `exam_answers` | `attempt_id`, `question_code`, `selected` (mảng), `saved_at` |
| `practice_submissions`, `practice_reviews` | Bài nộp, điểm từng tiêu chí 0–4, người chấm, quyết định |
| `certificates` | `credential_id` (duy nhất), `user_id`, `level`, `industry`, `recipient_name` (chụp lúc cấp), `scores` (jsonb), `release_id`, `template_version`, `issued_at`, `status` (issued/revoked), `revoked_at/by/reason`, `pdf_file_id`; ràng buộc duy nhất cho (`user_id`, `level`, `industry`, `program_version`) |
| `certificate_counters` | Bộ đếm `(level, year)` cho `ERO-L{n}-{năm}-{6 số}` cấp trong giao dịch |
| `learning_jobs` | Việc tạo PDF/gửi email có thử lại; kết quả đã chấm không bị ảnh hưởng khi việc này lỗi |

Thêm các giá trị `learning_media`, `certificate_pdf` vào `FILE_KINDS`. Nhật ký thao tác quan trọng ghi vào `audit_logs` (nhập, xuất bản, cấp, thu hồi, chấm thực hành).

## 5. Nhập và xuất bản nội dung

1. Quản trị tải file xlsx; bước **Kiểm tra** trả lỗi theo tab và số dòng: mã câu trùng/thiếu, đáp án không thuộc A–D, nhóm năng lực thiếu hoặc sai, mã học liệu không tồn tại, không đủ câu đã duyệt cho ma trận, Level 4 thiếu câu ngành.
2. **Nhập thành bản nháp**; tải tệp ảnh/video lên theo mã học liệu (trang tải có thanh tiến trình; MP4/WEBM giới hạn kích thước ở cấu hình).
3. **Xuất bản** khi hết lỗi: bản cố định, bản trước chuyển lưu trữ. Lượt thi và chứng nhận giữ `release_id` và snapshot, sửa nội dung sau đó không đổi kết quả đã chấm hay chứng nhận đã cấp.
4. Đọc theo tên cột, không theo vị trí hàng. Công thức trong ô (`=COUNTA...`) bỏ qua.
5. Chỉ câu `Đã duyệt` và học liệu đã có tệp mới vào bản xuất bản (trừ L-04 ở môi trường thử).

## 6. Học liệu và điều kiện được thi

Quy tắc lấy từ tab `CAU_HINH`, lưu ở các cột của `learning_releases` và các bảng `learning_release_open_levels`, `learning_release_mandatory_videos`, `learning_exam_matrix` (trước 23/12/2026 nằm trong `config` jsonb):

- 4 video bắt buộc, mỗi video 60 giây, xem đủ 100% nội dung duy nhất, tốc độ tối đa 1x, không tính tua, phát lặp, tạm dừng, tab ẩn.
- Ảnh/bài đọc bắt buộc: tối thiểu 45 giây hoạt động và đúng câu kiểm tra hiểu.
- Trình phát gửi các đoạn `[bắt đầu, kết thúc]` hợp lệ (play, pause, timeupdate, seeking, ratechange). Backend gộp khoảng, loại trùng, và đối chiếu với thời gian thực của phiên (một đoạn dài hơn thời gian thực trôi qua bị bác); không dùng một đồng hồ đếm trang mở.
- Hoàn thành lưu theo `user_id` + `asset_code` + `asset_version`: lên cấp khác cùng phiên bản onboarding **không** bắt xem lại.
- Nội dung thay thế (bản chép lời kèm câu kiểm tra) cho người cần hỗ trợ; quản trị bật theo từng người học.
- Văn bản trên giao diện không quảng bá cơ chế này là chống gian lận tuyệt đối.

## 7. Tạo đề, chấm điểm, xét đạt

- Tạo đề ở máy chủ theo ma trận cấp (số câu ESG/nền tảng, Level 4: 8 chung + 4 ngành + 3 nền tảng); chặn tạo nếu thiếu câu đã duyệt. Đảo thứ tự câu và đáp án, lưu ánh xạ trong `snapshot`. Trình duyệt **không bao giờ** nhận đáp án đúng hay giải thích trước khi nộp.
- Tự lưu từng câu (`PUT answers`); mất mạng hoặc tải lại vẫn tiếp tục được trong hạn. Hạn giờ theo đồng hồ máy chủ; quá hạn thì việc nền tự nộp bài với các câu đã lưu.
- Chấm ở máy chủ. Một đáp án: khớp khóa. Nhiều đáp án: khớp toàn bộ tập khóa, không điểm âm. Nộp lại cùng `attempt_id` trả đúng kết quả đã chấm, không chấm lại.
- `S_ESG`, `S_PLATFORM`, `S_TOTAL = 0,8·S_ESG + 0,2·S_PLATFORM`. Đạt lý thuyết khi `S_TOTAL ≥ 80` **và** `S_PLATFORM ≥ 80`; quyết định dùng điểm chưa làm tròn. Xếp loại: dưới 60 Not yet passed, 60 đến dưới 80 Developing, 80 đến dưới 90 Proficient, 90 đến 100 Distinction.
- Chưa đạt: nêu nội dung cần học lại; thi lại sau `retry_cooldown_hours` bằng đề khác khi có đủ câu (xem mục 11).
- Đạt lý thuyết nhưng còn thực hành: "Chờ đánh giá thực hành", chưa cấp.
- Điểm nhóm năng lực: `100 × điểm đạt / điểm tối đa của nhóm`; nhóm không có câu: `N/A`. Biểu đồ tròn: điểm đạt của nhóm chia tổng điểm đạt của các nhóm (làm tròn sao cho tổng nhãn 100%, điểm gốc không đổi); tổng bằng 0 thì hiển thị "chưa có điểm đóng góp".

## 8. Cấp, tải, xác thực, thu hồi chứng nhận

- Cấp tự động khi: Level 1 đạt lý thuyết và đủ điều kiện học; Level 2 trở lên thêm duyệt thực hành/đề án (GĐ L5). Thao tác cấp **chạy lại an toàn** (ràng buộc duy nhất + khóa dòng), bấm hai lần hay duyệt hai lần không sinh mã thứ hai. Thi lại để nâng điểm: cấp lại có lịch sử, không ghi đè chứng nhận cũ.
- Mã: `ERO-L{cấp}-{năm}-{số thứ tự 6 chữ số}`. Là mã tra cứu công khai, không phải mật khẩu.
- PDF 2 trang dựng **ngay trong trình duyệt** bằng `@react-pdf/renderer` (cùng cách với báo cáo; máy chủ không lưu tệp PDF, chỉ lưu dữ liệu chứng nhận; mã ở `apps/web/src/features/learning/certificate`). Tên có chữ Hán dùng thêm font NotoSansSC. Mã QR do bộ mã hóa tự viết (`features/learning/lib/qr.ts`, không thêm thư viện). Trang 1 theo mẫu (tên, cấp, mã, ngày, kết quả, huy hiệu vàng, QR "SCAN TO VERIFY CREDENTIAL"), trang 2 "Competency Transcript" (vòng điểm, biểu đồ tròn, đường năng lực, thang xếp loại, lộ trình 5 cấp). QR trỏ đúng `${NEXT_PUBLIC_SITE_URL hoặc origin hiện tại}/verify/{credentialId}` (đặt `NEXT_PUBLIC_SITE_URL` ở production), cùng URL in trên giấy. Tạo PDF lỗi thì tải lại, không bắt thi lại.
- Mỗi (người dùng, cấp, ngành) chỉ có một chứng nhận đang hiệu lực; còn chứng nhận hiệu lực thì không mở đề mới (`already_certified`). Sau khi thu hồi, người học thi lại được; thời gian chờ chỉ áp dụng khi lần nộp gần nhất không đạt. Số thứ tự lấy từ bảng đếm theo (cấp, năm).
- Trang `/verify/{id}`: chỉ tên, cấp, ngành, ngày cấp, mã, đơn vị cấp, trạng thái (và điểm nếu chủ chứng nhận cho phép); không lộ email, bài làm, đáp án. Thu hồi: lưu lý do và người thao tác, QR cũ vẫn mở trang cho thấy "Đã thu hồi". Không đặt ngày hết hạn.
- LinkedIn: nút mở form Add to Profile kèm các nút sao chép tên chứng nhận, tổ chức cấp, ngày cấp, mã, URL; người học tự lưu, không hứa tự đăng.
- Chứng nhận "hoàn thành" khác "đạt đánh giá năng lực": văn bản trên mẫu hiện là "Certificate of Completion"; cần chủ nền tảng xác nhận giữ hay đổi (mục 11, câu hỏi 3). Không gắn công nhận của GRI/IFRS.

## 9. API (đường dẫn `/api/v1`)

Công khai: `GET /learning/catalog`, `GET /public/credentials/{credentialId}` (đã làm GĐ B).
Người học (đăng nhập, kiểm quyền sở hữu): `POST /learning/enrollments`, `GET /learning/my-courses`, `GET /learning/assets/{code}` (siêu dữ liệu), `GET /learning/assets/{code}/file` (luồng, Range), `POST /learning/progress`, `POST /learning/exams/attempts`, `PUT /learning/exams/attempts/{id}/answers`, `POST /learning/exams/attempts/{id}/submit`, `GET /learning/exams/attempts/{id}/result`, `POST /learning/practice/submissions`, `GET /me/certificates`, `GET /me/certificates/{id}/pdf`.
Quản trị (vai trò `admin`/`content`; chấm thực hành thêm vai trò duyệt): `POST /admin/learning/import/validate`, `POST /admin/learning/import`, `POST /admin/learning/assets/{code}/file`, `POST /admin/learning/releases/{id}/publish`, danh sách lượt thi, hàng đợi thực hành và duyệt, `POST /admin/learning/certificates/{id}/revoke`, `POST /admin/learning/certificates/{id}/regenerate`.
Giới hạn tần suất (lưu PostgreSQL như các API khác) cho tiến độ, nộp bài, tra cứu công khai.

## 10. Dọn dữ liệu (theo quy tắc chung của dự án)

- Tệp media/PDF dùng cơ chế `files.referenced_at` và việc `cleanup-orphan-files` có sẵn; media của bản nháp bị xóa thì đánh dấu xóa.
- Lượt thi đang làm quá hạn: việc nền tự nộp; lượt chưa trả lời câu nào quá 30 ngày xóa. Kết quả đã chấm và chứng nhận **không tự xóa**.
- Chỉ lưu đoạn thời gian đã gộp, không lưu từng sự kiện thô.
- Khi người dùng bị xóa: chứng nhận giữ tên đã chụp lúc cấp (cần ghi vào chính sách quyền riêng tư).
- Thêm mục vào `retention.ts` và trang **Dữ liệu tự xóa** khi có việc dọn mới.

## 11. Cần chủ nền tảng chốt (không chặn GĐ L1)

1. Nhóm năng lực cho 200 câu: ai là người duyệt bản đề xuất; 40 câu "nền tảng" thuộc nhóm nào.
2. Level 4 chỉ có đúng 4 câu mỗi ngành nên thi lại ra đề giống hệt phần ngành; cần bổ sung câu ngành, hoặc chấp nhận trùng ở phần này.
3. Tiêu đề chứng nhận "Certificate of Completion" hay tên khác cho cấp có đánh giá năng lực.
4. Tệp gốc 11 ảnh và 5 video (không dùng link Drive).
5. Chữ ký, người ký hoặc con dấu có cần trên chứng nhận không (mẫu không có).

## 12. Giai đoạn

Đã gộp các giai đoạn nhỏ (14/12/2026):

| GĐ | Nội dung | Trạng thái |
| --- | --- | --- |
| L0 | Tài liệu này | Xong |
| A (= L1 + L2) | Migration `0007`, nhập xlsx qua trang quản trị, tải học liệu, xuất bản phiên bản, danh mục, ghi danh, khóa học của tôi, bài học, đo tiến độ xem/đọc | Xong |
| B (= L3 + L4) | Tạo đề, bài thi tự lưu, chấm, kết quả; cấp Level 1; PDF 2 trang, QR, `/verify`, thu hồi (migration `0008`) | Xong (14/12/2026) |
| C (= L5 + L6) | Thực hành, rubric, chấm và duyệt Level 2 đến 5; LinkedIn, email, thống kê (migration `0009`) | Xong (15/12/2026) |
| D | Soạn nội dung trên web: tải file mẫu, xuất xlsx, sửa/duyệt câu hỏi, học liệu, bài thực hành, cấu hình; tạo bản nháp từ bản đã xuất bản (không migration) | Xong (16/12/2026) |

Nghiệm thu: 12 tình huống ở mục 12 của tài liệu gốc (chưa xem học liệu thì chưa thi; tua/phát lặp không tính; không lộ đáp án qua frontend; đủ điểm nhưng nền tảng dưới 80 chưa đạt; thiếu thực hành chưa cấp; nộp hai lần không trùng mã; mất mạng không mất bài; PDF khớp dữ liệu và QR đúng; thu hồi vẫn mở được; trang công khai không lộ email; sửa nội dung sau thi không đổi lịch sử).

## 13. Đã làm ở GĐ B (14/12/2026)

- Trang: `/chung-chi-esg-ca-nhan/thi/{id}` (bài thi), `/chung-chi-esg-ca-nhan/chung-nhan` (chứng nhận của tôi, tải PDF), `/verify/{id}` (công khai, `noindex`). Quản trị: `/quan-tri/hoc-tap/chung-nhan`.
- API người học: `GET /learning/exams/overview`, `POST /learning/exams/attempts`, `GET /learning/exams/attempts/{id}`, `PUT .../answers`, `POST .../submit`, `GET /learning/certificates`, `GET /learning/certificates/{credentialId}`. Công khai: `GET /public/credentials/{credentialId}`. Quản trị: `GET /admin/learning/credentials`, `POST /admin/learning/credentials/{id}/revoke` (chỉ `admin`, có lý do, ghi nhật ký).
- Điều kiện mở đề: đã học đủ học liệu bắt buộc, chưa có chứng nhận hiệu lực, hết thời gian chờ. Tên in trên chứng nhận được xác nhận trong hộp thoại bắt đầu thi. Đáp án chọn được đảo, máy chủ lưu chỉ số gốc. Thi lại ưu tiên câu chưa từng gặp.
- Sau khi nộp chỉ hiển thị điểm, điểm nhóm năng lực và nội dung cần học lại, không hiển thị câu hỏi hay đáp án.
- Việc nền: `submit-expired-attempts` (2 phút/lần), `cleanup-empty-attempts` (hằng ngày, lượt chưa trả lời câu nào quá 30 ngày).
- Trang xác thực hiện tên người nhận công khai, không hiện điểm.
- Môi trường thật: câu hỏi phải "Đã duyệt" và có nhóm năng lực, nếu không biểu đồ nhóm hiển thị N/A.

## 14. Đã làm ở GĐ C (15/12/2026)

- Bài thực hành và rubric nằm trong file xlsx, hai tab `BAI_THUC_HANH` và `RUBRIC`, lưu vào bảng `learning_practice_tasks` và `learning_practice_criteria` (từ 23/12/2026; trước đó nằm trong `learning_releases.config.practiceTasks`). Kiểm tra khi nhập: cấp 2 đến 5, ngành, tổng trọng số rubric bằng 100, mã bài không trùng, mỗi cặp cấp và ngành chỉ có một bài, trọng số mỗi tiêu chí từ 0 đến 100. Xuất bản bị chặn nếu cấp mở từ 2 trở lên mà thiếu bài thực hành (Level 4 theo từng ngành).
- Trang người học: `/chung-chi-esg-ca-nhan/thuc-hanh/{enrollmentId}` (nội dung bài, tiêu chí, nộp bản tóm tắt 30 đến 6000 ký tự, tối đa 5 liên kết https, tối đa 3 tệp PDF/docx/png/jpg/webp 10 MB, lịch sử các lượt nộp và nhận xét).
- Điều kiện: đã đạt lý thuyết của cấp đó. Chưa duyệt thực hành thì không thi lại (409 `pending_practice`). Mỗi lượt thi chỉ có một bài đang chờ chấm; yêu cầu sửa hoặc từ chối đều cho nộp lại (vòng mới).
- Chấm: điểm mỗi tiêu chí 0 đến 4, phần trăm = tổng(trọng số x điểm / 4) / tổng trọng số x 100. Đạt khi từ 80 và mọi tiêu chí bắt buộc từ 2. Quyết định `approved`, `revision`, `rejected`; duyệt chỉ được khi máy chủ tính ra đạt; yêu cầu sửa và từ chối bắt buộc nhận xét từ 10 ký tự.
- Duyệt chạy trong một giao dịch: khóa dòng, ghi đánh giá, tự cấp chứng nhận Level 2 đến 5 (dùng lại PDF, QR, `/verify` của GĐ B), ghi nhật ký (tác nhân "admin") và xếp thư `practice_result` vào hộp thư đi. Vai trò `content` và `admin` đều chấm được.
- Điểm in trên chứng nhận Level 2 đến 5 vẫn là điểm lý thuyết. Chứng nhận bị thu hồi thì người học phải thi lại lý thuyết.
- Chứng nhận của tôi có nút Thêm vào LinkedIn (mở biểu mẫu thêm chứng chỉ, không tự đăng) và nút sao chép liên kết xác thực.
- Quản trị: `/quan-tri/hoc-tap/thuc-hanh` (hàng đợi), `/quan-tri/hoc-tap/thuc-hanh/{id}` (chấm), `/quan-tri/hoc-tap/thong-ke`.
- Việc nền `cleanup-empty-attempts` dọn thêm tệp thực hành mồ côi (tệp đã tải nhưng không gắn vào lượt nộp).
- Thư gửi qua hộp thư đi, cần cấu hình nhà cung cấp thư. Liên kết trong thư dùng `PUBLIC_BASE_URL`.

## 15. Đã làm ở GĐ D (16/12/2026)

- Lý do: GĐ A đến C chỉ cho nhập xlsx; muốn sửa một câu hay duyệt 200 câu phải sửa Excel rồi nhập lại, và cấp đang mở (`open_levels`) không đọc được từ file nên Level 2 đến 5 luôn đóng.
- Trình nhập xlsx đọc thêm dòng `open_levels` (ví dụ `1|2|3|4|5`) trong CAU_HINH; không có dòng này thì chỉ Level 1 mở. Giá trị ngoài 1 đến 5 báo lỗi.
- File xlsx tạo từ mã (`learning-workbook.ts`): **file mẫu** (tab HUONG_DAN, danh sách chọn sẵn cho Trạng thái, Dạng câu, Cụm kiến thức, Ngành, Nhóm năng lực, ví dụ mỗi tab) và **xuất bản nháp hoặc bản đang dùng**. File xuất nhập lại được nguyên vẹn (có kiểm thử vòng tròn).
- Soạn trên web (chỉ bản nháp): thẻ Câu hỏi (lọc, thêm, sửa, xóa, duyệt hàng loạt, gán nhóm năng lực hàng loạt), Học liệu (thêm, sửa, xóa, tải tệp, video bắt buộc), Thực hành (bài và tiêu chí), Cấu hình (cấp mở, ngưỡng, ma trận đề).
- Quy tắc: duyệt một câu ghi người duyệt và ngày; sửa nội dung câu đã duyệt mà không chọn lại trạng thái thì câu về “Chờ duyệt”; câu hình ảnh hoặc video bắt buộc có học liệu; chỉ Level 4 có câu theo ngành; mã điều kiện học phải là video; không xóa học liệu đang được dùng.
- Bản đã xuất bản và lưu trữ chỉ xem. **Tạo bản nháp để sửa** sao chép nội dung và cấu hình sang bản nháp mới (tệp học liệu dùng chung); chỉ tạo được khi chưa có bản nháp.
- Chưa làm: dịch nội dung câu hỏi sang en, fr, zh (nội dung học hiện chỉ có tiếng Việt, giao diện thì đủ 4 ngôn ngữ); lịch sử sửa từng ô; sửa tên và ngày duyệt thủ công.

### 15.1 Sửa lỗi sau GĐ D (16/12/2026)

- Danh sách phiên bản (`GET /admin/learning/releases`) đếm Câu hỏi và Học liệu luôn bằng 0: truy vấn con so sánh `release_id` với cột `id` không có tên bảng, nên SQL hiểu là `id` của chính bảng câu hỏi hoặc học liệu. Đã đổi sang `learning_releases.id`. Dữ liệu nhập không bị ảnh hưởng, chỉ cột hiển thị sai.
- Thẻ Câu hỏi: thêm liên kết **Chọn cả N câu đang lọc** để duyệt hoặc gán nhóm năng lực cho toàn bộ kết quả lọc (tối đa 500) mà không phải bấm **Xem thêm** nhiều lần.
- `huong-dan-trang-quan-tri.md` mục 4.1: thêm checklist sau khi nhập file lên.

### 15.2 Chỉnh chữ cho dễ hiểu (16/12/2026)

- Trang học viên (đủ 4 ngôn ngữ): bộ lọc và nhãn cấp chưa mở đổi từ “Chờ đánh giá thực hành” thành “Sắp mở” và “Chưa mở” (nhãn cũ gây hiểu nhầm vì cấp chưa mở chưa có ai nộp thực hành); “Nền tảng” thành “Cách dùng nền tảng”; “Điều kiện” của bài thực hành thành “Lưu ý khi làm bài”.
- Hộp ghi danh: thông báo lỗi theo mã lỗi (phiên hết hạn 401, chưa có nội dung xuất bản 404, thao tác quá nhanh 429, lỗi máy chủ 5xx, mất mạng), thay cho một câu chung.
- Trang quản trị: thẻ Cấu hình viết lại bằng lời thường, mỗi ô có chú thích; “Ma trận đề thi” đổi thành “Cấu trúc đề thi của từng cấp”; cột “Điều kiện bổ sung” đổi thành “Ghi chú nội bộ” (học viên không thấy, không ảnh hưởng chấm). “Cụm” đổi thành “Loại câu hỏi” (Kiến thức ESG, Cách dùng nền tảng), thêm chú thích cho Nhóm năng lực, Hình thức câu hỏi, Video phải xem trước, tiêu chí bắt buộc (2/4 điểm).
- Học viên tự chọn cấp đã mở, chưa có ràng buộc phải đạt cấp trước (quyết định còn chờ chủ nền tảng).

### 15.3 Sửa lỗi đăng nhập giả khi ghi danh (16/12/2026)

- `GET /auth/me` luôn trả 200, người chưa đăng nhập nhận `{ "email": null }`. `fetchSignedIn` chỉ kiểm tra có khóa `email` nên coi người chưa đăng nhập là đã đăng nhập: hộp ghi danh hiện ô nhập họ tên thay vì ô xác nhận email, rồi ghi danh trả 401 và hiện thông báo lỗi. Trang bài thực hành cũng dùng `response.ok` nên không bao giờ hiện trạng thái "chưa đăng nhập". Đã sửa: chỉ coi là đã đăng nhập khi `email` là chuỗi; ghi danh nhận 401 thì chuyển sang ô xác nhận email.

### 15.4 Trình xem ảnh học liệu và chuyển học liệu (16/12/2026)

- Trang `/chung-chi-esg-ca-nhan/hoc/{mã}` với học liệu ảnh dùng `ZoomableImage` (không thêm thư viện): nút Thu nhỏ, Phóng to (tối đa 800%), Vừa khung hình, Vừa chiều rộng (cho ảnh chụp màn hình dài), Kích thước gốc 1:1, Toàn màn hình (Esc để đóng). Bấm đúp để phóng to, kéo để di chuyển, hai ngón tay để phóng to trên điện thoại, Ctrl + cuộn chuột, phím + - 0 và phím mũi tên khi khung đang được chọn. Khi chưa phóng to, vuốt dọc vẫn cuộn trang trên điện thoại.
- Thanh chuyển học liệu cuối trang: “Học liệu trước”, “Học liệu tiếp theo” (nổi bật khi đã hoàn thành học liệu hiện tại, không chặn việc chuyển), vị trí “Học liệu n/tổng · Level x”, học liệu cuối có nút “Về khóa học của tôi”. Danh sách lấy từ khóa học của người học; liên kết từ trang Khóa học của tôi mang theo `?c={enrollmentId}` để đúng cấp khi một học liệu dùng chung cho nhiều cấp.
- Bộ đếm thời gian đọc ảnh không đổi (tính theo thời gian trang đang mở và hoạt động).
- Ảnh trong câu hỏi thi (`exam-view.tsx`) cũng dùng `ZoomableImage` với khung cao 45 đến 50% màn hình (thay cho giới hạn cứng 320 px làm ảnh dọc rất nhỏ), đủ các nút phóng to, vừa chiều rộng, toàn màn hình; khung được đặt lại khi sang câu khác.

### 15.5 Tải ảnh hoặc video ngay trong câu hỏi (16/12/2026)

- Cửa sổ sửa hoặc thêm câu hỏi có nút **Tải ảnh hoặc video mới cho câu này** (`question-media-upload.tsx`). Chọn tệp PNG, JPG, WEBP, MP4, WEBM thì: tạo học liệu mới (mã `IMG-` hoặc `VID-` cộng mã câu, thêm `-2`, `-3` nếu trùng; tiêu đề lấy từ tên tệp; thời lượng video đọc từ tệp), tải tệp lên, rồi chọn học liệu đó cho câu và đổi hình thức câu theo loại tệp. Dùng lại API `POST :id/assets` và `POST :id/assets/:code/file`, không thêm API.
- Dọn tệp thừa: tải tệp lỗi thì học liệu vừa tạo bị xóa ngay; đóng cửa sổ mà không lưu, hoặc lưu câu với học liệu khác, thì các học liệu đã tải trong lần mở đó bị xóa (`DELETE :id/assets/:code`). Học liệu mới có trạng thái “Chờ duyệt”; chỉnh tiêu đề, mô tả hay đánh dấu bắt buộc ở thẻ Học liệu.

### 15.6 Lối vào “Chứng nhận của tôi” và trang xác minh cho chính chủ (17/12/2026)

- Menu **Chứng nhận** trên thanh đầu trang (desktop và mobile) có thêm mục **Chứng nhận của tôi** (đến `/chung-chi-esg-ca-nhan/chung-nhan`). Trang Chứng chỉ ESG cho cá nhân có thêm nút **Chứng nhận của tôi** cạnh **Khóa học của tôi**.
- Trang công khai `/verify/{mã}` vẫn chỉ hiện thông tin xác minh (tên, cấp, mã, ngày cấp, đơn vị cấp, trạng thái), không hiện file PDF: trang 2 của PDF có điểm và biểu đồ năng lực của người học nên không phù hợp để công khai. Nếu người đang xem là chủ chứng nhận và đã đăng nhập, trang hiện thêm khung “Đây là chứng nhận của bạn” với nút **Tải PDF** (dựng PDF ngay trên trình duyệt) và liên kết **Chứng nhận của tôi**. Người ngoài hoặc chưa đăng nhập không thấy khung này.
- Hàm tải PDF dùng chung ở `features/learning/certificate/download-certificate.ts` (trang Chứng nhận của tôi và trang xác minh).

### 15.7 Học liệu của từng cấp và ô mô tả

- Học liệu của mỗi cấp = 4 video bắt buộc chung (`mandatory_videos` trong tab Cấu hình) + học liệu mà câu hỏi của cấp đó dùng (cột "Học liệu bắt buộc học trước", hoặc "Học liệu" khi bật "Phải học trước"). Cấp sau thường có nhiều hơn vì câu hỏi của cấp đó dùng thêm ảnh khác.
- Ô "Mô tả cho người không xem được hình" của học liệu chỉ dùng làm chữ thay thế (alt) cho ảnh; không bắt buộc.

### 15.8 Quản trị: nhìn thấy học liệu của từng cấp

- API chi tiết phiên bản trả thêm `studyByLevel` (danh sách mã học liệu phải học của từng cấp, tính bằng `requiredAssetCodes`) và, ở mỗi học liệu, `studyLevels` (các cấp phải học) và `questionCount` (số câu dùng).
- Tab Tổng quan có khối "Học viên sẽ học gì ở từng cấp", giống mục "Khóa học của tôi" của học viên; học liệu không tồn tại hoặc chưa có tệp được tô đỏ.
- Tab Học liệu có đoạn giải thích và cột "Dùng ở cấp nào": "Mọi cấp", "Phải học ở Level …", "Chỉ hiện trong câu hỏi khi thi", "Chưa có câu nào dùng".
- Kiểm tra xuất bản thêm cảnh báo (không chặn) khi một học liệu không được câu hỏi nào dùng và không phải video bắt buộc.
- Màn hình sửa câu hỏi giải thích rõ công tắc "phải học xong" và trường "Video phải xem trước khi thi".

### 15.9 Tải ảnh và video

- Tệp học liệu có `ETag` (mã tệp) và `Cache-Control: private, no-cache`: trình duyệt giữ bản đã tải và chỉ hỏi lại máy chủ (trả 304, không tải lại nội dung) khi xem lần sau. Tệp mới thay thế sẽ có mã mới nên không bị cũ. Tải theo đoạn (`Range`) vẫn hoạt động nên video chạy khi chưa tải hết và tua được.
- Trình phát video: `preload="auto"`, hiện nhãn "Đang tải video…" khi đứng hình chờ dữ liệu, và nút "Tải lại" khi lỗi. Thời gian đứng hình chờ tải không được tính vào thời gian xem hợp lệ.
- Ảnh (`ZoomableImage`): hiện "Đang tải ảnh…" và nút "Tải lại" khi lỗi.
- Bài thi: tải trước ảnh của câu kế tiếp; video của câu hỏi dùng `preload="auto"`.

### 15.10 Bản dịch nội dung học tập (en, fr, zh)

- Chữ học viên đọc trong học tập (câu hỏi, đáp án, chủ đề ôn tập, tên và mô tả học liệu, đề bài, điều kiện và tiêu chí thực hành) được đưa vào kho bản dịch chung (`translations`) như bộ câu hỏi khảo sát: máy dịch tự động (Gemini), người quản trị sửa tay, bản sửa tay được ưu tiên, bảng thuật ngữ áp dụng. `ContentSourcesService` thu thập chữ từ phiên bản đã xuất bản và bản nháp, nên việc dịch nền và dọn bản dịch dùng chung cơ chế cũ. Giải thích đáp án và ghi chú nội bộ không được dịch; nhận xét chấm bài có dịch (xem 15.11).
- Phía học viên: trình duyệt gửi header `X-Content-Locale` (en, fr, zh; tiếng Việt thì không gửi) cho mọi lời gọi `/learning/*`. `LearningLocaleInterceptor` (gắn vào các controller học viên: danh mục, khóa học, học liệu, thi, thực hành) thay các trường hiển thị trong phản hồi bằng bản dịch, đoạn chưa dịch giữ tiếng Việt. Phản hồi có `Vary: X-Content-Locale`. Đáp án đúng chấm theo thứ tự lựa chọn nên không bị ảnh hưởng. Các trường được dịch: `title`, `description`, `prompt`, `topic`, `deliverables`, `condition`, `format` (chỉ trong đề thực hành), `options`, `reviewTopics`.
- Phía quản trị: trang chi tiết phiên bản có thẻ **Bản dịch** (`GET /admin/learning/releases/:id/translations`) liệt kê chữ của phiên bản theo ngôn ngữ, tình trạng (Chưa dịch, Dịch máy, Sửa tay, Bảng thuật ngữ), có tìm kiếm, nút "Dịch phần còn thiếu" và sửa tay từng đoạn. Mở thẻ này sẽ tạo sẵn các dòng chưa dịch để sửa tay được ngay cả khi chưa có khóa dịch.
- Trang Tổng quan cảnh báo (không chặn xuất bản) khi còn đoạn chưa có bản dịch ở từng ngôn ngữ.
- Tên cấp, hạng điểm và nội dung PDF chứng nhận: xem 15.11.

### 15.11 Chứng nhận và nhận xét theo ngôn ngữ đang chọn (vi, en, fr, zh)

- PDF chứng nhận theo ngôn ngữ học viên đang chọn khi bấm tải (trang "Chứng nhận của tôi"). Toàn bộ chữ nằm trong `certificate/copy.ts` (4 ngôn ngữ, kiểm tra đủ khóa bằng TypeScript): tiêu đề, nhãn, tên chương trình và mô tả từng cấp, tên cấp, tên nhóm năng lực, ngành, hạng điểm (Chưa đạt, Đang phát triển, Thành thạo, Xuất sắc), chú thích trang 02, định dạng ngày (vi/en/fr: ngày + tên tháng; zh: 年月日). Tên cấp và hạng điểm API trả bằng tiếng Anh nên PDF và màn hình tra theo số cấp / khóa hạng.
- Tiếng Trung dùng font NotoSansSC cho mọi chữ; mã chứng nhận và địa chỉ xác thực luôn dùng DejaVu (NotoSansSC bị hàm tách từ bỏ dấu gạch nối). Khoảng điểm tiếng Trung dùng gạch "–".
- Màn hình "Chứng nhận của tôi", trang xác minh, trang thực hành và kết quả thi: tên cấp, hạng điểm và ngày hiển thị theo ngôn ngữ; chuỗi mới "Cấp {level}: {name}" đã có trong en/fr/zh.
- Nhận xét của người chấm (`review.comment`) vào kho bản dịch chung (`ContentSourcesService`) và khóa `comment` được thay trong phản hồi học viên. Dịch máy hoặc sửa tay ở trang Bản dịch như các chữ khác. Nội dung email kết quả thực hành vẫn là nhận xét gốc.

### 15.12 Ảnh và video riêng cho từng ngôn ngữ (18/12/2026, migration `0010`)

- Lỗi trước đó: mọi ngôn ngữ dùng chung một tệp của học liệu nên ảnh chụp màn hình hoặc video có chữ tiếng Việt vẫn hiện ở bản en, fr, zh.
- Bảng `learning_asset_files` giữ tệp riêng theo (học liệu, ngôn ngữ). Chưa tải thì mọi ngôn ngữ dùng tệp chung; tiếng Việt luôn dùng tệp chung.
- Quản trị (chỉ bản nháp): thẻ Học liệu có cột "Theo ngôn ngữ" (EN, FR, ZH đã có tệp riêng) và nút quả địa cầu ở mỗi dòng mở hộp "Tệp theo ngôn ngữ": tải, thay hoặc xóa tệp của từng ngôn ngữ. Loại tệp phải cùng loại với học liệu (ảnh hoặc video). Video riêng được đọc thời lượng từ chính tệp và lưu theo ngôn ngữ.
- Học viên: trình duyệt gọi `GET /learning/assets/{code}/file?lang={en|fr|zh}` (thẻ `img` và `video` không gửi được header nên dùng tham số `lang`); máy chủ chọn tệp của ngôn ngữ đó, không có thì trả tệp chung. `ETag` là mã của tệp thực sự trả về nên bộ nhớ đệm không lẫn giữa các ngôn ngữ. Áp dụng cho trang học liệu (ảnh, video), ảnh và video trong câu hỏi thi, và tải trước ảnh câu kế tiếp.
- Thời lượng và tiến độ: `GET /learning/assets/{code}` và `POST /learning/progress` đọc header `X-Content-Locale`; với video có tệp riêng, thời lượng dùng để tính độ phủ là của tệp đó. Tiến độ đã hoàn thành lưu theo học liệu nên đổi ngôn ngữ không bắt xem lại.
- Vòng đời tệp: nhập xlsx và "Tạo bản nháp để sửa" mang theo tệp riêng (nhập xlsx chỉ mang khi mã học liệu và loại không đổi); xóa học liệu, xóa bản nháp, thay hoặc xóa tệp riêng thì tệp không còn ai dùng bị đánh dấu xóa; bản lưu trữ cũ hơn 2 bản bị gỡ tệp riêng cùng lúc với tệp chung.
- Chưa làm: xem trước tệp riêng ngay trong trang quản trị; đổi tệp riêng ở bản đã xuất bản (phải tạo bản nháp).

### 15.13 Học không cần email và thi không cần học xong (19/12/2026, migration `0011`)

- **Email chỉ hỏi khi tải chứng nhận.** Ghi danh không còn bước email: web gọi `POST /auth/guest` (tạo tài khoản khách và cookie `esg-user` nếu chưa có phiên) rồi mới ghi danh. Tài khoản khách là dòng `users` có `guest = true`, email giả `guest-<uuid>@guest.invalid`.
- Khách dùng được các API học, thi, thực hành, chứng nhận (`LearnerSessionGuard`); báo cáo, nháp, minh chứng, đăng xuất vẫn cần email đã xác minh (`UserSessionGuard` từ chối khách bằng 401). `GET /auth/me` trả `email: null` cho khách.
- **Tải chứng nhận:** khách bấm tải thì hiện hộp thoại nhập email và mã OTP. Xác minh xong: email chưa có tài khoản thì tài khoản khách được nâng thành tài khoản thường (giữ nguyên dữ liệu); email đã có tài khoản thì dữ liệu học của khách được gộp vào đó (`apps/api/src/auth/guest-merge.ts`). Trùng cấp và ngành: ưu tiên bên đã có chứng nhận, nếu không thì giữ tài khoản cũ.
- Trang Khóa học và Chứng nhận khi chưa có phiên vẫn có form email để người đã học trước đây xem lại.
- Khách không nhận thư kết quả thực hành; quản trị thấy nhãn "(chưa xác nhận email)".
- **Dọn dẹp:** job `cleanup-guests` (mỗi ngày) xóa khách quá 45 ngày và hết phiên; chứng nhận đã cấp vẫn tra cứu công khai.
- **Bỏ điều kiện học xong mới thi:** `POST /learning/exams/attempts` không còn trả `study_incomplete`; học liệu vẫn hiển thị tiến độ nhưng không bắt buộc. Thực hành vẫn yêu cầu đã đạt lý thuyết.

### 15.14 Chứng nhận PDF khớp file mẫu (19/12/2026)

- Bố cục 2 trang A4 ngang dựng bằng `@react-pdf/renderer` trong trình duyệt (`apps/web/src/features/learning/certificate/`), căn theo file mẫu chính thức: đường vàng bên trái, logo thật, ấn vàng thật, panel xanh bên phải (vòng tròn đồng tâm, cấp, tagline, 5 chấm tiến trình, mã QR), trang 2 gồm vòng điểm, biểu đồ tỷ trọng, biểu đồ năng lực, thanh xếp loại và 5 thẻ lộ trình.
- Tài nguyên: `public/cert-logo.png`, `public/cert-seal.png`, phông Noto Sans (400/600/700) và Noto Serif (400/700) trong `public/fonts/`; chữ Hán dùng Noto Sans SC. Mã chứng nhận và host luôn dùng Noto Sans để tránh lỗi tách dấu gạch nối của phông CJK.
- Nội dung đa ngôn ngữ nằm trong `copy.ts` (vi/en/fr/zh), mỗi cấp có thêm `tagline`.
- Lưu ý react-pdf: Svg phủ cả trang phải cao `PAGE_H - 1`, nếu không sẽ sinh trang thứ 3.

### Ngôn ngữ file PDF chứng nhận (20/12/2026)

- Nút **Tải PDF** luôn xuất bản tiếng Anh, để chứng nhận thống nhất khi xác minh và chia sẻ (LinkedIn, nhà tuyển dụng). Người học đang dùng ngôn ngữ khác tiếng Anh thấy thêm nút nhỏ **Tải bản <ngôn ngữ>** (vi, fr, zh) và một dòng giải thích bản dịch chỉ để tham khảo.
- File PDF tạo ngay trên trình duyệt, không gửi kèm email; email chỉ gửi thông báo kết quả và liên kết.
- Bản tiếng Việt ghi "Chứng nhận năng lực cho Anh/Chị:" trước tên. Dòng "Quét mã để xác thực chứng nhận" đã giảm giãn chữ.
