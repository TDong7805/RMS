# Tiến độ: Website khách hàng (trang công khai)

Cập nhật: 30/11/2026.

## Đã làm
- **Website công khai** ở gốc `/`, không cần đăng nhập. Khung riêng `PublicLayout`, bộ màu riêng `site-theme.css`, tải riêng với trang quản lý.
  - Thanh đầu trang có logo và tên (lấy động), menu Giới thiệu · Thực đơn · Đặt bàn · Album ảnh · Liên hệ, ô tìm món, menu trên điện thoại.
  - Trang chủ:
    - Banner: danh hiệu, slogan, ảnh banner (không có thì lấy ảnh bìa nhà hàng), nút tới Thực đơn và Đặt bàn.
    - Giới thiệu ngắn, món được yêu thích (món bán chạy), xem trước album, giờ mở cửa và liên hệ.
  - `/gioi-thieu`, `/thuc-don` (lọc danh mục, tìm không dấu, set menu, nhãn "Tạm hết hôm nay"), `/album` (xem ảnh lớn, phím ← →), `/lien-he` (bản đồ nhúng nếu dán link "Nhúng bản đồ" của Google).
  - Đường dẫn lạ hiện trang "Không tìm thấy" của website.
- **Đặt bàn trực tuyến** (`/dat-ban`):
  - Form gồm họ tên, SĐT, số khách, ngày, giờ, khu vực (nếu cấu hình cho chọn), email (bắt buộc hoặc không theo cấu hình), ghi chú.
  - Giờ chọn được sinh theo giờ mở cửa, bước giờ, thời lượng mỗi lượt và thời gian đặt trước tối thiểu.
  - Kiểm tra ngay trên form. Lỗi máy chủ hiện dưới từng ô. Thành công thì hiện mã `DB-…`.
- **Cấu hình website** ở Cấu hình hệ thống → tab **Website khách hàng**:
  - Banner (slogan, danh hiệu, ảnh), Về chúng tôi, mạng xã hội và bản đồ.
  - Album ảnh: thêm, sửa chú thích, ẩn/hiện, đổi thứ tự, xóa.
  - Bật/tắt từng danh mục và món hiện trên website. Không ảnh hưởng trang gọi món QR.
- **Dữ liệu:** migration `V24`, mẫu `V24_1`. **API:** `com.rms.website` (xem `backend/README.md` → Website khách hàng). **Kiểm thử:** `tests/api/15-website-khach.mjs`.
- **Sửa lỗi có sẵn:** logo nhà hàng giờ lưu qua `ImageStore`. Trước đây form gửi ảnh dạng data URL mà cột chỉ có 500 ký tự.

## E1 – Trang chủ dài một trang (bản dựng thử, 27/11/2026)

