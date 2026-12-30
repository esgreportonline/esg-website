# Đa ngôn ngữ (vi, en, fr, zh)

Tài liệu bàn giao cho người phát triển và người quản trị. Chữ cố định của giao diện dịch bằng Apps Script `LanguageApp` lúc `pnpm dev`/`pnpm build` (công cụ `i18n:sync`, xem [huong-dan-cai-dat-apps-script.md](huong-dan-cai-dat-apps-script.md)). Nội dung động nằm ở bảng `translations` của API, dịch bằng Gemini, giữ nguyên khóa băm và quy tắc chỉnh tay thắng (xem [backend-database.md](backend-database.md), [backend-api.md](backend-api.md) mục 5 và 6.1, [backend-quyet-dinh-can-chot.md](backend-quyet-dinh-can-chot.md) mục QĐ-08). Bảng thuật ngữ của v2 là `apps/api/data/glossary.json`, đang là bản sao của `apps/web/src/i18n/glossary.json`.

## 1. Nguyên tắc

- Tiếng Việt là ngôn ngữ gốc. Người quản trị chỉ nhập tiếng Việt, các ngôn ngữ khác được dịch tự động và miễn phí (chữ cố định bằng Apps Script `LanguageApp` lúc `pnpm dev`/`pnpm build`, nội dung động bằng Gemini ở API).
- Tiếng Việt không có tiền tố địa chỉ; `/en`, `/fr`, `/zh` cho ba ngôn ngữ còn lại. `/vi/...` chuyển 308 về địa chỉ không tiền tố.
- Ngôn ngữ lần đầu truy cập theo quốc gia: VN là vi; CN, HK, MO, TW là zh; FR, BE, LU, MC là fr; còn lại là en. Quốc gia lấy từ header `x-vercel-ip-country` hoặc `cf-ipcountry`, sau đó `Accept-Language`, sau đó en. Bot tìm kiếm không bị chuyển hướng. Lựa chọn được nhớ trong cookie `esg-locale` (1 năm). Thử nhanh bằng `?lang=en|fr|zh|vi`.
- Khu `/quan-tri` luôn là tiếng Việt. Email thông báo nội bộ và dữ liệu lưu trong API luôn là tiếng Việt (giá trị chuẩn).

## 2. Chữ cố định trong giao diện

- Khóa là chính câu tiếng Việt: `t("Câu gốc {ten}", { ten })`. Hằng số dùng `msg("...")` (trả lại nguyên chuỗi, chỉ để công cụ đồng bộ nhìn thấy) rồi dịch lúc hiển thị bằng `t(HANG_SO)`.
- Client dùng `useT()` từ `@/features/locale`; server dùng `await getT()` và `getLocale()` từ `@/features/locale/server`.
- Chỉ nhận dạng lời gọi viết trực tiếp `t("...")` hoặc `msg("...")` (chuỗi nguyên văn, không nối chuỗi). Chuỗi có biến phải dùng `{ten}` và truyền tham số, không dùng template literal.
- `translateOptions(options, t)` dịch danh sách `{ value, label }`; `value` luôn là giá trị tiếng Việt chuẩn.
- Chữ chưa có bản dịch hiện tiếng Việt, không gây lỗi.
- File được `tools/esg-agents` import trực tiếp từ `apps/web` (ví dụ `features/company/constants.ts`) không được dùng alias `@/`.
- Các lệnh: `pnpm --filter web i18n:sync` (quét chuỗi, dịch phần thiếu, ghi `src/i18n/messages/{en,fr,zh}.json`; tự chạy trước `dev` và `build`), `pnpm --filter web i18n:check` (báo thiếu, thoát mã 1), biến `I18N_SKIP=1` bỏ qua đồng bộ. Cần `GOOGLE_APPS_SCRIPT_URL` và `GOOGLE_APPS_SCRIPT_SECRET` để dịch máy chuỗi giao diện (công cụ này vẫn dùng Apps Script). Sau khi sync nhớ commit các file trong `src/i18n/messages/`.
- `src/i18n/glossary.json`: `keep` (giữ nguyên, ví dụ ESG, Scope 1), `exact` (bản dịch cố định cho cả câu), `terms` (thuật ngữ theo từng ngôn ngữ). `src/i18n/overrides/<ngôn ngữ>.json` ghi đè bản dịch của một câu và có ưu tiên cao hơn dịch máy.

## 3. Nội dung động (bộ câu hỏi, bài viết, số liệu)

