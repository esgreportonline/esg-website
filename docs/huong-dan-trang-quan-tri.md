# Hướng dẫn dùng trang quản trị v2 (`/quan-tri`)

Áp dụng từ giai đoạn 8 (03/12/2026). Trang quản trị gọi API mới (`apps/api`) và ghi vào PostgreSQL.

> **Từ giai đoạn 8:** website công khai đọc và ghi qua API v2 (bài viết, số liệu, bản dịch, bộ câu hỏi, form liên hệ, góp ý, lượt thích). Những gì lưu hoặc xuất bản ở trang quản trị này hiện ra trên website, tối đa chậm khoảng 1 phút do bộ nhớ đệm. Website không còn đọc Google Sheet; bài viết mẫu cũng đã bỏ, nên trang Về ESG Report Online trống tới khi có bài đã đăng.

> **Thấy thiếu dữ liệu?** Xem mục 7 (Dữ liệu tự xóa) trước: hệ thống có tự dọn một số dữ liệu quá hạn.

## 1. Đăng nhập và quyền

- Mở `/quan-tri`, nhập email và mật khẩu của tài khoản quản trị. Mật khẩu chung `ADMIN_PASSWORD` không còn dùng.
- Tài khoản đầu tiên tạo từ `ADMIN_BOOTSTRAP_EMAIL` và `ADMIN_BOOTSTRAP_PASSWORD` trong `apps/api/.env` (chỉ khi chưa có tài khoản nào). Các tài khoản sau tạo ở mục **Tài khoản**.
- Sai mật khẩu 5 lần thì khóa 15 phút.
- Phiên hết hạn khi đang làm: hộp **Đăng nhập lại** hiện ra, đăng nhập xong thì nội dung đang gõ vẫn còn.
- Đổi mật khẩu của mình: **Đổi mật khẩu** ở thanh bên. Các thiết bị khác bị đăng xuất.

| Vai trò | Thấy các mục |
| --- | --- |
| Quản trị viên (`admin`) | Tất cả |
| Biên tập nội dung (`content`) | Bài viết, Số liệu thành tựu, Bản dịch, Bộ câu hỏi, Học và chứng nhận, Dữ liệu tự xóa, Giải pháp carbon |
| Vận hành (`ops`) | Yêu cầu tư vấn, Doanh nghiệp, Phản hồi, Dữ liệu tự xóa, Giải pháp carbon |

Danh sách nào có bộ lọc thì bộ lọc nằm trên địa chỉ trang, có thể gửi đường dẫn cho đồng nghiệp.

## 2. Khách hàng

| Mục | Làm được gì |
| --- | --- |
| Yêu cầu tư vấn | Tìm theo mã, tên, email, điện thoại (số điện thoại gõ liền hay có dấu cách, dấu chấm đều được); lọc loại, trạng thái, người phụ trách. Mở một yêu cầu để đổi trạng thái, ưu tiên, người phụ trách, hẹn gọi lại, kết quả, thêm ghi chú |
| Doanh nghiệp | Tìm theo tên, mã số thuế, email, điện thoại (số điện thoại gõ liền hay có dấu cách, dấu chấm đều được). Mở hồ sơ để xem thông tin, báo cáo, lịch sử đồng ý; sửa trạng thái chăm sóc, người phụ trách, ngày liên hệ tiếp theo, ghi chú |
| Phản hồi | Xem đánh giá gửi trực tiếp và qua thư mời, điểm trung bình |

Nút **Xuất CSV** và **Xuất Excel** tải đúng danh sách đang lọc (tối đa 10.000 dòng). Mỗi lần xuất được ghi nhật ký.

Ở mục **Doanh nghiệp**, hồ sơ sắp bị hệ thống tự dọn có nhãn **Tự xóa sau (ngày giờ)**. Hồ sơ đã xác minh email hoặc đã có dữ liệu chăm sóc (mục 7.1) không bị việc dọn tự động xóa; trang hồ sơ ghi ở dòng **Xác minh email**. Chọn **Chờ tự xóa** ở ô lọc **Tự xóa** để xem riêng các hồ sơ này, hạn gần nhất đứng đầu. File xuất có cột **Tự xóa sau**. Mở một hồ sơ như vậy sẽ thấy khung cảnh báo ghi lý do, những gì mất theo và cách giữ.

### 2.1 Tải báo cáo của doanh nghiệp

Dùng cho **Quản trị viên** và **Vận hành**.

1. Mở **Doanh nghiệp**, bấm tên doanh nghiệp.
2. Ở bảng **Báo cáo đã xuất**, bấm **Tải PDF** hoặc **Tải Word** trên dòng cần lấy.

| Trong bảng | Ý nghĩa |
| --- | --- |
| Đầy đủ, Bản nháp | **Bản nháp** là báo cáo được xuất khi doanh nghiệp chưa điền đủ |
| Tiếng Việt, Tiếng Anh… | Ngôn ngữ của báo cáo |
| Xóa sau (ngày giờ) | Lần xuất chưa gắn với email đã xác minh, được giữ 7 ngày. Cần giữ lâu hơn thì tải về trước thời điểm này |
| Không có nút Tải Word | Lần xuất đó chỉ có tệp PDF |

- Mọi lần xuất đều được lưu, không giới hạn số lượng. Lần xuất chỉ mất khi người dùng tự xóa, hoặc khi quá 7 ngày mà chưa gắn với email đã xác minh.
- Dung lượng lưu trữ tăng theo số lần xuất. Xem ở **Trạng thái và cài đặt** (mục 5.2), phần dung lượng theo loại.
- Mỗi lượt tải được ghi nhật ký. Báo cáo chứa thông tin của doanh nghiệp: chỉ tải khi cần và không chuyển cho người không liên quan.
- Quản trị không sửa, tải lên hay xóa riêng từng báo cáo.
- Từ giai đoạn 8, báo cáo tạo trên website công khai lưu ở hệ thống này và hiện ở đây. Báo cáo cũ trên Google Drive chỉ vào đây sau khi chuyển dữ liệu (GĐ 9).

### 2.1b Giữ lại doanh nghiệp, không tự xóa

Dùng khi bạn muốn giữ một doanh nghiệp chưa xác minh email (không để hệ thống xóa sau 7 ngày). Cả **Quản trị viên** và **Vận hành** thấy nút này.