Theo mục E1 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md` (ảnh tham khảo `dot-E-WebsiteKH/E1.png`) + nhóm chốt: gộp 3 trang vào trang chủ, nội dung mới nhập ở Cấu hình, chụp 3 phông để chọn, ảnh nhóm tự tạo bằng AI, giữ sách thực đơn và thêm hướng dẫn thao tác.
- **Trang chủ** (`pages/khach/HomePage.tsx`): Đầu trang → Lưu ý trước khi đặt bàn → Món đặc trưng → Trải nghiệm → Không gian → Câu chuyện → Lá thư từ bếp trưởng → Đặt bàn → chân trang (Liên hệ). Hiệu ứng: chữ hiện dần, ảnh trôi chậm / tự trượt, mục hiện dần khi cuộn (`features/public-site/motion.ts`, `home.css`) — **luôn bật**, kể cả máy bật giảm chuyển động (`globals.css` chừa `.site-root`).
- **Khung** (`PublicLayout.tsx`): thanh trên trong suốt trên ảnh đầu trang, cuộn có nền, tô mục đang xem; nút nổi *Đặt bàn ngay*; ☰ điện thoại phủ kín màn hình; chân trang mới (tên quán chữ cực lớn, bản đồ nhỏ nếu link nhúng). Bỏ ô tìm món ở thanh trên.
- **Đường dẫn:** `/gioi-thieu` → `/#gioi-thieu`, `/album` → `/#khong-gian`, `/lien-he` → `/#lien-he`; xóa `AboutPage`, `GalleryPage`, `ContactPage`. Form đặt bàn tách thành `ReservationForm.tsx`, dùng chung trang chủ và `/dat-ban`.
- **Máy chủ:** migration `V29` (đặt V27 lúc làm, đổi V29 khi gộp vì trùng số với migration chatbot của nhóm; website_content thêm lời bếp trưởng + ảnh cạnh form; bảng `website_features` loại signature / experience); `GET/POST/PUT/PATCH move/DELETE /api/website/features`; `/api/public/site` thêm `chef`, `reserveImage`, `signatures`, `experiences`, `space` (số tầng / khu / bàn / chỗ từ sơ đồ bàn). Ảnh toàn khổ giữ tới 2400px (`ImageStore.applyWide`; giao diện nhận file gốc tới 15 MB rồi tự thu nhỏ). Ảnh mẫu: `seed-images/website/danh-sach.csv` (`SeedImageLoader.applyWebsite`).
- **Cấu hình → Website** đổi sang kiểu dòng: Đầu trang · Món đặc trưng · Trải nghiệm · Không gian – album · Câu chuyện · Lời từ bếp trưởng · Đặt bàn · Mạng xã hội & bản đồ · Thực đơn trên website; thanh Lưu dính đáy.
- **Sách thực đơn:** hướng dẫn bàn tay kéo góc trang (`FlipGuide.tsx`, lần đầu mỗi phiên); luôn lật trang, không còn rơi về sách tĩnh khi máy tắt hiệu ứng.
- **Kiểm thử:** bộ 15 thêm 20 bước (bếp trưởng, món đặc trưng / trải nghiệm, giới hạn 8 mục, ẩn / đổi thứ tự / xóa file ảnh, số liệu không gian; album không còn giả định album mẫu trống) → **77 / 77**. Chạy 17 bộ: **753 / 755** (2 bước bộ 13 sai vì chạy lúc 00:51 — bài test tạo ca "giờ hiện tại − 1 tiếng" rơi sang hôm qua; không liên quan E1). Giao diện: 29 / 29 bước (máy tính + iPhone 13, có bật giảm chuyển động), không lỗi trang.
- **Phông tiêu đề:** nhóm chọn **Cormorant Garamond** (27/11/2026) sau khi xem thử 3 phông; đã bỏ Playfair Display (chỉ còn ở trang QR theo Figma) và Noto Serif Display khỏi website, bỏ chế độ xem thử `?phong=`.
- **Còn chờ:** ảnh AI (prompt ở `backend/database/seed-images/website/PROMPT_ANH_WEBSITE.md`).
- **Dòng phiếu test cần test:** trang 46 (46.1–46.17, viết lại), 47 (link cũ), 48.5–48.6, 49.7, 18.8.

## Trang chủ "Bếp than đêm" (bản thử, 30/11/2026, nhánh `feature/develop`)

Thay hẳn trang chủ E1. Lý do: Impeccable chấm E1 22/32, nhận xét "gần như chép mẫu, không có gì riêng của quán bò, quy định đứng trước món ăn". Thiết kế ở `docs/ke-hoach/2026-11-30-trang-chu-bep-than-dem-thiet-ke.md` (chỉ để trên máy).
- **Trang chủ** (`pages/khach/HomePage.tsx` + `features/public-site/bep-than/`) kể câu chuyện miếng bò khi lướt: **Thịt sống → Lửa than → Ra đĩa → Bàn của bạn** (form đặt bàn), rồi tới chân trang.
  - Nền đổi màu theo nhiệt độ: than đen → cam lửa toàn màn hình (có thanh vỉ) → nâu than → màu khói sáng.
  - Mỗi chặng đứng lại khi lướt, ảnh trượt và xoay nhẹ.
  - Tàn lửa vẽ bằng canvas, bay theo chuột.
  - Nhiệt độ lõi tăng 38 → 54°C (tái vừa) theo cuộn.
  - Thanh tiến trình 4 mốc ở cạnh phải, bấm để cuộn tới chặng.
  - Chữ và form luôn hiện (không còn "hiện dần khi cuộn").
