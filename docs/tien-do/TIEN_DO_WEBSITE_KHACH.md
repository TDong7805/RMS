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

## Đổi phong cách "Steakhouse sang trọng" (16/12/2026)

Thay cả phong cách "Bếp than đêm" của website khách hàng. Chỉ đổi giao diện; backend, API và migration giữ nguyên.
- **Màu và font** (`site-theme.css`):
  - nền tối là xanh rêu thẫm `#0f1a15`, nền sáng là giấy ngà `#f6f1e7`;
  - vàng đồng `#c9a24a` dùng làm điểm nhấn trên nền tối, đồng sẫm `#7a5a18` dùng cho nút và link trên nền sáng;
  - tiêu đề dùng Cormorant Garamond, nội dung dùng Be Vietnam Pro, góc bo 4px.
  - Lớp dùng chung mới: `site-eyebrow`, `site-ornament`, `site-copy`, `site-btn-gold` / `-line` / `-outline`, `site-link`, `site-chip`, `site-details`.
- **Trang chủ** (`pages/khach/HomePage.tsx` + `features/public-site/home/`) bỏ chuỗi hiệu ứng cuộn, nay gồm các mục:
  - **Đầu trang:** ảnh banner, khẩu hiệu, hai nút Đặt bàn và Xem thực đơn, giờ mở cửa hôm nay, địa chỉ, hotline. Chưa có ảnh banner thì hiện miếng bò tách nền.
  - **Giới thiệu** `#gioi-thieu`: ảnh trong khung viền đồng, các điểm nổi bật, số tầng / bàn / chỗ ngồi.
  - **Món đặc trưng** `#mon-dac-trung`: 6 món (món bán chạy trước), bấm vào món thì mở sách thực đơn đúng món; dưới là 2 set menu.
  - **Tin tức:** 3 bài mới nhất. Chưa có bài thì ẩn mục.
  - **Đặt bàn** `#dat-ban`.
  - Chữ và form luôn hiện. Chỉ ảnh và thẻ món hiện dần khi cuộn tới (`useReveal`).
- **Khung:**
  - Menu gồm Giới thiệu · Thực đơn · Tin tức · Liên hệ.
  - Nút Đặt bàn có viền vàng khi ở đầu trang chủ, chuyển sang vàng đặc khi thanh trên có nền.
  - Chân trang có tên quán chữ serif lớn, khẩu hiệu, hai nút Đặt bàn và Gọi, và 4 cột thông tin.
- **Tin tức, bài viết, 404, thực đơn dạng danh sách, khung Tư vấn món:** đổi theo bộ màu mới.
- **Sách thực đơn:** đổi cả bên trong trang.
  - Tiêu đề danh mục và tên món dùng chữ serif, giá màu đồng sẫm, thẻ món có viền đồng mảnh.
  - Bìa trước và bìa sau nền rêu, có khung đồng kép.
  - Kích thước và khoảng cách giữ nguyên để khớp `pagination.ts`.
- **Còn lại:**
  - `features/public-site/bep-than/` và `bep-than.css` không còn được dùng, có thể xóa.
  - Ảnh tách nền ở `public/images/site/bep-than/` vẫn được dùng (`home/assets.ts`).
- **Kiểm tra:**
  - lint, tsc và `vite build` không lỗi;
  - chụp ảnh `/`, `/tin-tuc`, `/thuc-don`, trang 404 ở khổ 1440 và 390; không trang nào tràn ngang.

## Hiệu ứng bắt mắt cho website (16/12/2026)

Bộ hiệu ứng dùng chung ở `features/public-site/home/effects.tsx`, CSS ở cuối `home.css`.
- **Quy tắc K3:** hiệu ứng luôn chạy, kể cả khi máy bật giảm chuyển động.
- **Chữ và form không bị ẩn chờ cuộn.** Chữ chỉ trồi lên một lần khi vừa tải; các hiệu ứng còn lại nằm trên phần trang trí.
- **Không tốn tài nguyên thừa:** canvas chỉ vẽ khi đang hiện trên màn hình và tab đang mở.