1. Mở **Doanh nghiệp**, bấm tên doanh nghiệp.
2. Ở cột bên phải, khung **Giữ lại, không tự xóa**, bấm **Giữ lại, không tự xóa**.
3. Hồ sơ hiện thông báo "Đang giữ lại" và nhãn **Đang giữ lại** ở danh sách. Hồ sơ, báo cáo và bản xuất không bị tự xóa nữa, giống hồ sơ đã xác minh email. Không có hạn, giữ đến khi bạn bỏ.
4. Muốn bỏ: bấm **Bỏ giữ lại** rồi xác nhận. Hồ sơ quay lại quy tắc thường; báo cáo và bản xuất đã quá hạn của hồ sơ chưa xác minh sẽ bị xóa ở lần dọn kế tiếp (mỗi giờ).

Ở danh sách, ô lọc **Giữ lại** chọn **Đang giữ lại** để xem riêng các hồ sơ này. Nút này không thay thế nút **Xóa hồ sơ**.

### 2.2 Xóa hồ sơ doanh nghiệp

Chỉ **Quản trị viên** thấy mục này. Dùng khi doanh nghiệp yêu cầu xóa dữ liệu hoặc hồ sơ là dữ liệu rác.

1. Trước khi xóa theo yêu cầu, xác nhận người yêu cầu đúng là chủ hồ sơ. Cần giữ tệp nào thì tải về trước.
2. Mở **Doanh nghiệp**, bấm tên doanh nghiệp.
3. Ở cột bên phải, khung **Xóa hồ sơ**, bấm **Xóa hồ sơ**.
4. Đọc hộp xác nhận (tên doanh nghiệp, số báo cáo, số lần xuất) rồi bấm **Xóa vĩnh viễn**.

| Bị xóa | Được giữ |
| --- | --- |
| Hồ sơ, thông tin liên hệ, logo, lịch sử đồng ý, dữ liệu chăm sóc | Yêu cầu tư vấn và ghi chú của yêu cầu, kể cả thông tin liên hệ trong đó |
| Báo cáo, mọi lần xuất (PDF, Word), tệp minh chứng, bản nháp của các báo cáo đó | Phản hồi, đánh giá |
| | Tài khoản đăng nhập của người dùng và bản nháp không gắn báo cáo |

- **Không khôi phục được trên trang quản trị.** Tệp xóa hẳn khỏi máy chủ sau 7 ngày; bản sao lưu (nếu có) theo quy định sao lưu.
- Nếu khách yêu cầu xóa toàn bộ dữ liệu cá nhân, phần **Được giữ** chưa xóa được trên trang quản trị: báo bộ phận kỹ thuật.
- Mỗi lần xóa được ghi nhật ký.

## 3. Nội dung

### 3.1 Bài viết

- **Đăng bài mới** để soạn; **Lưu nháp** hoặc **Đăng bài**. Bài đã đăng có thể **Gỡ về nháp**.
- Đường dẫn (slug) tự tạo từ tiêu đề, sửa được; không trùng trong cùng một mục.
- Ảnh PNG, JPG, WEBP tối đa 3 MB. Gỡ ảnh khỏi bài hoặc xóa bài thì ảnh không còn dùng được dọn tự động.
- Rời trang khi chưa lưu sẽ được hỏi lại.

### 3.2 Số liệu thành tựu

Tối đa 8 số liệu, đổi thứ tự bằng nút lên, xuống. Xóa hết và lưu thì dải số liệu bị ẩn.

### 3.3 Bản dịch

- Chọn ngôn ngữ (Anh, Pháp, Trung), lọc theo tình trạng, tìm theo chữ nguồn hoặc bản dịch.
- Sửa một đoạn: bản sửa tay luôn được ưu tiên; bỏ bản sửa tay thì quay lại bản máy dịch.
- **Dịch phần còn thiếu**, **Thử lại đoạn bị lỗi**, **Dọn bản dịch không còn dùng**.
- Máy dịch cần `GEMINI_API_KEY` trong `apps/api/.env`. Không có khóa vẫn sửa tay được.
- Bản dịch của nội dung quản trị lưu trong cơ sở dữ liệu. Chữ cố định của giao diện (nút, nhãn, tiêu đề) lưu trong mã nguồn, chưa sửa được ở đây.

## 4. Bộ câu hỏi

### 4.1 Nguyên tắc

- Bộ câu hỏi có phiên bản: **Bản nháp** (sửa được), **Đang xuất bản** (chỉ xem, khảo sát đang dùng), **Đã lưu trữ** (chỉ xem).
- Mỗi lần chỉ một bản đang xuất bản. Báo cáo đã tạo giữ phiên bản đã dùng.
- Mọi chỉnh sửa làm trên bản nháp, khảo sát chỉ đổi khi bấm **Xuất bản**.
- Có hai cách sửa, dùng cách nào cũng được: sửa trực tiếp trên trang (4.3), hoặc tải file Excel về sửa rồi nhập lại (4.5).

### 4.2 Lần đầu

Nếu danh sách phiên bản còn trống, bấm **Nhập từ Excel** rồi chọn một trong hai cách:

- **Đã có bộ câu hỏi trên Google Sheet cũ:** trong Google Sheet chọn **Tệp → Tải xuống → Microsoft Excel (.xlsx)**, chọn file đó, bấm **Kiểm tra file** → **Nhập thành bản nháp**.
- **Soạn từ đầu:** bấm **Tải file mẫu trống**, điền theo tab **Hướng dẫn** trong file, rồi nhập lại.

Sau đó mở bản nháp → **Kiểm tra & xuất bản**.

### 4.3 Sửa câu hỏi trên trang

1. Bấm **Sửa bộ câu hỏi**. Hệ thống mở bản nháp đang có, hoặc tạo bản nháp mới từ bản đang xem.
2. Chọn tab (Hồ sơ, Chung, 8 ngành). Có ô tìm, bộ lọc duyệt và mức khai báo; bộ lọc triển khai nằm trong **Lọc nâng cao**.
3. Bấm vào câu cần sửa, sửa ở khung bên phải, bấm **Lưu câu hỏi** hoặc Ctrl+S.

| Muốn làm | Cách làm |
| --- | --- |
| Thêm câu | **Thêm câu hỏi**; mã câu để trống thì tự cấp |
| Nhân bản | Mở câu → **Nhân bản** |
| Chèn đúng chỗ, đổi thứ tự | Ô **Vị trí trong tab**, hoặc nút lên, xuống trong danh sách |
| Ẩn tạm | Đổi **Trạng thái duyệt** khác `Đã duyệt` |
| Loại bỏ nhưng còn lưu | Trạng thái `Loại bỏ` |
| Xóa hẳn | **Xóa câu**, hoặc tích nhiều câu rồi xóa |
| Duyệt hàng loạt | Tích các câu → đổi trạng thái duyệt, mức khai báo, bắt buộc, triển khai → **Áp dụng** |
| Ghi tình trạng triển khai, nguồn tham chiếu | Mục **Nâng cao** (chỉ để theo dõi công việc, không đổi khảo sát) |