- **Bỏ khỏi trang chủ:** Lưu ý (3 thẻ), Món đặc trưng, Trải nghiệm, Tin tức, Không gian, Câu chuyện, Thư bếp trưởng, danh hiệu.
  - **Dữ liệu và ô nhập ở Cấu hình → Website vẫn giữ**, chưa xóa.
  - Quy định đặt bàn hiện gọn cạnh form.
- **Khung** (`PublicLayout.tsx`):
  - Menu còn Thực đơn · Tin tức · Liên hệ và nút Đặt bàn ngay. Ở trang chủ, menu trong suốt ở màn hình đầu, lướt qua thì nền đen than.
  - Nút nổi Đặt bàn nền than chữ cam, bỏ vòng nhấp nháy.
  - Chân trang bỏ dòng danh hiệu và link Không gian.
  - Link cũ `/gioi-thieu` và `/album` về đầu trang chủ.
  - Xóa CSS và hook không còn dùng (`useReveal`, `useAutoAdvance`, các khối E1 trong `home.css`).
- **Font tiêu đề:** **Barlow Condensed 800** (`@fontsource/barlow-condensed`).
  - Đã thử 4 font. Oswald và Anton mất dấu ngã / dấu sắc ở "ĐĨA", "NƯỚNG".
  - Trang khác vẫn dùng Cormorant Garamond.
- **Ảnh:** 3 ảnh tạm chép từ ảnh món AI.
  - Ảnh nằm ở `frontend/public/images/site/bep-than/`, nguồn ghi ở `NGUON_ANH.md`.
  - Prompt ảnh thật ở `backend/database/seed-images/website/PROMPT_ANH_BEP_THAN.md`; tạo xong chỉ cần ghi đè đúng tên file.
- **Kiểm tra:**
  - lint, tsc, `vite build` không lỗi;
  - ảnh chụp 1440×900 và 390×844 từng chặng; không tràn ngang ở 390px;
  - link cũ mở đúng;
  - đặt thử một bàn trên CSDL test, nhận mã `DB-1116`;
  - Impeccable detect trên trang chạy thật: từ 21 / 19 lỗi xuống **2 / 2**, cả 2 là chủ ý của phong cách (quầng lửa, thanh vỉ);
  - tương phản chữ / nền đều từ 5.1:1 trở lên; nút cao từ 44px.
- **Không đổi:** backend, migration, trang Thực đơn / Tin tức / `/dat-ban`, trang QR.
- **Còn chờ:** ảnh thật từ ComfyUI. Nhóm xem bản thử rồi quyết đổi các trang khác theo phong cách mới hay không, và dùng lại các nội dung đã rời trang chủ ở đâu.

## Đợt 2: cả website theo "Bếp than đêm" (30/11/2026, nhánh `feature/develop`)

Kế hoạch: `docs/ke-hoach/2026-11-30-website-dong-bo-bep-than-ke-hoach.md` (chỉ để trên máy).
- **Màu và font chung** (`site-theme.css`, các biến `--site-*`) đổi theo `DESIGN.md`:
  - nền khói / than, cam than cho điểm nhấn;
  - tiêu đề Barlow Condensed, nút và ô nhập góc vuông 2px;
  - `bep-than.css` nạp cho cả website (ở `PublicLayout`).
  - Bỏ dòng chữ nhỏ in hoa phía trên tiêu đề (`PageBanner`, `SectionHeading`).
- **Chân trang "Đến Royal Beef"** (`SiteFooter.tsx`), dùng chung mọi trang:
  - địa chỉ chữ lớn, điện thoại bấm gọi, email;
  - "Hôm nay mở … · Đang mở / đóng cửa" (`openStatus` trong `reservation.ts`, tính đúng ca qua nửa đêm), bấm "Xem giờ cả tuần";
  - link các trang, tên quán chữ cực lớn.
  - **Không có** bản đồ, nút chỉ đường, mạng xã hội (quán giả lập, nhóm chốt 30/11); dữ liệu ở Cấu hình vẫn giữ.
- **Trang chủ:**
  - thêm phần **Giới thiệu quán** sau "Ra đĩa" (`StageAbout.tsx`, lấy từ Cấu hình → Website → Giới thiệu + số tầng / bàn / chỗ của sơ đồ bàn);
  - chặng "Ra đĩa" có 3 món bán chạy (tên + giá, bấm mở sách thực đơn đúng món) và nút **Xem thực đơn**;
  - ảnh 3 chặng là **PNG đã tách nền**, không khung, bóng đổ theo hình miếng bò.