Các hiệu ứng:
- **Bụi vàng** (`GoldDust`, canvas):
  - hạt sáng đồng bay lên, lấp lánh, né con trỏ trong bán kính 120px;
  - có ở đầu trang chủ, mục Đặt bàn, dải đầu trang con (Tin tức, Thực đơn dạng danh sách), đầu bài viết và trang 404.
- **Chữ trồi lên từng từ** (`RiseText`): tiêu đề đầu trang chủ, trang con và bài viết. Nhãn, mô tả, nút và hàng thông tin hiện lần lượt sau đó.
- **Thị sai** (`useParallax`, đặt thuộc tính CSS `translate` để không đè `transform` có sẵn): ảnh banner và miếng bò ở đầu trang, ảnh trong khung Giới thiệu.
- **Ảnh Giới thiệu:** ảnh hiện bằng màn kéo từ trên xuống, sau đó khung đồng tự vẽ ra.
- **Số liệu đếm lên** (`CountUp`): số tầng / bàn / chỗ ngồi đếm từ 0 khi cuộn tới.
- **Dải chữ chạy** (`Marquee`): tên các món (món bán chạy trước) giữa mục Giới thiệu và Món đặc trưng, dừng khi rê chuột.
- **Thẻ nghiêng 3D** (`Tilt`): thẻ món và set menu nghiêng theo chuột, có vệt sáng chạy theo con trỏ. Màn cảm ứng không nghiêng.
- **Nhãn "Bán chạy"** trên món nổi bật.
- **Quầng sáng vàng theo chuột** (`useSpotlight`) ở mục Món đặc trưng và Đặt bàn. Thẻ form đứng yên để khách dễ gõ.
- **Nút vàng:** vệt sáng lướt qua khi rê chuột. Nút Đặt bàn ở đầu trang tự lướt mỗi 6 giây.
- **Thanh trên:** vạch vàng ở đáy cho biết đã cuộn được bao nhiêu phần trang.
- **Chuyển trang:** nội dung hiện mờ dần và trồi nhẹ.
- **Trang trí khác:** hình thoi trang trí xoay chậm, chữ "Cuộn xuống" ở góc phải đầu trang, số 404 lơ lửng, khung đồng hiện trên ảnh bài viết khi rê chuột.

Kiểm tra:
- lint, tsc không lỗi;
- đầu trang đạt 120 khung hình/giây trên máy dev;
- không tràn ngang ở 1440 và 390;
- không có lỗi JavaScript.

## Trang sách thực đơn kiểu thực đơn in (16/12/2026)

Vẫn giữ sách lật trang, nhưng làm lại bố cục bên trong trang (`flipbook/pagination.ts`, `FlipPages.tsx`, cuối `flipbook.css`).
- **Thay thẻ ảnh bằng dòng món:** mỗi món là một dòng gồm tên (chữ serif), dòng chấm, giá màu đồng, và mô tả tối đa 2 dòng bên dưới. Món tạm hết có nhãn "Tạm hết hôm nay" và chữ mờ đi.
- **Trang đầu mỗi danh mục:**
  - số chương La Mã (I, II…), tên danh mục, vạch đồng có hình thoi;
  - một ảnh **"Gợi ý của bếp"**: lấy món bán chạy có ảnh, không có thì lấy món đầu tiên có ảnh. Món đó có dấu ✦ trong danh sách.
  - Trang nhỏ (`compact`) không có ảnh.
- **Set menu:** cũng là dòng. Giá gốc gạch ngang nằm trên giá bán; mô tả liệt kê món trong set, kèm nhãn giờ phục vụ.
- **Mục lục:** bỏ ảnh tròn. Mỗi dòng gồm số chương La Mã, tên danh mục, dòng chấm và số trang.
- **Trang hẹp** (bề ngang trang dưới 300px, khi điện thoại xoay ngang): giá xuống dòng riêng dưới tên, không có dòng chấm.
- **Cách chia trang:** ước lượng chiều cao từng dòng theo độ dài tên / mô tả và bề ngang trang (`estimateRow`), rồi xếp lần lượt tới khi đầy trang.
  - Trang món chừa 4% chiều cao, trang set chừa 12%.
  - Đổi cỡ chữ hoặc giãn dòng trong `.fb-row*` thì phải sửa cả `pageMetrics`.