- Bản dịch nội dung động nằm trong PostgreSQL và lấy qua `GET /api/v1/translations?locale=` (chỉ `en`, `fr`, `zh`). Khóa là mã băm sha256 (16 ký tự đầu) của câu gốc đã chuẩn hóa NFC; thứ tự ưu tiên: bản chỉnh tay > bảng thuật ngữ > máy dịch.
- Web không còn tự dịch hay gom chữ; việc dịch nền, dọn bản dịch không còn dùng và chỉnh tay do API và trang quản trị **Bản dịch** (`/quan-tri`) đảm nhiệm, xem [backend-api.md](backend-api.md) mục 6.1.
- Đổi chữ gốc tiếng Việt thì câu mới có mã băm mới và được dịch lại; bản sửa tay của câu cũ không tự theo sang.
- Khi thêm nội dung động mới, bảo đảm API đưa chữ của nó vào bộ gom bản dịch.

## 4. SEO

- `INDEXABLE_LOCALES` (`features/locale/constants.ts`) quyết định ngôn ngữ nào được index; ngôn ngữ ngoài danh sách có `noindex`.
- Mỗi trang có canonical riêng theo ngôn ngữ, `hreflang` cho vi, en, zh-CN, fr và `x-default` (về tiếng Việt), `og:locale` và `og:locale:alternate`. JSON-LD có `inLanguage` và URL theo ngôn ngữ. Sitemap có đủ 4 URL cho mỗi trang kèm hreflang.
- Tiêu đề, mô tả trang, tagline và breadcrumb đều đi qua `t(...)`. Hàm dùng chung: `lib/seo.ts` (`pageMetadata`, `localeAlternates`, `localeLanguages`, `openGraphLocales`, `breadcrumbJsonLd`).
- Trước khi gửi sitemap cho Google, chạy dịch sẵn để tránh nội dung tiếng Việt xuất hiện trên URL ngôn ngữ khác (bị coi là trùng).

## 5. Báo cáo PDF và Word

- `buildReportModel` và `listImprovementSuggestions` (`packages/shared`) nhận hàm dịch tùy chọn `translate`; không truyền thì kết quả giống hệt tiếng Việt. Trạng thái nội bộ (mức ưu tiên, trạng thái việc cần làm) giữ giá trị tiếng Việt và chỉ dịch khi hiển thị.
- PDF: `report-text-context.tsx` đưa `t` và ngôn ngữ vào cây tài liệu; Word: `generate-docx.ts` nhận `t`. Văn bản của bộ câu hỏi đã được dịch riêng từ máy chủ nên không dịch lại.
- Tiếng Trung PDF dùng Noto Sans SC (`public/fonts`, giấy phép OFL, cắt còn khoảng 7.500 chữ thông dụng, chỉ tải khi xuất bản tiếng Trung). Ngắt dòng theo từng chữ Hán (`report/cjk-break.ts`); vì react-pdf chèn `-` khi ngắt giữa từ, ký tự `-` ASCII trong phông này hiển thị trống và dấu `-` thật trong báo cáo được đổi thành `‐` (U+2010). Nếu thay bằng phông đầy đủ phải sửa lại cách này.
- Word tiếng Trung đặt phông Đông Á Microsoft YaHei và ngôn ngữ zh-CN; cần máy có phông này để xem đúng.
- Số vẫn theo định dạng `vi-VN`; dấu phân cách `, ` và `; ` giữ dạng ASCII.
- Giao diện theo thương hiệu (xem [thuong-hieu-bao-cao.md](thuong-hieu-bao-cao.md)): phông có chân dùng DejaVu Serif cho vi, en, fr; tiếng Trung luôn dùng Noto Sans SC trong PDF dù chọn phông nào, và Word tiếng Trung giữ Microsoft YaHei cho chữ Hán (Georgia chỉ áp dụng cho chữ Latin). Mọi chữ mới của thẻ thương hiệu và lỗi của API `/api/brand-theme/analyze` đi qua `t()`/`msg()` như quy định ở mục 9.

## 6. Thêm hoặc sửa chữ