- **Bỏ trang `/dat-ban` riêng:** link `/dat-ban` chuyển về form cuối trang chủ; trợ lý chat và trang thực đơn dạng danh sách cũng trỏ về đó. Xóa `ReservationPage.tsx`.
- **Tin tức, bài viết, 404:** kiểu mới. Thẻ bài chưa có ảnh hiện khối than ghi tên chuyên mục.
- **Thực đơn (sách lật):** chỉ đổi phần quanh sách: nền than, thanh mục chữ thường, nút vuông, bìa trước. **Các trang bên trong sách giữ màu và font cũ** (ghim biến cũ trên `.fb-paper`) tới đợt ảnh món.
- **Kiểm tra:**
  - lint, tsc, `vite build` không lỗi;
  - Impeccable detect: `/` 2 lỗi chủ ý (quầng lửa, thanh vỉ); `/tin-tuc`, bài viết, `/thuc-don` 0 lỗi, ở cả 1440 và 390;
  - không tràn ngang ở 390px;
  - mở `/dat-ban` tới đúng form, đặt thử một bàn nhận được mã;
  - lật sách và mở trang món không lỗi.
- **Sửa lại theo góp ý (30/11, tối):**
  - chân trang chỉ còn một chữ lớn là tên quán ở cuối (vừa khít bề ngang lưới cột);
  - 4 cột thẳng hàng: Địa chỉ · Liên hệ · Giờ mở cửa · Trang;
  - chặng Ra đĩa bỏ danh sách món, chỉ giữ nút Xem thực đơn;
  - phần Giới thiệu có nền màu tro riêng và mốc "Quán" trên thanh tiến trình (5 mốc);
  - sân khấu sách thực đơn đổi sang nền sáng, có khoảng cách với chân trang.
  - nút nổi **Đặt bàn ngay** hiện ở mọi trang website (trang khác bấm thì về form trang chủ);
  - nút và khung **Tư vấn món** đổi sang kiểu mới (vuông, nền than, biểu tượng nét vẽ thay cho miếng bò hoạt hình); tự ẩn khi đang ở form đặt bàn.
- **Theo critique 30/11 (24/32, trang cũ 22/32):**
  - bỏ nút nổi Đặt bàn, nút trên thanh menu hiện cả trên điện thoại;
  - chặng Lửa: nhiệt độ 48 → 56°C khớp ảnh, thêm một câu, thanh vỉ không che chữ;
  - tiêu đề giãn dòng 1.12 để dấu nặng không rơi xuống dòng sau;
  - điện thoại: form đặt bàn ngay dưới tiêu đề, lưu ý xuống dưới;
  - nút chọn nhanh Hôm nay / Ngày mai, mặc định hôm nay nếu còn giờ;
  - 3 ô không bắt buộc gom vào "Thêm yêu cầu";
  - khung "Đã gửi" và nút menu điện thoại theo kiểu mới.
- **Theo critique lần 2 (25/32):**
  - tối nay hết giờ đặt online thì tự chọn sẵn ngày mai, kèm dòng "Tối nay đã hết giờ đặt trên web. Gọi … để hỏi bàn trống.";
  - hàng nút Hôm nay / Ngày mai tách thành hàng riêng, ô Ngày và Giờ thẳng hàng;
  - nút Đặt bàn trên thanh trên dạng viền khi ở màn hình đầu trang chủ (chỉ còn một nút cam đặc);
  - thanh mốc ẩn ở chặng Bàn trên điện thoại; bỏ ô cam sau thanh mốc ở chặng Lửa (thanh vỉ mờ dần dưới thanh mốc);
  - chừa lề dưới phần Giới thiệu.
- **Còn chờ:**
  - ảnh 3 chặng tạo lại cho đẹp (prompt đã sửa);
  - chấm critique khi có ảnh thật;
  - ảnh món và trang bên trong sách (đợt sau).