Khi duyệt một câu mà để trống người duyệt và ngày duyệt, hệ thống tự điền tên bạn và ngày hôm nay.

Các quy tắc tự động:

- Nhóm câu hỏi tự tạo theo **Chủ đề** (mỗi nhóm lưu nháp tối đa 5 câu); không cần tạo hay đổi tên nhóm.
- Mã câu đã từng xuất bản không đổi được, vì câu trả lời lưu theo mã.
- Loại trả lời quyết định bộ lựa chọn và cách kiểm tra dữ liệu (thay các cột `option_set_id`, `validation_rule` của tab 12).
- Mức `Mở rộng` chỉ hỏi doanh nghiệp từ 50 người.
- Một số câu có cảnh báo vì báo cáo đang đọc theo mã; xóa hoặc ẩn sẽ làm báo cáo thiếu dữ liệu.

### 4.4 Xuất bản

**Kiểm tra & xuất bản** liệt kê lỗi (phải sửa), lưu ý (đọc rồi quyết định) và số câu thêm mới, có sửa, đã bỏ so với bản đang dùng. Bấm vào một dòng để mở câu đó. Hết lỗi mới bấm được **Xuất bản**.

Muốn quay lại bản cũ: mở bản **Đã lưu trữ** → **Xuất bản lại**.

### 4.5 Sửa bằng Excel

#### Lấy file

| Nút | Ở đâu | File nhận được |
| --- | --- | --- |
| **Tải Excel** | Mỗi phiên bản trong danh sách và trong trang sửa | Toàn bộ câu hỏi của phiên bản đó |
| **Tải bản nháp đang sửa**, **Tải bộ câu hỏi đang dùng** | Hộp **Nhập từ Excel** | Như trên |
| **Tải file mẫu trống** | Hộp **Nhập từ Excel** | File đúng mẫu, chưa có câu nào |

File gồm tab **Hướng dẫn** và 10 tab câu hỏi từ `01 Hồ sơ` đến `10 Khác`. Ô có danh sách chọn thì chọn trong danh sách.

Màu tiêu đề cột:

- **Nền đỏ gạch** (Trụ cột, Câu hỏi): bắt buộc điền ở mọi dòng có câu hỏi. Tab Hồ sơ chỉ có Câu hỏi.
- **Nền xanh đậm** (các cột còn lại): được để trống. Riêng Mã câu chỉ để trống ở câu mới.
- Cột tên **Bắt buộc** hỏi doanh nghiệp có phải trả lời câu đó không, không phải bạn có phải điền cột đó không.

| Cột | Ghi chú |
| --- | --- |
| Mã câu | Câu mới thì để trống, hệ thống tự cấp |
| Trụ cột | Bắt buộc. Tab Hồ sơ không có cột này |
| Câu hỏi | Bắt buộc |
| Loại trả lời | Để trống: tab Hồ sơ là Văn bản, tab khác là Thực hành |
| Bắt buộc, Mức khai báo, Trạng thái duyệt | Để trống: Có, Cơ bản, Chờ duyệt |
| Chủ đề, Hướng dẫn điền, Bằng chứng gợi ý, Gợi ý cải thiện, Đơn vị, Góp ý | Được để trống |
| Người duyệt, Ngày duyệt | Câu mới được duyệt mà để trống thì tự điền người nhập và ngày nhập |

#### Cách sửa

| Muốn làm | Trong file |
| --- | --- |
| Sửa câu | Sửa ngay trên dòng, giữ nguyên Mã câu |
| Thêm câu | Viết một dòng mới ở đúng tab, để trống Mã câu |
| Xóa câu | Xóa cả dòng |
| Ẩn tạm | Đổi Trạng thái duyệt |
| Đổi thứ tự | Di chuyển cả dòng |

Không đổi tên tab, không đổi tên hoặc xóa cột.

#### Nhập lại

1. **Nhập từ Excel** → chọn file → **Kiểm tra file**. Lỗi được chỉ rõ tab và số dòng.
2. Đọc số câu **Thêm mới**, **Có sửa**, **Đã bỏ**.
3. Bấm **Nhập thành bản nháp** (hoặc **Thay bản nháp** nếu đã có bản nháp).
4. Mở bản nháp → **Kiểm tra & xuất bản**.

Lưu ý:

- File nhập lên **thay toàn bộ** bộ câu hỏi của bản nháp. Câu không còn trong file sẽ bị bỏ. Nếu sau khi tải file bạn lại sửa trên trang, những sửa đổi đó cũng bị file ghi đè.
- Sau khi nhập, muốn sửa tiếp bằng Excel thì tải file mới về để có mã của các câu vừa thêm.
- Dữ liệu không có trong file (tình trạng triển khai, nguồn tham chiếu, cấu hình kỹ thuật) được giữ theo mã câu.
- Để trống **Số phiên bản** (mục Tùy chọn) thì hệ thống ghi vào bản nháp đang có, hoặc tạo số phiên bản mới. Số đã xuất bản hoặc lưu trữ không ghi đè được.
- File tải từ Google Sheet cũ vẫn nhập được. Riêng với file này, nếu không nhập số phiên bản thì hệ thống lấy số ghi trong file.

#### File kỹ thuật (chỉ quản trị viên)

Cuối trang sửa bộ câu hỏi có mục **File kỹ thuật** → **Tải file kỹ thuật**. File theo định dạng Google Sheet cũ, có tab 01–10, `12 Logic cho Bình`, `18 Quy tắc minh chứng`, `19 Ca mẫu kiểm thử AI`. Chỉ dùng khi lập trình viên cần sửa ba tab cuối; sửa xong nhập lại bằng **Nhập từ Excel**.

- Tab 12: cấu hình của từng câu (định tuyến theo ngành, loại dữ liệu, trạng thái triển khai).
- Tab 18 và 19: dữ liệu quy tắc minh chứng và ca thử AI từ bản Sheet cũ. Khảo sát, báo cáo và tính năng AI kiểm tra minh chứng (mục 10) hiện không đọc hai tab này.

### 4.6 Khác với Google Sheet