- **Tìm món / trợ lý mở `?mon=` / `?set=`:** vẫn lật tới đúng trang. Dòng món được tô nền đồng nhạt rồi tắt dần (`.fb-row--highlight`).
- **Kiểm tra:**
  - lint và tsc không lỗi;
  - lật hết sách ở 5 khổ (1440×900, 1024×768, 390×844, 360×640, 844×390): không trang nào bị cắt dòng cuối, không tên món nào bị cắt quá 2 dòng.

## Đợt "wow": trang chủ điện ảnh + thực đơn "dạ tiệc đêm" (16/12/2026)

Trang chủ (`features/public-site/home/`):
- `Intro.tsx`: màn mở đầu mỗi phiên một lần (sessionStorage `rb-intro-seen`): tên quán hiện từng chữ, vạch vàng, khẩu hiệu, rồi màn tách đôi. Bấm / nhấn phím để bỏ qua; không hiện khi vào bằng `/#…`. Gắn bằng portal vào `.site-root`.
- `HomeZoom.tsx`: khối 260svh, chữ lớn "THAN HỒNG" làm mặt nạ (multiply) cho ảnh món bán chạy, cuộn thì chữ phóng to tới khi ảnh phủ kín, rồi hiện câu chú thích.
- `DishRail.tsx`: món đặc trưng trượt ngang khi cuộn dọc (ghim ở màn ≥ 1024px), số thứ tự viền, ô cuối "Mở cuốn thực đơn". Màn nhỏ: vuốt ngang (scroll-snap).
- `effects.tsx` có thêm `useStickyProgress` (tiến độ 0..1 của khối dính, ghi style trong rAF).
- Lưu ý: `.rb-page` (khung chuyển trang) chỉ được animate `opacity`. Nếu animate `transform`, khung này thành khối chứa của `position: fixed`, làm hỏng màn mở đầu.

Thực đơn sách lật (`flipbook/`):
- Sân khấu tối: nền rêu thẫm, đèn rọi theo con trỏ (biến `--fx`/`--fy` trên `.fb-stage`), bụi vàng (`GoldDust`), bóng mặt bàn dưới sách. Thanh công cụ dùng tông tối. Trang giấy tự đặt lại biến màu riêng.
- Bìa: tên quán chữ nhũ vàng loang (`.fb-foil`), vệt sáng lướt qua (`.fb-cover__sheen`), góc khung dập vàng.
- Rê chuột qua dòng món có ảnh: ảnh xem nhanh bám theo con trỏ (`RowPeek.tsx`, đọc `data-img` / `data-name` trên `.fb-row`). Chỉ chạy với chuột, và ẩn khi sách đang lật.
- Bấm dòng món / set / ảnh "Gợi ý của bếp" mở thẻ chi tiết (`DishDetail.tsx`):
  - nội dung: ảnh lớn, giá, mô tả, lựa chọn / thành phần set, độ cay, dị ứng, nút "Đặt bàn thưởng thức" (`/#dat-ban`);
  - trên điện thoại là bảng trượt từ dưới lên;
  - Esc / nền / ✕ để đóng, Tab chỉ chạy trong thẻ, phím ← → không lật sách phía sau.
- Tên món trong dòng là `<button class="fb-row__open">`, có `::after` phủ cả dòng. Nút hiển thị inline nên không đổi chiều cao dòng mà `pagination.ts` đã ước lượng (đã chạy lại bộ kiểm tra tràn trang ở 5 cỡ màn hình, không dòng nào bị cắt).

## Lướt mượt hơn + sách "ảnh toàn trang xen kẽ" (16/12/2026)