## Thực đơn dạng sách lật trang (flipbook)
- `/thuc-don` hiển thị dạng sách (`features/public-site/flipbook/FlipMenu`). Dạng danh sách cũ vẫn giữ ở `/thuc-don/danh-sach` (nút ☰ trên thanh sách).
- Hiệu ứng lật dùng thư viện **`page-flip` 2.0.7** (StPageFlip, MIT), bọc trong `PageFlipBook.tsx`:
  - Rê chuột vào 4 góc ngoài thì góc cong lên (vùng kích hoạt 72px, cong theo con trỏ). Bấm vào góc đang cong thì lật hẳn.
  - Kéo hoặc vuốt thì trang gập theo đường chéo, bám con trỏ, có bóng dọc nếp gập. Thả quá nửa (hoặc vuốt nhanh) thì lật; chưa đủ thì bật về chỗ cũ. Lật mất 700ms.
  - Trên màn cảm ứng: khi mở menu, góc dưới-phải tự cong nhẹ một lần mỗi phiên để gợi ý menu lật được.
  - Thư viện tự di chuyển các trang trong DOM, nên các `<div>` trang được tạo bằng JavaScript; React chỉ vẽ nội dung vào trong qua portal.
- Thư viện không làm được (đã tự bổ sung hoặc là giới hạn):
  - Vùng góc mặc định là 1/5 đường chéo trang và không có tùy chọn để chỉnh. Mình thu về 72px bằng cách ghi đè `isPointOnCorners` trên từng phiên bản sách.
  - Không có lệnh "cong một nửa". Gợi ý cong góc trên màn cảm ứng dùng hàm nội bộ `showCorner()` của thư viện.
  - Không có hiệu ứng mờ dần. Khi bật giảm chuyển động, dùng `StaticBook` thay thế.
  - Không tự chia lại trang khi xoay máy. Sách được dựng lại tại trang đang xem (`startPage`).
  - **Mặt sau của trang đang lật luôn là trang kế tiếp** (giống sách in thật), không đặt riêng được một ảnh nền. Ảnh line-art chỉ dùng cho trang trống cuối sách, hoặc cho mọi trang khi chọn `?nen=2`.
- Thẻ món có ảnh lớn:
  - Màn ngang: 2 cột, 2–4 món/trang. Màn dọc: 1 cột, 2–3 món/trang, ảnh gần hết bề ngang.
  - Trang đầu mỗi danh mục có ít món hơn nên ảnh to hơn.
  - Cỡ chữ: tiêu đề danh mục 30px chữ hoa màu vàng đồng; tên món 21px; giá 19px; mô tả 15,5px.
  - Chân trang ghi: danh mục | tên quán | số trang.
- Nền trang có 3 phương án: giấy kem (mặc định), line-art, kraft. Đổi mặc định ở `flipbook/theme.ts`, xem thử nhanh bằng `?nen=1|2|3`. Nền bao quanh sách là vân gỗ sáng.
  - Đây là ảnh tạm, tạo bằng `tools/menu-textures/gen-textures.mjs`. Danh sách file cần thay có trong `tools/menu-textures/README.md`.
  - Màu chữ đạt WCAG AA trên cả ba nền.
- Bố cục theo màn hình:
  - Màn ngang: 2 trang mở cạnh nhau. Màn dọc: 1 trang.
  - Xoay máy thì chia lại trang, nhưng vẫn giữ món đang xem.
  - Trang giữ tỉ lệ 3:4, khung cao `100dvh`.
- Cách lật trang:
  - Vuốt trên điện thoại hoặc máy tính bảng.
  - Kéo mép hoặc góc trang bằng chuột.
  - Nút ‹ ›, phím ← → (không lật khi đang gõ trong ô tìm).
  - Chọn mục lục, hoặc chọn một kết quả tìm kiếm (sách lật tới món đó và làm món nhấp nháy nổi bật).
- Thứ tự trang: bìa trước → mục lục → mỗi danh mục bắt đầu một trang mới → set menu → bìa sau (địa chỉ, liên hệ, giờ mở cửa).
- Tự chia món sang trang sau theo chiều cao trang thật. Lưới thẻ có số hàng cố định trên mỗi trang nên không món nào bị cắt giữa hai trang.
- Chỉ vẽ các trang đang hiện. Ảnh của 1–2 trang kế tiếp được tải trước.
- Khi người dùng bật giảm chuyển động (`prefers-reduced-motion`), đổi trang bằng hiệu ứng mờ dần thay vì lật.
- Ô tìm kiếm dùng component `SearchField`, viết lại để sửa lỗi kính lúp đè lên chữ. Font ô nhập 16px nên iOS không tự phóng to khi chạm vào.
- Website chưa có thông tin wifi để in ở bìa sau. Nếu cần, thêm trường vào `website_content` bằng một migration mới.