| Việc | Trang quản trị |
| --- | --- |
| Tab 18, 19 | Dữ liệu được giữ nhưng không sửa trên trang; chỉ sửa qua file kỹ thuật |
| Các tab 00, 11, 13, 14, 15, 16, 17 | Không lưu và không sửa được ở đây (website không đọc các tab này). Giữ file Sheet gốc để tra cứu; các file tải về không có các tab này |
| Câu hỏi thêm theo lĩnh vực phụ, hoạt động đặc thù | Đã áp dụng từ giai đoạn 8: doanh nghiệp chọn lĩnh vực phụ hoặc hoạt động đặc thù sẽ thấy thêm câu của nhóm đó, nên có thể thấy nhiều câu hơn trước |
| Lịch sử sửa từng ô, hoàn tác như Sheet | Không có. Có phiên bản: xóa bản nháp để bỏ mọi sửa đổi, hoặc xuất bản lại bản cũ |
| Nhiều người sửa cùng lúc | Được, nhưng hai người cùng sửa một ô thì người lưu sau thắng |
| Thêm lĩnh vực (ngành) mới | Cần lập trình viên, như trước |

## 5. Hệ thống (chỉ quản trị viên)

### 5.1 Tài khoản

Thêm tài khoản, đổi họ tên, vai trò, đặt lại mật khẩu, tắt **Đang hoạt động**. Không xóa tài khoản để giữ lịch sử. Hệ thống không cho vô hiệu hóa quản trị viên cuối cùng.

### 5.2 Trạng thái và cài đặt

| Phần | Nội dung |
| --- | --- |
| Cài đặt | Số ngày sau khi xuất báo cáo thì mời đánh giá (1–29); email nhận thông báo yêu cầu mới. Để trống thì dùng mặc định (5 ngày; `ADMIN_NOTIFY_EMAIL`) |
| Việc nền | Giải thích từng việc, lần chạy gần nhất, đã dọn bao nhiêu, nút **Chạy ngay** (chỉ dọn dữ liệu đã quá hạn) |
| Thư | Thư gửi lỗi, đang chờ, đã gửi. **Gửi lại** hoặc **Xóa** thư lỗi. Thư chứa mã OTP không gửi lại được |
| Tệp lưu trữ | Tệp bị mất trên đĩa, tệp thừa (xóa được nếu cũ hơn 24 giờ), tệp đang chờ dọn, dung lượng theo loại |

### 5.3 Lịch sử thao tác theo từng mục

Mỗi trang quản trị có nút **Lịch sử** ở đầu trang (chỉ tài khoản vai trò Quản trị viên thấy). Bấm vào sẽ mở danh sách thao tác chỉ của mục đó, ví dụ Bài viết cho biết ai đã tạo, sửa hoặc xóa bài.

- Mỗi dòng gồm: hành động, thời điểm, người thực hiện (tên và email), và chi tiết ngắn (mã câu hỏi, trường đã sửa…).
- Lọc theo người thực hiện, hành động và khoảng ngày (tính theo giờ Việt Nam). Mỗi trang 20 dòng.
- Các mục có lịch sử: Yêu cầu tư vấn, Doanh nghiệp, Phản hồi, Bài viết, Số liệu thành tựu, Bản dịch, Bộ câu hỏi, Học và chứng nhận, Chấm bài thực hành, Chứng nhận đã cấp, Tài khoản (kể cả đăng nhập, đăng xuất, đổi mật khẩu), Trạng thái và cài đặt, Dữ liệu tự xóa. Mục Giải pháp carbon chưa lưu dữ liệu nên chưa có.
- Lịch sử chỉ đọc, không sửa hoặc xóa được từ trang quản trị.

## 6. Giải pháp carbon

Hai trang **Trồng rừng** và **Tín chỉ carbon** là bản mẫu, chưa lưu dữ liệu. Nay phải đăng nhập mới xem được.

## 7. Dữ liệu tự xóa

Trên trang quản trị: mục **Dữ liệu tự xóa** ở thanh bên, mọi tài khoản đều xem được. Mục này ghi cùng nội dung dưới đây và, với quản trị viên và vận hành, số hồ sơ doanh nghiệp đang chờ tự xóa.

Dữ liệu quá hạn được hệ thống tự dọn, đó không phải lỗi. **Dữ liệu đã dọn không khôi phục được trên trang quản trị.** Nếu mất thứ không nằm trong các trường hợp dưới đây, hãy báo quản trị viên.

### 7.1 Doanh nghiệp và báo cáo

**Xác minh email** là bước người làm khảo sát nhập mã 6 số gửi tới email của họ, thực hiện trong 7 ngày sau khi xuất báo cáo. Quá hạn thì phải xuất lại báo cáo rồi mới xác minh được. Quản trị không làm thay được.

**Dữ liệu chăm sóc** là một trong bốn thứ ở khung **Chăm sóc khách hàng** của hồ sơ:

- Trạng thái chăm sóc khác **Mới**.
- Ghi chú chăm sóc.
- Người phụ trách.
- Ngày liên hệ tiếp theo.

**Hồ sơ đã xác minh email** là hồ sơ từng có báo cáo được xác minh. Đây là khách hàng thật: hệ thống **không bao giờ tự xóa**, kể cả khi người dùng đã xóa hết báo cáo.

**Hồ sơ đang giữ lại** là hồ sơ được bấm **Giữ lại, không tự xóa** (mục 2.1b): hồ sơ, báo cáo và bản xuất đều không bị tự xóa cho đến khi bỏ giữ.

Hồ sơ chưa xác minh nhưng có dữ liệu chăm sóc thì việc dọn tự động **chỉ xóa báo cáo quá hạn, giữ lại hồ sơ**. Trang hồ sơ ghi rõ **Hồ sơ này được giữ lại vì đã có dữ liệu chăm sóc**.

| Dữ liệu | Khi nào bị xóa | Mất những gì | Muốn giữ thì làm gì |
| --- | --- | --- | --- |
| **Hồ sơ doanh nghiệp** | Chỉ khi chưa xác minh email, chưa có dữ liệu chăm sóc và không còn báo cáo nào (hai dòng dưới) | Hồ sơ biến khỏi danh sách, cùng thông tin liên hệ, logo và lịch sử đồng ý. Yêu cầu tư vấn và phản hồi vẫn còn nhưng không còn gắn với hồ sơ | Trước hạn, doanh nghiệp xác minh email, hoặc lưu dữ liệu chăm sóc cho hồ sơ, hoặc bấm Giữ lại, không tự xóa |
| Bản xuất báo cáo chưa xác minh email | 7 ngày sau khi xuất | Tệp PDF, Word và câu trả lời của lần xuất đó | Xác minh email, hoặc bấm Giữ lại, không tự xóa, hoặc tải tệp về trước hạn |
| Báo cáo chưa xuất lần nào, chưa xác minh | 7 ngày sau khi khai thông tin doanh nghiệp | Mã báo cáo đã cấp và dữ liệu đi kèm | Xuất báo cáo rồi xác minh email, hoặc bấm Giữ lại, không tự xóa |
| Bản nháp khảo sát lưu trên hệ thống | 12 tháng không cập nhật | Câu trả lời đang làm dở | Người dùng mở và lưu lại |