Giảm giật khi cuộn (đo trên máy giả lập chậm gấp 4: khung hình trung vị 25–42ms → 17ms, p95 67–84ms → 33ms):
- Thanh trên không còn render lại React mỗi khung hình. `useScrollY` được thay bằng `useScrolledPast(ratio)`, chỉ render lại khi vượt ngưỡng. Thanh tiến trình dùng `useScrollProgressBar`, ghi thẳng `transform` và đo chiều cao trang bằng ResizeObserver.
- Bỏ `backdrop-filter: blur` ở thanh trên (khi cuộn, phải làm mờ lại nền phía sau ở mọi khung hình). Thay bằng nền rêu gần đặc.
- Bụi vàng (`GoldDust`): vẽ bằng ảnh mẫu dựng một lần (`drawImage`), không tạo gradient cho từng hạt ở mỗi khung hình. Bỏ `mix-blend-mode`, giới hạn DPR 1,5, không đọc layout trong sự kiện cuộn.
- Các animation vô hạn chỉ dùng `transform`/`opacity` (vạch "Cuộn xuống", vệt sáng nút vàng), không animate `clip-path` / `background-position`.

Sách thực đơn:
- Mỗi danh mục và set menu mở bằng một trang ảnh tràn trang (`PhotoPage`). Trang gồm ảnh món gợi ý, khung chỉ vàng có hình thoi, số chương La Mã, tên danh mục lớn, chú thích "Gợi ý của bếp" kèm tên món và giá. Bấm vào trang ảnh mở thẻ chi tiết món.
- Hai trang mở: trang ảnh bên trái, trang chữ đầu danh mục bên phải. Nếu lệch, chèn trang ảnh phụ (món có ảnh khác của danh mục trước) hoặc trang hoa văn (tên quán và khẩu hiệu).
- Bỏ ảnh nhỏ "Gợi ý của bếp" trong trang chữ. Món gợi ý vẫn có dấu ✦ (`suggestedId`). Mục lục và thanh danh mục nhảy tới trang ảnh mở chương.
- Đã chạy lại bộ kiểm tra tràn trang ở 5 cỡ màn hình: không dòng nào bị cắt.

## Trở lại màu "Bếp than đêm", video giới thiệu, bìa thực đơn da đen (16/12/2026)

- Chủ quán không thích màu xanh rêu, nên màu website trở lại bảng màu "Bếp than đêm":
  - nền tối đen than `#141110` / `#221c1a`;
  - điểm nhấn cam than hồng `#d9773f` (`--site-gold`, tên biến giữ nguyên);
  - nút / link trên nền sáng `#a63a0d`; nền sáng màu khói `#ede6da`.
  - Bố cục, font Cormorant Garamond và các hiệu ứng mới đều giữ nguyên. Các mã màu viết thẳng trong CSS/TSX của website cũng đã đổi theo.
- Trang chủ: khối chữ "THAN HỒNG" được thay bằng video giới thiệu (`home/HomeVideo.tsx`). Cuộn tới thì khung video nở từ một thẻ viền cam ra tràn màn hình, rồi chú thích + nút Đặt bàn hiện lên.
  - Video tắt tiếng, tự phát, lặp lại, và chỉ phát khi đang hiện trên màn hình. Có nút tạm dừng.
  - File: `public/videos/nha-hang.webm` và poster `nha-hang-poster.jpg`. Đây là video TẠM, dựng từ ảnh mẫu bằng `tools/video-gioi-thieu/render.mjs`. Có video quay thật thì chép đè, giữ tên file.
- Sách thực đơn:
  - bìa trước / sau bằng da đen mờ (vân da rất nhẹ, quầng sáng trên), khung chỉ đồng mảnh, tên quán chữ nhũ đồng than hồng;
  - trang chữ dùng mực than, giá màu cam than sẫm;
  - sân khấu, thanh công cụ và trang ảnh đổi sang tông than.

## Bỏ sách lật: thực đơn cuộn kiểu tạp chí, nền đen chữ đồng (16/12/2026)