## Lưu ý
- Danh hiệu "Michelin Selected 2026" và link mạng xã hội trong dữ liệu mẫu là **giả** (chỉ có ở dev).
- Album mẫu trống. Tải ảnh ở tab Website khách hàng.
- Giới hạn 5 lượt đặt hợp lệ mỗi IP trong 10 phút được lưu trong bộ nhớ, khởi động lại backend thì đếm lại từ 0.

## Việc để sau
- Trang tin tức `/tin-tuc` đọc từ `posts` (đã có `slug` và trạng thái xuất bản).
- Khách tra cứu hoặc hủy lịch đã đặt bằng mã và SĐT (hiện phải gọi nhà hàng).
- Gửi email hoặc SMS xác nhận cho khách (cần dịch vụ gửi thư hoặc SMS).

## Chatbot tư vấn trên website (V27, 23/11/2026)
- Nút nổi "Tư vấn món" ở góc phải mọi trang website (`features/public-site/SiteAssistant.tsx`). Điện thoại: khung chat chiếm cả màn hình.
- API: `GET /api/public/site/assistant` (bật/tắt, tên, ảnh, lời chào, câu gợi ý), `POST /api/public/site/assistant` `{message, history, shown, sessionId}` → `{text, cards, chips, actions, source}`. Tắt thì 409.
- Cùng bộ não với trợ lý tại bàn (`MenuAssistant.replyWebsite`: Gemini, dự phòng trả lời theo luật; FAQ; cấu hình Quản lý Chatbot). Khác:
  - không có giỏ món; chỉ gợi ý món `ai_enabled` VÀ đang hiện trên website;
  - trả lời địa chỉ, giờ mở cửa, hotline lấy từ Cấu hình hệ thống; câu về thanh toán / gọi nhân viên / wifi trả lời theo ngữ cảnh khách chưa tới quán;
  - nút hành động `reservation` (→ `/dat-ban`) và `contact` (→ `/lien-he`). Gemini đặt cờ `booking`; thực đơn cho cả nhóm luôn kèm nút Đặt bàn.
- Bấm thẻ món → `/thuc-don?mon=<id>` (hoặc `?set=<id>`): sách mở tới trang có món và làm món nổi bật. Id set trong sách dùng khóa `set:<id>` (id set và id món có thể trùng số).
- Công tắc: Quản lý Chatbot → Cấu hình: "Bật Chatbot AI" (chung) và "Hiện trên website khách hàng" (`chatbot_config.website_enabled`).
- Hội thoại lưu vào `chat_conversations` với `channel = 'website'`, `table_id` NULL; "Lịch sử hội thoại" hiện cột bàn là "Website". Giới hạn Gemini 8 câu/phút theo IP.
- Hội thoại giữ trong `sessionStorage` của tab; nút ↻ bắt đầu phiên mới.

## Màn hình chờ + khung chữ chạy tên món (01/12/2026)
- **Màn hình chờ toàn hệ thống** (`frontend/index.html` + `components/common/PageLoader.tsx`, cùng khung, CSS `.rl-*` ở index.html):
  - bỏ hình thớt gỗ / steak / dao nĩa vàng đồng cũ, đổi sang phong cách "Bếp than đêm";
  - chữ ROYAL BEEF (Barlow Condensed, file chữ tự chứa ở `public/fonts/`, tải trước); đèn chụp treo bằng dây mềm từ chân chữ:
    thả xuống nảy nhẹ, lắc nhỏ dần rồi đứng yên, cứ ~4,5 giây chớp tắt 2 cái; vệt sáng rọi xuống thanh lửa chạy như đang tải;
    câu "Chờ chút, món ngon sắp lên..."; tàn lửa bay ở nền than;
  - nền: chế độ tối = than, chế độ sáng = khói sáng; website khách luôn nền than (`data-loader="coal"` lần mở đầu, `<PageLoader ground="coal" />` trong app);
  - chỉ hiện khi chờ quá 0,6 giây; hiệu ứng luôn chạy, kể cả khi máy bật giảm chuyển động (quy tắc dự án);
  - lần React thay khung HTML đầu tiên thì hiệu ứng chạy tiếp đúng nhịp (`--rl-t`), các lần sau hiện lại từ đầu.