Ví dụ: doanh nghiệp xuất báo cáo ngày 1/12 và không xác minh email. Danh sách hiện nhãn **Tự xóa sau 8/12**. Nếu ngày 5/12 họ xuất thêm một lần, hạn của hồ sơ lùi thành 12/12 (bản ngày 1/12 vẫn bị xóa ngày 8/12). Nếu ngày 6/12 bạn ghi chú vào hồ sơ, nhãn biến mất: ngày 8/12 và 12/12 hai bản xuất vẫn bị xóa, còn hồ sơ được giữ.

Bỏ giữ một hồ sơ: đưa trạng thái về **Mới**, xóa ghi chú, người phụ trách và ngày liên hệ. Nếu hồ sơ không còn báo cáo nào, nó sẽ tự xóa sau 7 ngày kể từ lúc lưu; trong thời gian đó nhập lại dữ liệu chăm sóc là giữ được.

### 7.2 Bài viết, ảnh và bản dịch

| Dữ liệu | Khi nào bị xóa | Ghi nhớ |
| --- | --- | --- |
| Ảnh đã tải lên nhưng bài chưa được lưu | 24 giờ sau khi tải lên | Thêm ảnh xong bấm **Lưu nháp** hoặc **Đăng bài** |
| Ảnh đã gỡ khỏi bài, hoặc thuộc bài đã xóa | Ngừng dùng ngay nếu không bài nào khác dùng, xóa hẳn sau 7 ngày | Giữ ảnh gốc trên máy của bạn |
| Bản dịch máy của đoạn chữ không còn dùng | Mỗi ngày | Bản sửa tay luôn được giữ; đoạn chữ dùng lại thì được dịch lại |

### 7.3 Dữ liệu kỹ thuật

| Dữ liệu | Khi nào bị xóa |
| --- | --- |
| Dòng thư đã gửi trong danh sách (thư đã tới người nhận không bị ảnh hưởng) | Sau 30 ngày, dọn mỗi tuần một lần |
| Mã xác nhận email | 1 ngày sau khi hết hạn hoặc đã dùng |
| Phiên đăng nhập đã hết hạn | Dọn mỗi giờ |
| Bộ đếm chống thao tác dồn dập | Sau 2 ngày |

### 7.4 Không bao giờ tự xóa

Báo cáo đã xác minh email (chỉ mất khi người dùng tự xóa hoặc quản trị viên xóa hồ sơ); hồ sơ doanh nghiệp đã xác minh email (chỉ quản trị viên xóa được); hồ sơ doanh nghiệp đã có dữ liệu chăm sóc (việc dọn tự động không xóa hồ sơ); yêu cầu tư vấn và ghi chú; phản hồi; bài viết (kể cả nháp) và số liệu; bản dịch sửa tay; mọi phiên bản bộ câu hỏi; tài khoản; nhật ký thao tác; thư gửi lỗi.

### 7.5 Chỉ mất khi có người bấm xóa

Bài viết (lượt thích mất theo); bản nháp bộ câu hỏi và câu hỏi trong bản nháp (nhập Excel trùng số phiên bản một bản nháp sẽ thay bản nháp đó); thư gửi lỗi và tệp thừa; báo cáo, minh chứng, bản nháp do người dùng tự xóa (hồ sơ doanh nghiệp đã xác minh vẫn được giữ); hồ sơ doanh nghiệp do quản trị viên xóa (mục 2.2).

### 7.6 Lưu ý

- Việc dọn chạy theo lịch nên dữ liệu có thể còn thêm một thời gian ngắn sau hạn.
- Tệp của dữ liệu đã dọn còn trên máy chủ thêm 7 ngày. Cần lấy lại một tệp thì báo bộ phận kỹ thuật ngay trong thời gian này; cách này không đưa hồ sơ đã xóa trở lại danh sách.
- Các quy tắc trên áp dụng cho mọi báo cáo tạo trên website từ giai đoạn 8. Báo cáo cũ còn trên Google Drive chưa nằm trong hệ thống này.

## 8. Học và chứng nhận (`/quan-tri/hoc-tap`)

### 8.1 Soạn và xuất bản nội dung

Quyền: `admin`, `content`. Nội dung học được soạn ngay trên web, hoặc nhập từ file Excel (tab LEVEL_1 đến LEVEL_5, HOC_LIEU, CAU_HINH, BAI_THUC_HANH, RUBRIC), không dùng Google Sheet.

**Luồng làm việc gợi ý.** (a) Bấm **Tải file mẫu** để lấy file Excel đúng định dạng (có tab HUONG_DAN và danh sách chọn sẵn), hoặc mở một phiên bản rồi bấm **Tải Excel** để lấy nội dung hiện có. (b) Sửa trong Excel rồi **Nhập từ Excel**, hoặc bỏ qua Excel và sửa trực tiếp trong bản nháp. (c) Tải ảnh và video, duyệt câu, kiểm tra khung Lỗi. (d) **Xuất bản**. Muốn sửa bản đang dùng: mở bản đó, bấm **Tạo bản nháp để sửa** (chỉ tạo được khi chưa có bản nháp nào), sửa rồi xuất bản lại. Bản đã xuất bản hoặc lưu trữ chỉ xem, không sửa.

1. **Nhập từ Excel**: chọn file, tùy chọn đặt tên phiên bản và ghi chú. File chỉ được nhập khi không còn lỗi (mã câu trùng, đáp án ngoài A đến D, mã học liệu không có trong HOC_LIEU, thiếu ma trận đề, thiếu câu ngành Level 4...). Mỗi lần nhập thay **bản nháp** đang có; ảnh/video đã tải được giữ theo mã.
2. Cột **Nhóm năng lực** (ENVIRONMENT, SOCIAL, GOVERNANCE, DATA_EVIDENCE, REPORTING_ACTION) thêm vào các tab LEVEL. Production chỉ xuất bản khi mọi câu dùng được đã có nhóm.
3. Trang chi tiết bản nháp: bảng số câu theo cấp, danh sách học liệu. **Tải tệp** cho từng mã (ảnh PNG/JPG/WEBP, video MP4 H.264 hoặc WEBM, tối đa 50 MB). Bốn video bắt buộc ghi nhãn “Bắt buộc”.
4. Khung **Lưu ý/Lỗi** cho biết còn thiếu gì. Nút **Xuất bản** chỉ bật khi hết lỗi. Production chỉ nhận câu “Đã duyệt”.
5. Xuất bản bản mới giữ tiến độ học viên nếu tệp học liệu không đổi; đổi tệp thì học viên phải xem lại học liệu đó.

Trang chi tiết bản nháp có 5 thẻ:

| Thẻ | Làm được gì |
| --- | --- |
| Tổng quan | Khung Lỗi/Lưu ý và bảng số câu theo cấp (đã duyệt, thiếu nhóm năng lực, cấp đang mở) |
| Câu hỏi | Lọc theo cấp, trạng thái, cụm, nhóm năng lực, tìm theo mã hoặc nội dung. **Thêm**, **sửa**, **xóa** câu. Chọn nhiều câu rồi đổi trạng thái hoặc gán nhóm năng lực hàng loạt. Duyệt một câu thì hệ thống ghi tên người duyệt và ngày. Sửa nội dung (câu hỏi, lựa chọn, đáp án, giải thích) của câu đã duyệt mà không chọn lại trạng thái thì câu về “Chờ duyệt” để duyệt lại. Câu hình ảnh hoặc video: chọn học liệu có sẵn, hoặc bấm **Tải ảnh hoặc video mới cho câu này** để chọn tệp từ máy, hệ thống tự tạo học liệu, tải tệp lên và gán cho câu (hủy hoặc đổi sang học liệu khác thì tệp vừa tải được dọn) |
| Học liệu | Thêm, sửa tên, mô tả, thời lượng, trạng thái, đánh dấu video bắt buộc; tải hoặc thay tệp; xóa (không xóa được học liệu đang được câu hỏi dùng hoặc đang bắt buộc) |
| Thực hành | Thêm, sửa, xóa bài thực hành và tiêu chí chấm (tổng trọng số bằng 100, mỗi cấp và mỗi ngành Level 4 một bài) |
| Cấu hình | **Cấp học viên được đăng ký học và thi** (học viên tự chọn cấp, không cần đạt cấp trước; từ Level 2 phải có bài thực hành mới xuất bản được), **điểm đạt** cả bài và riêng phần cách dùng nền tảng, thời gian chờ thi lại, thời gian xem ảnh, tỷ lệ xem video, tốc độ xem tối đa, **cấu trúc đề thi** từng cấp (số câu ESG, số câu cách dùng nền tảng, thời gian làm bài). Cột **Ghi chú nội bộ** chỉ để quản trị viên nhớ, học viên không thấy và không ảnh hưởng chấm. Mỗi ô có câu giải thích ngay dưới nhãn |

Mọi thao tác sửa đều ghi nhật ký (không ghi nội dung câu). Trong file Excel, cấp đang mở nằm ở dòng `open_levels` của tab CAU_HINH (ví dụ `1|2|3|4|5`); file không có dòng này thì chỉ Level 1 mở.

**Sau khi nhập file lên (checklist đưa nội dung lên production).**

1. Bấm **Sửa** ở bản nháp vừa nhập. Cột Câu hỏi và Học liệu ở danh sách hiện đúng số câu và số học liệu đã nhập.
2. Thẻ **Tổng quan**: đọc khung Lỗi/Lưu ý. Mọi dòng Lỗi phải hết thì nút **Xuất bản** mới bật.
3. Thẻ **Học liệu**: tải tệp cho từng mã còn nhãn “chưa có tệp” (ảnh PNG/JPG/WEBP, video MP4 H.264 hoặc WEBM, tối đa 50 MB).

**Học liệu của từng cấp lấy từ đâu:** không có chỗ gán trực tiếp. Mỗi cấp học = các video bắt buộc chung (tab Cấu hình) + học liệu mà câu hỏi của cấp đó dùng ở mục “Video phải xem trước khi thi”, hoặc ở “Học liệu của câu” khi bật “Học viên phải học xong…”. Xem kết quả ở khối “Học viên sẽ học gì ở từng cấp” (tab Tổng quan) và cột “Dùng ở cấp nào” (tab Học liệu). Học liệu không câu nào dùng sẽ có cảnh báo khi xuất bản.
4. Thẻ **Câu hỏi**: gán **Nhóm năng lực** cho các câu còn thiếu (lọc Nhóm năng lực = “Chưa có”, bấm **Chọn cả N câu đang lọc**, chọn nhóm, **Áp dụng**). Sau khi rà nội dung, lọc trạng thái “Chờ duyệt”, **Chọn cả N câu đang lọc**, đổi trạng thái “Đã duyệt”, **Áp dụng**. Production chỉ dùng câu “Đã duyệt”.
5. Thẻ **Cấu hình**: tick cấp muốn mở (file Excel không có dòng `open_levels` thì chỉ Level 1 mở), kiểm tra ngưỡng đạt và ma trận đề.
6. Thẻ **Tổng quan** hết Lỗi thì bấm **Xuất bản**. Có thể xuất bản chỉ Level 1 trước rồi mở thêm cấp sau bằng **Tạo bản nháp để sửa**.

### 8.2 Chứng nhận đã cấp (`/quan-tri/hoc-tap/chung-nhan`)

Tra theo mã hoặc tên, lọc theo trạng thái. Chỉ quản trị viên bấm **Thu hồi** (bắt buộc nhập lý do, có nhật ký). Chứng nhận bị thu hồi vẫn mở được trang xác minh nhưng hiện "đã thu hồi"; người học được thi lại. Việc nền mới: tự nộp bài quá hạn (2 phút/lần) và xóa lượt thi trống quá 30 ngày (xem **Dữ liệu tự xóa**).

### 8.3 Chấm bài thực hành (`/quan-tri/hoc-tap/thuc-hanh`)

Hàng đợi lọc theo trạng thái và tìm theo tên hoặc email. Mở bài để xem tóm tắt, liên kết, tệp; chấm từng tiêu chí 0 đến 4 (tổng điểm hiện ngay), chọn quyết định Duyệt, Yêu cầu sửa hoặc Từ chối. Duyệt chỉ được khi đủ 80 điểm và mọi tiêu chí bắt buộc từ 2; yêu cầu sửa và từ chối phải có nhận xét từ 10 ký tự. Duyệt xong hệ thống tự cấp chứng nhận và gửi thư kết quả. Quyết định không sửa được sau khi lưu.

### 8.4 Thống kê học tập (`/quan-tri/hoc-tap/thong-ke`)

Theo từng cấp: số ghi danh, lượt thi, tỷ lệ đạt, điểm trung bình, chứng nhận đã cấp và thu hồi; thực hành đang chờ, thời gian chấm trung bình, bài chờ lâu nhất; số chứng nhận cấp mỗi ngày trong 30 ngày.

### 8.5 Bản dịch nội dung học tập

Trong trang chi tiết phiên bản học tập có thẻ **Bản dịch**. Thẻ liệt kê toàn bộ chữ học viên đọc (câu hỏi, đáp án, học liệu, bài thực hành) và tình trạng dịch sang tiếng Anh, Pháp, Trung.