Khách thấy sách khó lật (phải kéo góc, vuốt dễ trượt, khó tìm món), nên `/thuc-don` không còn là sách mà là một trang cuộn dài.
- Component: `features/public-site/menu/MenuView.tsx` (+ `menu.css`, `search.ts`, `DishDetail.tsx`); trang `pages/khach/MenuPage.tsx`.
- Bố cục, từ trên xuống:
  - phần mở đầu nền đen: tên quán chữ nhũ đồng, slogan, "N chương · M món · K set menu";
  - thanh dính ngay dưới thanh đầu trang: ô tìm món + dải các chương (số La Mã). Chương đang xem được tô và tự cuộn vào giữa dải;
  - mỗi chương mở bằng một ảnh lớn tràn bề ngang ("Chương I / Khai vị") kèm món "Gợi ý của bếp" (món bán chạy có ảnh);
  - bên dưới là các dòng món: ảnh nhỏ, tên, dấu chấm dẫn, giá màu đồng, mô tả 2 dòng, nhãn "Tạm hết hôm nay". Máy tính 2 cột, điện thoại 1 cột (giá nằm dưới tên);
  - set menu là các thẻ ảnh 4:3 (giá ưu đãi, giá gốc gạch ngang);
  - cuối trang: lời mời đặt bàn + số điện thoại.
- Tìm món ngay trên máy khách, không phân biệt dấu (`menu/search.ts`), kết quả nhóm theo chương. Đồng bộ với `?q=` (ô tìm ở thanh đầu trang vẫn dùng được). Bắt đầu tìm khi đang cuộn sâu thì trang tự đưa về đầu kết quả.
- Bấm một món mở thẻ chi tiết (ảnh lớn, mô tả, nút Đặt bàn). Đóng bằng Esc, nút ✕ hoặc bấm ra ngoài.
- Chatbot vẫn gửi link `/thuc-don?mon=<id>` / `?set=<id>`: trang cuộn tới món đó và làm nổi bật vài giây.
- `/thuc-don/danh-sach` cũ chuyển thẳng về `/thuc-don` (giữ tham số).
- Đã xóa: thư mục `features/public-site/flipbook/`, `pages/khach/FlipMenuPage.tsx`, `types/page-flip.d.ts`, ảnh nền giấy `public/images/menu/`, `tools/menu-textures/`, `MenuItemCard` không còn dùng trong `parts.tsx`, và gói npm `page-flip`. Cần xem lại thì lấy trong lịch sử git.
- Mục "Thực đơn dạng sách lật trang" bên dưới chỉ còn để tham khảo.

## Dọn hết màu xanh lá còn sót (16/12/2026)
- Nền chung `.site-ph` (đầu trang Tin tức, Giới thiệu, Liên hệ, 404, khối Đặt bàn…) và nền khung ảnh món ở trang chủ còn vệt xanh rêu: đổi sang than.
- Website khách thừa hưởng bộ màu xanh lá của app nhân viên (`styles/tokens.css`): viền mặc định của mọi phần tử, ô nhập, vòng focus, màu bôi chọn chữ, component shadcn, thanh cuộn, nền body. `site-theme.css` ghi đè các biến này trong `.site-root` (và `html:has(.site-root)` cho thanh cuộn / nền trang) sang tông than / đồng. Khu nhân viên không đổi.
- Đã dò màu tính toán của mọi phần tử trên 8 trang công khai: không còn màu nào có kênh xanh lá trội.
- Màu xanh lá còn giữ có chủ ý: chấm "Đang mở cửa" ở chân trang và `--site-success` (thông báo đặt bàn thành công).

## Đầu trang chủ kiểu bìa tạp chí, video khung cố định (17/12/2026)
- Đầu trang (`home/HomeHero.tsx`) không còn ảnh tràn màn hình với chữ rất to đè lên ảnh:
  - hàng trên: nhãn + tiêu đề (khẩu hiệu) bên trái; mô tả + nút Đặt bàn / Xem thực đơn bên phải;
  - hàng dưới: ảnh banner lớn bên trái; bên phải 2 ô món đặc trưng (món bán chạy có ảnh, bấm mở `/thuc-don?mon=<id>`) và ô giờ mở cửa / địa chỉ / điện thoại;
  - máy tính vừa một màn hình; điện thoại xếp dọc (ảnh 4:3, 2 ô món cạnh nhau, ô thông tin).
  - Bỏ ảnh trôi theo cuộn (thị sai) và chữ "Cuộn xuống" ở đầu trang.