- **Khung chữ chạy tên món** ở đáy chặng Ra đĩa (`bep-than/DishTicker.tsx`, CSS `.bt-ticker`):
  - 12 món: món bán chạy trước, thiếu thì lấy lần lượt từng nhóm; bỏ món hết hàng và mục gộp nhiều loại; bỏ phần gram / trong ngoặc;
  - dùng chung dữ liệu với sách thực đơn (`usePublicMenu`); chạy đều, không bấm được, không làm trang lệch ngang hay nhảy;
  - nút "Tư vấn món" tự nâng lên trên khung khi khung đang hiện.

## Chặng Ra đĩa thành bàn xoay 3 món (06/12/2026)
- `bep-than/StagePlate.tsx` (CSS `.bt-turntable*`, `.bt-plate-*`): mặt bàn gỗ tròn nhìn từ trên xuống ở nửa trên, tâm bàn nằm trên mép
  màn hình nên mỗi lúc chỉ thấy một món phía trước; chữ ở nửa dưới (tiêu đề "Ra đĩa", tên món đang xem, một câu, nút Xem thực đơn);
  giữ khung chữ chạy tên món ở đáy và thanh mốc Sống · Lửa · Đĩa · Quán · Bàn.
- 3 món: Thăn ngoại bò Úc (`dia.webp`), Phở bò Úc tái nạm (`dia-pho.webp`), Gỏi bò tái chanh (`dia-goi.webp`); mặt bàn `ban-go.webp`
  (trang cắt hình tròn bên trong nên phần viền thừa của ảnh gốc không hiện).
- Chặng dính 250svh (cả điện thoại): lướt xuống bàn xoay đưa món kế tiếp ra, có quãng dừng ở mỗi món; kéo ngang trên bàn cũng xoay,
  thả tay thì trượt về món gần nhất; con lăn và vuốt dọc luôn cuộn trang. Không có chấm hay nút mũi tên.
- Mở đầu: dải chuyển màu sau chặng Lửa tắt dần vào phòng tối (`--bt-lamp-off`), bàn lờ mờ hạ xuống; khi chặng phủ kín màn hình
  thì đèn treo bật, chớp 2 cái rồi sáng hẳn (vùng sáng vàng ấm trên bàn); đĩa được đặt xuống, bóng thu lại sát chân đĩa và nảy
  nhẹ (bóng luôn đổ theo hướng đèn dù bàn xoay); chữ hiện sau cùng. Lướt ngược lên thì chạy ngược lại, lần sau đèn chớp lại.
- Hơi nóng trên món phía trước khi bàn dừng đúng món: phở rõ, thăn bò nhẹ, gỏi không có. Tên món trượt theo chiều quay.
- Luôn chuyển động, kể cả khi máy bật giảm chuyển động (quy tắc K3).
- Ảnh trang chủ (6 ảnh `bep-than/`) nén sang WebP, giữ nền trong suốt: tổng ~5,8 MB → ~0,95 MB.
- Lướt nhanh không giật: bàn và phần mở đầu đuổi theo vị trí lướt (trễ ~0,12 giây, quay nhanh nhất 1 món / 0,4 giây); tên món
  chỉ đổi khi bàn đã gần dừng ở món mới. Mỗi khung hình chỉ đổi vị trí / độ mờ của các lớp (bóng đĩa là vòng tròn mờ riêng, đèn
  là lớp tối mờ dần + quầng sáng), hơi nóng chỉ chạy khi đang hiện, nên nhẹ máy.
- Không tua theo tay lướt mà "chạm mốc là tự chạy hết": phần mở đầu tự chạy trọn 1,2 giây khi chặng gần phủ kín màn hình
  (lướt ngược thì tự tắt trọn 0,6 giây); quãng lướt chia 3 vùng, sang vùng nào bàn tự quay hẳn tới món đó. Dừng tay ở đâu cũng
  thấy trọn một món, không còn cảnh đèn nửa tối, đĩa nửa hiện hay nửa món này nửa món kia.