1. Bấm **Dịch phần còn thiếu** để máy dịch (cần khóa dịch trên máy chủ). Nếu chưa có khóa, vẫn sửa tay được.
2. Lọc “Chưa dịch” để xem đoạn còn thiếu, hoặc tìm theo chữ.
3. Bấm **Sửa** để gõ bản dịch riêng. Bản sửa tay luôn được ưu tiên hơn bản máy.
4. Đoạn chưa dịch sẽ hiện bằng tiếng Việt cho học viên. Trang Tổng quan có cảnh báo số đoạn còn thiếu, nhưng không chặn xuất bản.

Bản dịch dùng chung cho mọi phiên bản và cho trang Bản dịch chung: câu giống nhau chỉ phải dịch một lần.

### 8.6 Nhận xét chấm bài và chứng nhận đa ngôn ngữ

- Nhận xét bạn viết khi chấm bài thực hành sẽ xuất hiện ở trang **Bản dịch** (hệ thống) để dịch máy hoặc sửa tay; học viên chọn en, fr, zh sẽ thấy bản dịch, chưa dịch thì thấy tiếng Việt. Viết nhận xét ngắn, rõ ý để dịch chính xác.
- File PDF chứng nhận tự đổi theo ngôn ngữ học viên đang chọn, không cần cấu hình gì ở trang quản trị.

### 8.7 Ảnh và video riêng cho từng ngôn ngữ

1. Vào bản nháp, thẻ **Học liệu**, bấm biểu tượng quả địa cầu ở dòng học liệu (ảnh chụp màn hình hoặc video có chữ).
2. Với Tiếng Anh, Tiếng Pháp hoặc Tiếng Trung, bấm **Tải tệp riêng** và chọn tệp cùng loại (ảnh PNG, JPG, WEBP hoặc video MP4, WEBM).
3. Cột **Theo ngôn ngữ** hiện EN, FR, ZH cho ngôn ngữ đã có tệp riêng. Ngôn ngữ chưa có và tiếng Việt dùng tệp chung.
4. Muốn quay về tệp chung, bấm biểu tượng thùng rác ở ngôn ngữ đó.
5. Video riêng nên cùng nội dung và độ dài tương đương với video chung.
6. Chỉ làm được trên bản nháp. Bản đã xuất bản cần bấm **Tạo bản nháp để sửa** trước; các tệp riêng được mang sang bản nháp.

### 8.8 Học viên chưa xác nhận email (19/12/2026)

Học viên có thể học, thi và nộp thực hành mà chưa nhập email; email chỉ được hỏi khi họ tải chứng nhận. Trong hàng đợi chấm thực hành, người chưa xác nhận hiện "(chưa xác nhận email)" và không nhận thư kết quả (kết quả xem tại trang thực hành). Học viên cũng được thi mà chưa học xong học liệu. Công việc hệ thống `cleanup-guests` tự xóa tài khoản khách quá 45 ngày và hết phiên.

## 9. Nội dung bổ sung

### 9.1 Chuẩn tham chiếu (19/12/2026)

Menu Nội dung → **Chuẩn tham chiếu** quản lý logo và thông tin các chuẩn (GRI, OECD, UNGC, GHG Protocol, ILO, COSO...) hiện ở trang Tạo báo cáo.

- **Danh sách chuẩn:** mỗi chuẩn có logo (PNG/JPG/WEBP, tối đa 3 MB, tỉ lệ khuyến nghị 2:1, ví dụ 800 × 400 px, cắt sát viền, nền trắng hoặc trong suốt; sai tỉ lệ vẫn hiện nguyên vẹn, ảnh co vừa ô cùng kích thước với các logo khác, không có khung viền nên nên tách nền trong suốt), tên, tên đầy đủ, mô tả ngắn, ba tab chữ (Tổng quan, Phạm vi áp dụng, Lợi ích; dòng trống tách đoạn, dòng bắt đầu bằng "- " thành gạch đầu dòng) và tối đa 6 liên kết https cho tab Tài liệu tham khảo.
- **Vị trí hiển thị:** hai lớp logo. Lớp 1 ("Dòng dưới phần giới thiệu"): chỉ logo, nằm dưới chữ "Chuẩn và khung tham chiếu" ở phần giới thiệu trang Tạo báo cáo; chỉ hiện logo (không khung viền), mỗi logo trong ô cùng kích thước, nằm cùng dòng với chữ "Chuẩn và khung tham chiếu:", rộng tối đa 56rem (từ 27/12/2026, không còn bị giới hạn bằng đoạn giới thiệu nên 4 logo vẫn nằm một hàng ở màn hình máy tính; điện thoại xếp 4 logo mỗi hàng), nhiều logo hơn thì tự xuống dòng. Lớp 2: ba khung Môi trường, Xã hội, Quản trị, hiện ngay dưới tiêu đề "Bộ câu hỏi đánh giá ESG" và đổi theo tab đang chọn (tối đa 5 logo mỗi hàng, hàng thiếu tự căn giữa, có tên và mô tả dưới logo, logo không khung viền, ô cùng kích thước). Bấm logo hoặc "Tìm hiểu chi tiết các chuẩn" mở khung thông tin 4 tab. Không giới hạn số chuẩn và số logo ở mỗi vị trí (bỏ giới hạn 21/12/2026); riêng mỗi chuẩn vẫn tối đa 6 liên kết. Trong khung thông tin, hàng 4 tab cuộn ngang khi màn hình hẹp. Chữ trong khung thông tin ở tiếng Anh, Pháp, Trung dài hơn bản tiếng Việt vẫn hiển thị đầy đủ (giới hạn ký tự chỉ áp dụng khi quản trị viên nhập, từ 22/12/2026). Logo cách đoạn giới thiệu và cách nhau rộng hơn. "Tham chiếu bổ sung" chưa hiển thị.
- Một chuẩn dùng được ở nhiều vị trí. Xóa chuẩn thì tự bỏ khỏi mọi vị trí. Logo bị thay hoặc bỏ được dọn tự động; logo tải lên mà chưa lưu bị xóa sau thời gian giữ file chưa dùng.
- Chữ nhập ở đây được dịch ở mục Bản dịch như các nội dung khác; chữ cố định (tiêu đề, tên tab) nằm trong code.

### 9.2 Khách hàng và đối tác tiêu biểu (22/12/2026)

Menu Nội dung → **Khách hàng và đối tác** quản lý khối "Khách hàng & đối tác tiêu biểu" hiện ở đầu trang Về ESG Report Online, trên cả ba tab Thành tựu, Báo chí và Truyền hình, Tin tức (không hiện ở trang chi tiết bài viết).