- Video giới thiệu (`home/HomeVideo.tsx`) bỏ hiệu ứng khung nở to theo thao tác cuộn: khung 16:9 cỡ cố định có viền đồng lệch bên trái, chữ + nút Đặt bàn bên phải. Cuộn tới thì viền tự vẽ và video hiện bằng màn kéo, một lần. Vẫn tự phát khi hiện trên màn hình, có nút tạm dừng.

## Đầu trang một ảnh + tên quán khổng lồ, quản lý đổi ảnh (17/12/2026, bản chốt trong ngày)
- `home/HomeHero.tsx`: một ảnh tràn màn hình, phủ tối vừa đủ; giữa màn hình là danh hiệu (đường kẻ hai bên), **tên quán chữ hoa rất lớn** (h1), khẩu hiệu nghiêng, hai nút Đặt bàn · Xem thực đơn; dải mảnh ở đáy: giờ mở cửa · địa chỉ · điện thoại. Vừa một màn hình ở máy tính và điện thoại.
- Ảnh do quản lý đổi: Cấu hình → Website khách hàng → mục **"Đầu trang chủ"** → "Ảnh đầu trang chủ" (trường `heroImage` có sẵn, chỉ đổi nhãn; trước ghi "Ảnh bìa sách thực đơn"). Khẩu hiệu và danh hiệu cũng ở mục này. Để trống ảnh thì backend dùng ảnh bìa ở mục Thông tin; cả hai cùng trống thì dùng `HERO_FALLBACK` (`public/images/site/hero/khong-gian.webp`).
- Bỏ trình chiếu 3 ảnh (`HERO_SLIDES`, ảnh `wagyu-a5.webp`, `bep-than.webp`).
- Ảnh đầu trang (17/12/2026): phòng ăn steakhouse sang trọng tạo bằng AI theo prompt ở `seed-images/website/PROMPT_ANH_WEBSITE.md` mục 1 (bản gốc 8360 × 4705 px, lưu thu nhỏ 2560 × 1441 px: JPG 594 KB, WebP 312 KB; đã thay các ảnh AI thử trước đó). Ảnh mẫu dev: `seed-images/website/dau-trang-khong-gian.jpg` (khai trong `website/danh-sach.csv`; đã bỏ `hero.png` cũ và ảnh Tomahawk thử trước đó). Ảnh mặc định khi chưa cấu hình: `public/images/site/hero/khong-gian.webp` (`HERO_FALLBACK`). CSDL đã có ảnh đầu trang (kể cả `rms_db`) **không tự đổi**: quản lý tải ảnh trong Cấu hình → Website → Đầu trang chủ (giới hạn 2 MB; ảnh PNG lớn nên chuyển sang JPG). DB xem thử `rms_ui_preview` đã đổi qua chính API cấu hình.

## Đầu trang "trình chiếu điện ảnh" (17/12/2026, đã thay bằng bản một ảnh bên trên)
- `home/HomeHero.tsx`: màn hình chia đôi. Trái nền than: nhãn, tiêu đề, mô tả, hai nút, giờ mở cửa · điện thoại · địa chỉ; dưới cùng là số thứ tự + tên ảnh đang chiếu (bấm mở `/thuc-don?q=…`) và 3 vạch chọn ảnh có thanh tiến trình. Phải: 3 ảnh tự chuyển mỗi 6,5 giây, mờ dần qua nhau và phóng chậm. Điện thoại: ảnh trên, chữ dưới.
- Ảnh mới, sang hơn ảnh phòng ăn tối cũ: Set Tomahawk với vang đỏ, Wagyu A5 vân mỡ, đầu bếp bên bếp than (`public/images/site/hero/`, WebP ≤ 1600px, nguồn ghi ở `NGUON_ANH.md` cùng thư mục; danh sách ở `HERO_SLIDES`, `home/assets.ts`). Có ảnh chụp thật thì chép đè, giữ tên file.
- Ảnh banner trong Cấu hình → Website (`hero_image_url`) **không còn dùng ở trang chủ**.
- `DishRail.tsx`: sửa lỗi kiểu `thumb(d.image ?? null, 480)`. Ảnh thu nhỏ `/anh-nho/...` cần backend có `ThumbnailController` (khởi động lại backend sau khi kéo code).