| Việc | Cách làm |
| --- | --- |
| Thêm chữ cố định mới trong code | Bọc `t("...")` hoặc `msg("...")`, chạy `pnpm dev` (tự đồng bộ), commit `src/i18n/messages/` |
| Sửa bản dịch một câu cố định | Thêm vào `src/i18n/overrides/<ngôn ngữ>.json` theo cặp câu gốc và bản dịch |
| Đổi cách dịch một thuật ngữ cho cả website | Sửa `src/i18n/glossary.json` rồi chạy `pnpm --filter web i18n:sync` |
| Sửa bản dịch bài viết, câu hỏi | Điền cột `(sửa tay)` trong tab "Bản dịch" |
| Đổi chữ gốc tiếng Việt của câu cố định | Sửa trong code, chạy sync; câu cũ trở thành mồ côi trong file messages và được dọn ở lần sync sau |

## 7. Danh sách kiểm thử thủ công

1. Mở `/`, `/en`, `/fr`, `/zh`: ngôn ngữ đúng, công cụ đổi ngôn ngữ hoạt động, liên kết nội bộ giữ đúng tiền tố, đang có bản nháp chưa lưu thì đổi ngôn ngữ hiện hộp cảnh báo.
2. Xóa cookie rồi mở với `?lang=` khác nhau và thử `Accept-Language`; trên máy chủ thật thử từ quốc gia khác nhau.
3. Điền khảo sát ở từng ngôn ngữ, lưu doanh nghiệp, gửi liên hệ và ý kiến; thông báo lỗi hiện đúng ngôn ngữ; dữ liệu trong trang quản trị luôn là tiếng Việt chuẩn.
4. Xuất PDF và Word ở từng ngôn ngữ; với tiếng Trung kiểm tra không có ô trống và chữ không đè; xem trước và xuất đều đúng ngôn ngữ.
5. Xem nguồn trang: canonical, hreflang, `og:locale`, không `noindex` ở ngôn ngữ đã mở; `/sitemap.xml` có đủ 4 ngôn ngữ.
6. Lưu một bài mới, vài chục giây sau mở bản `/fr`; xuất bản một phiên bản bộ câu hỏi mới và kiểm tra bản dịch sau tối đa vài phút.
7. Xóa một bài: dòng bản dịch của bài biến mất, dòng có sửa tay còn lại.
8. `pnpm typecheck`, `pnpm lint`, `pnpm --filter @esg/shared test`, `pnpm --filter web test`, `pnpm --filter web i18n:check`.
9. Bật `ENABLE_BRAND_THEME=true`, ở từng ngôn ngữ chọn ảnh thương hiệu, phân tích, xuất PDF và Word: thẻ và thông báo đúng ngôn ngữ, bìa và màu theo thương hiệu, tiếng Trung không có ô trống.

## 8. Giới hạn đã biết

- `pnpm build` và `LanguageApp` thật chưa được kiểm tra trong môi trường phát triển của Claude (không truy cập Google); hãy chạy thử trên máy bạn.
- Dịch máy có thể sai thuật ngữ; dùng glossary, overrides và cột sửa tay để sửa.
- Chữ hiếm ngoài bộ 7.500 chữ của phông Noto Sans SC trong PDF sẽ hiện ô trống.
- Trang quản trị, email thông báo nội bộ, công cụ AI nhập liệu (`cong-cu-ai`) và `features/survey/lib/report-data.ts` (không còn được dùng) vẫn là tiếng Việt.
- Bản dịch nội dung chạy nền theo hạn mức Gemini mỗi ngày (`TRANSLATION_DAILY_LIMIT`); hết hạn mức thì phần còn lại được dịch vào ngày sau.

## 9. Checklist khi phát triển tính năng mới (bắt buộc đọc)

Mọi chữ người dùng nhìn thấy ở trang công khai phải đi qua một trong các đường dưới đây. Trước khi gộp code, đi hết danh sách này.

**Chữ trong giao diện**
- [ ] Chữ cố định trong component: `t("...")` (client dùng `useT()`, server dùng `await getT()`). Không viết tiếng Việt thẳng vào JSX, `placeholder`, `aria-label`, `title`, `alt`, nội dung toast, nút, thông báo lỗi.
- [ ] Chữ nằm trong hằng số, danh sách lựa chọn, bảng nhãn: bọc `msg("...")` ở nơi khai báo và `t(...)` ở nơi hiển thị; danh sách `{ value, label }` dùng `translateOptions`.
- [ ] Chuỗi có biến: `t("Đã chọn {count} mục", { count })`, không nối chuỗi và không dùng template literal.
- [ ] Số nhiều, ngày giờ, số tiền: không ghép sẵn câu; dùng định dạng theo ngôn ngữ (`useLocale()`), không cố định `vi-VN`.
- [ ] Thông báo lỗi trả từ API: viết bằng `msg("...")` phía máy chủ và `t(error.message)` phía client.
- [ ] Giá trị lưu trữ hoặc so sánh (`value`, trạng thái, khóa) luôn là tiếng Việt chuẩn hoặc mã; chỉ dịch ở bước hiển thị.