- **Tab ngành nghề:** thêm, sửa tên, xóa, đổi thứ tự bằng mũi tên lên, xuống. Không giới hạn số tab. Tên tab tối đa 60 ký tự, nhập tiếng Việt, được dịch ở mục Bản dịch. Tab chưa có logo không hiện trên website; không có tab nào thì cả khối ẩn.
- **Logo trong tab:** nút **Thêm logo** chọn được nhiều ảnh cùng lúc, mỗi ảnh thành một logo, tên đơn vị lấy từ tên tệp (sửa được). Bấm ảnh nhỏ để đổi ảnh khác; mũi tên đổi thứ tự (trái sang phải, xuống hàng); thùng rác để xóa. Không giới hạn số logo. Tên đơn vị chỉ làm chữ mô tả ảnh, không hiện trên website.
- **Ảnh:** PNG, JPG hoặc WEBP, tối đa 3 MB. Khuyến nghị ngang tỉ lệ 2:1 (ví dụ 600 × 300 px, rộng tối thiểu 300 px), cắt sát viền, nền trong suốt hoặc trắng. Logo hiện trong ô cố định, tự co vừa, không cắt hay méo; ảnh vuông hoặc quá dài hiện nhỏ hơn.
- **Hiển thị:** hàng tab cuộn ngang khi hẹp (thanh cuộn mảnh), logo xếp 2, 4, 6, 8 cột tùy bề rộng và tự căn giữa hàng cuối. Tiêu đề khối cố định trong 4 ngôn ngữ; không có dòng tiếng Anh dưới tiếng Việt vì website tự đổi ngôn ngữ.
- Chỉ lên website sau khi bấm **Lưu** (chậm tối đa khoảng 1 phút). Logo gỡ khỏi cấu hình bị đánh dấu xóa; logo đang dùng không bị việc dọn ảnh tự động đụng tới; logo tải lên mà chưa lưu bị xóa sau 24 giờ.

Khung **Giao diện trên trang web** chọn cách hiện: **Chia tab theo ngành nghề** (khi đã có nhiều logo) hoặc **Hiện tất cả logo** (khi còn ít logo, website hiện mọi logo cùng lúc, không chia tab). Trang quản trị luôn chia tab ngành nghề và đổi thứ tự như cũ. Logo giãn cách rộng hơn từ 25/12/2026.

### 9.3 Chuyên mục bài viết (25/12/2026)

Menu Nội dung → **Chuyên mục bài viết**: thêm, đổi tên, đổi thứ tự (mũi tên lên, xuống) và xóa chuyên mục của mục Thành tựu và mục Tin tức. Thứ tự này là thứ tự các nút lọc trên website. Đổi tên chuyên mục đổi tên ở mọi bài thuộc chuyên mục, không bài nào bị mất. Chuyên mục đang có bài chỉ xóa được khi chọn chuyên mục khác cùng mục để chuyển bài sang; chuyên mục chưa có bài xóa ngay. Mỗi mục giữ ít nhất một chuyên mục, tối đa 30. Tên nhập tiếng Việt, được dịch ở mục Bản dịch. Chỉ lên website sau khi bấm **Lưu chuyên mục**.

### 9.4 Báo chí và truyền hình (25/12/2026)

Menu Nội dung → **Báo chí và truyền hình** quản lý tab Báo chí và Truyền hình của trang Về ESG Report Online (nằm giữa Thành tựu và Tin tức).

- Hai loại mục: **Video** và **Bài báo ngoài**. Video đầu tiên là video nổi bật (khung lớn bên trái); bài báo hiện ở danh sách Bài viết về nền tảng bên phải; các video còn lại hiện bên dưới. Đổi thứ tự bằng mũi tên.
- Mỗi mục là một thẻ đóng/mở: bấm vào tiêu đề để xổ ra hoặc thu lại; mục có sẵn mặc định thu gọn, mục vừa thêm tự mở. Các nút mũi tên và thùng rác nằm ngay trên thẻ.
- Video: dán thẳng link xem video YouTube, Vimeo hoặc Facebook (không cần lấy mã nhúng), hoặc tải tệp MP4/WEBM tối đa 50 MB. Chỉ dùng một trong hai cách cho mỗi video.
- Bài báo ngoài: tiêu đề, nguồn, mô tả ngắn và link bài gốc (https), mở trong tab mới.
- Tiêu đề, nguồn, mô tả được dịch ở mục Bản dịch. Video tải lên mà chưa lưu bị xóa sau 24 giờ; video gỡ khỏi danh sách bị đánh dấu xóa.
- Chỉ lên website sau khi bấm **Lưu báo chí và truyền hình**.

## 10. Minh chứng và AI kiểm tra (26/12/2026)

Menu Khách hàng → **Minh chứng** (quản trị viên và vận hành). AI chỉ sàng lọc tệp minh chứng doanh nghiệp tải lên, không chứng thực giấy tờ.

- Lọc theo **Kết quả áp dụng** (Hợp lệ, Không hợp lệ, Chưa kiểm tra, Đang kiểm tra), theo **Ghi đè**, hoặc tìm theo tên doanh nghiệp, mã báo cáo, tên tệp, mã câu. Bốn ô số ở trên đếm theo bộ lọc tìm kiếm.
- **Tải về** mở tệp gốc để bạn tự xem; mỗi lượt tải được ghi vào lịch sử. Tệp chứa thông tin của doanh nghiệp: chỉ tải khi cần.
- **Ghi đè**: chọn Hợp lệ hoặc Không hợp lệ và nhập lý do (ít nhất 5 ký tự, chỉ quản trị thấy). Kết quả ghi đè được ưu tiên hơn AI, kể cả khi người dùng bấm kiểm tra lại. Không hợp lệ thì tệp bị loại khỏi báo cáo. **Bỏ ghi đè** để quay lại kết quả AI.
- Khung **AI kiểm tra minh chứng** ở **Trạng thái và cài đặt**: bật hoặc tắt AI, đặt giới hạn số tệp kiểm tra mỗi 24 giờ (toàn hệ thống, mỗi người, mỗi IP của người chưa đăng nhập), giãn cách giữa hai lần gọi (giây) và danh sách model AI theo thứ tự ưu tiên (thêm, xóa, lên, xuống; hết hạn mức model trên thì tự chuyển model dưới). AI chỉ chạy một lượt khi người dùng bấm tạo báo cáo; hạn mức tính theo tệp và được giữ chỗ trọn bộ, không đủ thì không tệp nào được kiểm tra. Tắt hoặc hết hạn mức thì tệp mới ghi là chưa kiểm tra và vẫn vào báo cáo. Để trống ô giới hạn để dùng mặc định.