## Đầu trang ảnh tràn + thẻ chữ nổi, Set menu xen kẽ ảnh (17/12/2026, thay bản bìa tạp chí cùng ngày)
- Đầu trang (`home/HomeHero.tsx`): ảnh banner tràn màn hình, phủ tối nhẹ ở mép trên / dưới. Chữ nằm trong một thẻ nền than gần đặc ở góc trái dưới (viền đồng mảnh, 4 góc đồng): nhãn, tiêu đề, mô tả, hai nút, rồi giờ mở cửa · điện thoại · địa chỉ. Bỏ 2 ô món ở đầu trang (món đã có ở mục Món đặc trưng).
- Set menu ở trang chủ (`home/HomeSignatures.tsx`, `SetRow`): mỗi set một hàng, ảnh lớn 4:3 trong khung viền đồng lệch một bên, chữ bên kia; set sau đảo chiều. Chữ: "Set 01", tên, mô tả, giá ưu đãi + giá gốc gạch, nhãn "Tiết kiệm x%" trên ảnh, các món trong set (2 cột, dấu thoi đồng), nút Xem chi tiết (`/thuc-don?set=<id>`). Điện thoại: ảnh trên, chữ dưới.

## Thực đơn dạng sách lật trang (flipbook) — đã thay bằng thực đơn cuộn ngày 16/12/2026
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
- Thẻ món có ảnh lớn (đã thay bằng dòng món kiểu thực đơn in ngày 16/12/2026, xem mục trên):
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

## Sửa lỗi kiểm thử 16/12/2026 (website + chatbot công khai)
- Đặt bàn: SĐT dạng `+84…` được đổi về `0…` trước khi kiểm tra (dùng chung `ReservationRules`, cả lịch do nhân viên tạo), nên giới
  hạn 3 lịch sắp tới mỗi SĐT và hồ sơ khách không bị tách đôi.
- Đặt bàn công khai: giờ phải đúng khung `slotMinutes` (19:07 → 422 ở ô giờ); gửi `areaId` sai (vd. `abc`) → 422 ở ô khu vực,
  không còn lặng lẽ tự xếp khu.
- Chatbot (website và trang QR): câu hỏi rỗng → 422 ở ô `message` (trước là 409); câu có số người rất lớn
  ("99999999999 người") không còn lỗi 500.
- Chatbot có giới hạn tần suất (`PublicRateLimiter`, trong bộ nhớ, cửa sổ 1 phút): website 20 câu / IP; trang QR 40 câu / bàn
  (tính theo mã QR, không theo IP, vì khách dùng Wi-Fi nhà hàng thường chung một IP công khai). Quá giới hạn → 429; khung chat ở
  website và trang QR hiện đúng lời nhắn của máy chủ (429 / 422) thay cho câu "đang bận" chung chung.
- Tiêu đề tab theo từng trang (`usePageTitle`): "Thực đơn — Royal Beef", "Tin tức & ưu đãi — …", "Không tìm thấy trang — …",
  tên bài viết; trang chủ giữ "Tên – slogan". `PublicLayout` không tự đặt tiêu đề nữa (effect của layout chạy sau trang con).
- Nút chatbot che ô nhập form đặt bàn trên điện thoại (lỗi cũ): kiểm tra lại ở 390px, không còn tái hiện (nút đã tự ẩn khi form
  hiện trên màn hình).
- Kiểm thử: thêm bước BUG-009/010/011/014/015/016 vào `tests/api/15-website-khach.mjs`.