**Địa chỉ và liên kết**
- [ ] Trang công khai mới nằm trong `app/[locale]/...`; liên kết nội bộ dùng `LocaleLink`, `GuardedLink` hoặc `useLocalePath`, không viết `<a href="/...">` hay `router.push("/...")` trực tiếp.
- [ ] Trang không được lập chỉ mục (công cụ nội bộ, trang tạm) khai báo `robots: NO_INDEX` và chặn trong `robots.ts`.

**SEO của trang mới**
- [ ] Dùng `generateMetadata` với `pageMetadata({ title: t(...), description: t(...), path, locale })`; không dùng `export const metadata` tĩnh.
- [ ] Thêm đường dẫn vào `app/sitemap.ts` (hàm `expand` tự sinh đủ ngôn ngữ và hreflang).
- [ ] JSON-LD và breadcrumb dùng `breadcrumbJsonLd(items, locale)`, tên mục qua `t(...)`, có `inLanguage`.

**Nội dung động (bộ câu hỏi, bài viết, dữ liệu do người quản trị nhập)**
- [ ] Loader mới nhận `locale` và gọi API với `locale`; chữ gốc luôn là tiếng Việt.
- [ ] Bổ sung đường lấy chữ của nội dung mới vào bộ gom bản dịch phía API: nếu bỏ sót, chữ đó không được dịch sẵn và có thể bị dọn nhầm.
- [ ] Thông tin người dùng nhập (tên công ty, mô tả) không dịch.

**Báo cáo PDF và Word**
- [ ] Thêm mục hoặc nhãn vào báo cáo: câu mới trong `packages/shared` dùng `t("...")` của `report-text.ts`; chữ trong PDF dùng `useReportT()`, trong Word dùng `t` truyền vào `generate-docx.ts`.
- [ ] Không dùng `-` ASCII hay ký tự ngoài bộ phông Noto Sans SC cho tiếng Trung; xuất thử bản tiếng Trung.
- [ ] Chữ mới đã đi qua `t` thì bản `zh` mới đúng; xuất thử đủ vi, en, fr, zh.

**Máy chủ và hệ thống**
- [ ] Email nội bộ và dữ liệu lưu trong API giữ tiếng Việt; không dịch.
- [ ] File được `tools/esg-agents` import từ `apps/web` không dùng alias `@/`.
- [ ] Biến môi trường mới ghi vào README và `.env.example`.

**Trước khi gộp**
- [ ] `pnpm --filter web i18n:sync`, đọc cảnh báo, commit `src/i18n/messages/`.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm --filter web i18n:check` không báo thiếu.
- [ ] Mở trang mới ở `/`, `/en`, `/fr`, `/zh`; thuật ngữ sai thì thêm vào `glossary.json` hoặc `overrides`.
- [ ] Cập nhật tài liệu này nếu thêm cơ chế mới.

## Phụ lục: email xác nhận OTP

- Giao diện khung email trong hộp thoại và thông báo lỗi của `/api/auth/*` đi qua `t()` và `msg()` như thường lệ (đủ en, fr, zh).
- **Nội dung email OTP gửi đi** không đi qua `t()`: đó là email do máy chủ dựng, gồm 4 bản cứng trong `apps/web/src/server/auth/otp-mail.ts`. Sửa câu chữ ở đó, đủ cả 4 ngôn ngữ, và giữ chỗ `{code}` nguyên vẹn. Email gửi theo ngôn ngữ trang người dùng đang xem.
- Kiểm thử thủ công thêm: ở `/en`, `/fr`, `/zh` xin mã và kiểm tra tiêu đề, nội dung email đúng ngôn ngữ; thông báo "mã chưa đúng", "hết hạn", "chờ gửi lại" hiện đúng ngôn ngữ.
- **Trang "Báo cáo của tôi"** (`features/my-reports`) và các lỗi của `/api/my-reports/*` đi qua `t()`/`msg()` như mọi chữ giao diện khác; chạy `pnpm i18n:sync` rồi commit `src/i18n/messages/`. Ngày giờ của lần xuất định dạng bằng `Intl.DateTimeFormat` theo ngôn ngữ trang, múi giờ Asia/Ho_Chi_Minh.
