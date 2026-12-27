# Tiến độ phân hệ Đặt món (khách tại bàn) – Bếp – Thu ngân

Cập nhật: 14/11/2026. Làm theo đặc tả `DacTa_UC_DatMon_Bep_ThuNgan.docx` (nguồn sinh: `tools/dac-ta/`).
Khi sửa chức năng: cập nhật file này **và** đặc tả.

## Kế hoạch
1. **Đợt 1 — XONG**: gọi món tại bàn bằng QR, màn hình bếp, sơ đồ bàn của thu ngân. Đồng bộ ngay giữa các màn hình.
2. **Đợt 2 — XONG**: gọi nhân viên, yêu cầu thanh toán; thu ngân xử lý yêu cầu, hủy món / hủy đơn, chuyển bàn, lập hóa đơn, thu tiền (mã QR chuyển khoản), danh sách hóa đơn, thông báo.
   - Bên Quản lý: tài khoản nhận tiền trong Cấu hình hệ thống; doanh thu thật trên Dashboard.
3. **Đợt 3 — XONG**: bếp khai báo công thức định lượng và kiểm tra nguyên liệu; thu ngân nhập chấm công từ Excel, tính và chốt bảng lương.

## Đợt 1 đã làm

### Database
- `db/migration/V10__dat_mon_bep.sql`:
  - Món tạm hết trong ngày (`dishes.sold_out_date`, tự hết hiệu lực sang ngày khác).
  - Món trong đơn: số đợt gọi, người bắt đầu chế biến, người mang ra, nguồn hủy (khách / thu ngân / bếp), lý do và thời điểm hủy.
  - Mã đơn theo tháng `DH2611-001`, dùng chung bộ đếm `doc_sequences`.
- `db/dev/V10_1__dat_mon_mau.sql`: 3 bàn đang có khách (T03, VIP01, SV01), món ở đủ các trạng thái, 1 món tạm hết.

### Backend (`com.rms.ordering`)
- `LiveEvents`: đẩy sự kiện "có thay đổi" qua SSE tới màn hình bếp, thu ngân và trang của từng bàn, phát sau khi lưu xong. Trình duyệt tự nối lại khi mất kết nối.
- `OrderCore`: đọc bàn, đơn đang mở, món trong đơn, giờ mở cửa.
- `QrOrderingService` / `QrOrderingController` (`/api/public/qr/{mã bàn}/...`, không đăng nhập): thông tin bàn, thực đơn, gửi giỏ món, hủy món chờ chế biến, kênh sự kiện của bàn.
- `KitchenService` / `KitchenController` (`/api/bep/...`, vai trò Bếp): hàng chờ, bắt đầu / hoàn thành (từng món hoặc cả thẻ), hoàn tác trong 30 phút, hủy món kèm lý do (báo thu ngân), món tạm hết, chi tiết đơn.
- `CashierService` / `CashierController` (`/api/thu-ngan/...`, vai trò Thu ngân): sơ đồ bàn, món chờ mang ra, chi tiết đơn, đánh dấu đã mang ra.
- Phân quyền: `/api/public/**` công khai, `/api/bep/**` Bếp, `/api/thu-ngan/**` Thu ngân.
- Thông báo "Bếp hủy món" gửi thu ngân; bấm vào mở chi tiết đơn.
- Trang Khu vực bàn (Quản lý): API bàn trả thêm `qrToken`.

### Frontend
- **Trang đặt món** `/goi-mon/:mã-bàn` (`pages/goi-mon/QrOrderPage.tsx`, `features/ordering/QrParts.tsx`):
  - Giao diện kiểu app đặt đồ ăn trên điện thoại.
  - Thanh danh mục dính đầu trang, nút (+) và bộ tăng giảm trên từng món, tấm trượt chi tiết món (ghi chú nhanh: ít cay, không hành…), thanh giỏ hàng nổi, giỏ lưu trên máy.
  - Tab "Món đã gọi" theo đợt, trạng thái và thanh tiến độ từng món, hủy món chưa làm.
- **Màn hình bếp** `/bep` (`pages/bep/KitchenDisplayPage.tsx`):
  - Kiểu KDS: toàn màn hình, nền tối, hai cột Chờ / Đang chế biến, thẻ theo bàn + đợt gọi, đồng hồ chờ (cam 15′, đỏ 25′), ghi chú nổi màu vàng.
  - Cách xem "Theo món", lọc danh mục, nút "Bắt đầu ca" để bật âm báo, thẻ mới nhấp nháy kèm âm báo.
  - Hủy món kèm lý do, bảng món tạm hết, chi tiết đơn của bàn, dải "Vừa hoàn thành" để hoàn tác.
- **Khu Thu ngân** (khung trang dùng chung, menu riêng):
  - `/thu-ngan`: sơ đồ bàn theo khu vực, lọc nhanh, thẻ bàn (tạm tính, thời gian ngồi, số món đang làm / chờ mang ra, lịch đặt trước), khung "Món chờ mang ra".
  - `/thu-ngan/don/:id`: chi tiết đơn, đã mang ra từng món / tất cả, in tạm tính.
  - `/thu-ngan/thong-bao`: thông báo.
- **Quản lý – Khu vực bàn**: nút **Mã QR** ở danh sách bàn và trong hộp sửa bàn. Hộp này hiện mã QR, cho sao chép / mở thử đường dẫn và in để dán lên bàn. Dùng thư viện `qrcode` (mới thêm).
- Đã bỏ trang tạm `StaffAreaPage` (Thu ngân, Bếp đã có trang thật).

### Đã chạy thử
- API: 23/23 bước đạt.
- Chrome (khách trên khung iPhone + bếp + thu ngân cùng lúc): 22/22 bước của luồng chính đạt, cộng 2/2 bước mã QR bên Quản lý (chạy riêng).
  - Khách gửi món → bếp thấy ngay; bếp bắt đầu / hoàn thành → khách thấy ngay; thu ngân đánh dấu đã mang ra → khách thấy ngay.
  - Bếp hủy món → khách thấy lý do, thu ngân nhận thông báo; món tạm hết → khách thấy.

## Đợt 2 đã làm

### Database
- `db/migration/V11__thu_ngan_thanh_toan.sql`:
  - Yêu cầu của khách: hình thức thanh toán khách chọn, thông tin xuất VAT, thời điểm hủy.
  - Hóa đơn: lý do / người / thời điểm hủy. Bỏ ràng buộc "1 đơn – 1 hóa đơn" để giữ lại hóa đơn đã hủy; vẫn chỉ một hóa đơn còn hiệu lực mỗi đơn (kiểm tra trong code).
  - Khoản thu: tiền khách đưa (để tính và in tiền thối).
  - Tài khoản nhận tiền ở `system_settings` (khóa `payment.*`).
  - Mã hóa đơn theo tháng `HD2611-001`, dùng chung `doc_sequences`.
- `db/dev/V11_1__hoa_don_mau.sql`: khoảng 63 ngày lịch sử bán hàng có hóa đơn đã thanh toán (để Dashboard có số liệu), 2 yêu cầu đang chờ hôm nay, tài khoản nhận tiền mẫu. Chi tiết ở `DU_LIEU_GIA.md`.

### Backend (`com.rms.ordering`)
- `VietQr`: tạo nội dung mã QR chuyển khoản chuẩn VietQR (EMVCo, CRC16) ngay trên máy chủ, không gọi dịch vụ ngoài.
- `PaymentSettingsService` / `Controller` (`/api/settings/payment`, Quản lý): xem / lưu / xóa tài khoản nhận tiền. Tên chủ tài khoản tự chuyển thành in hoa không dấu.
- `ServiceRequestService`:
  - Phía khách: gọi nhân viên (UC-KH-05), yêu cầu thanh toán (UC-KH-06), hủy yêu cầu còn Mới.
  - Phía thu ngân (UC-TN-06): danh sách, chuyển cho nhân viên (phục vụ / thu ngân / bếp), hoàn thành, hủy.
  - Mỗi bàn tối đa một yêu cầu hỗ trợ và một yêu cầu thanh toán đang chờ.
  - Thông báo cho Thu ngân; bấm thông báo mở trang Yêu cầu.
- `InvoiceService`:
  - Xem trước và lập hóa đơn (UC-TN-07): chặn khi còn món Chờ / Đang chế biến; gộp cùng món cùng giá; kiểm tra mã số thuế.
  - Thu tiền nhiều hình thức (UC-TN-08): tổng phải khớp, kiểm tra tiền khách đưa.
  - Thanh toán xong: đơn Hoàn tất, món Đã xong → Đã mang ra, bàn Trống, yêu cầu thanh toán Hoàn thành.
  - Hủy hóa đơn chưa thanh toán, có lý do (UC-TN-09); danh sách lọc 31 ngày, tổng theo hình thức.
- `CashierService`:
  - Tra cứu đơn (UC-TN-02).
  - Hủy món / hủy đơn có lý do (UC-TN-04); hủy đơn hủy theo các yêu cầu đang chờ.
  - Chuyển bàn (UC-TN-05): yêu cầu đang chờ đi theo; mã QR bàn cũ không còn thấy đơn.
  - Sơ đồ bàn thêm cờ gọi nhân viên / yêu cầu thanh toán, số yêu cầu chờ, số hóa đơn chưa thu, doanh thu hôm nay thật.
- `QrOrderingService`: thông tin bàn trả thêm yêu cầu đang chờ, hóa đơn chờ thanh toán (kèm mã QR), trạng thái "vừa thanh toán".
- `SalesDashboardService` / `Controller` (`/api/dashboard/revenue`, `/api/dashboard/top-dishes`): doanh thu theo giờ / ngày / tuần kèm kỳ trước, 5 món bán chạy / 5 món bán chậm, tính từ hóa đơn đã thanh toán.
- Nhật ký (module `cashier`): lập / thanh toán / hủy hóa đơn, hủy món / đơn, chuyển bàn, chuyển / hủy yêu cầu.

### Frontend
- **Trang đặt món**:
  - Gọi nhân viên: loại, gợi ý nhanh, trạng thái "Đang chờ" / "Nhân viên … đang đến", hủy yêu cầu.
  - Yêu cầu thanh toán: món và tạm tính, cảnh báo món chưa xong, hình thức, VAT.
  - Hóa đơn tự mở khi thu ngân lập, kèm mã QR chuyển khoản.
  - Lời cảm ơn khi đã thanh toán.
- **Thu ngân**:
  - Chi tiết đơn: thẻ yêu cầu và hóa đơn, các nút Hủy món, Hủy đơn, Chuyển bàn, Lập hóa đơn, Thu tiền.
  - Hộp thu tiền: nhiều hình thức, còn phải thu / tiền thối, mã QR khi có chuyển khoản, in hóa đơn.
  - Trang mới: `/thu-ngan/yeu-cau` (âm báo yêu cầu mới, tô đỏ quá 5 phút), `/thu-ngan/don-hang`, `/thu-ngan/hoa-don` (chi tiết, in, hủy, thu tiền).
  - Sơ đồ bàn: chuông / hóa đơn trên thẻ bàn, nhãn "Chờ thanh toán", ô Yêu cầu đang chờ.
- **Quản lý**:
  - Cấu hình hệ thống thêm tab **Thanh toán** (tài khoản nhận tiền, danh sách ngân hàng theo mã BIN).
  - Dashboard Doanh thu và Món ăn đọc số liệu thật; đã xóa `mocks/dashboard.ts`.

### Đã chạy thử
- API: 71/71 bước đạt.
- Chrome, khách trên khung iPhone + thu ngân + quản lý: 32/32 bước đạt.
  - Thay đổi hiện ngay ở cả hai phía: gọi nhân viên → thu ngân chuyển → khách thấy "đang đến".
  - Luồng thanh toán: yêu cầu thanh toán → lập hóa đơn → khách thấy QR → thu 2 hình thức → khách thấy "Cảm ơn".
  - Chuyển bàn, hủy đơn, danh sách hóa đơn / đơn, cấu hình tài khoản, Dashboard.

## Đợt 3 đã làm

### Database
- `db/migration/V12__cham_cong_luong.sql`:
  - Chấm công: nguồn (Excel / nhập tay), người và thời điểm nhập / sửa.
  - Kỳ lương: người tạo, người chốt, thời điểm chốt.
  - Bảng lương: tên vai trò lúc tính.
- `db/dev/V12_1__cham_cong_mau.sql`: chấm công khoảng 1,5 tháng, 2 dòng thiếu giờ ra, kỳ lương tháng trước đã chốt.
- `application.properties`: nâng giới hạn tải file lên 5 MB. Spring mặc định 1 MB; giới hạn 2 MB của file chấm công kiểm tra trong code. File quá lớn trả lỗi 422 "File quá lớn".

### Backend
- `com.rms.payroll.SheetIO`: tự đọc .xlsx (zip + XML, có chặn file nén "bom") và .csv (UTF-8 / BOM, dấu phẩy hoặc chấm phẩy, ngoặc kép). Tự ghi .xlsx cho file mẫu và file dòng lỗi. Không thêm thư viện.
- `AttendanceService` (UC-TN-10, 11):
  - Tìm dòng tiêu đề cột trong 10 dòng đầu.
  - Nhận diện nhân viên theo tên đăng nhập / email.
  - Hiểu ô ngày / giờ kiểu số của Excel, "dd/MM/yyyy", "8h". Ngày sai (31/02) là lỗi, không tự chỉnh.
  - Ca qua đêm.
  - Báo lỗi: chồng giờ (trong file và với dữ liệu có sẵn), ca quá 16 giờ, ngày ở tương lai, kỳ đã chốt.
  - Dòng trùng: bỏ qua / ghi đè. Máy chủ kiểm tra lại khi nhập.
  - Thêm / sửa / xóa tay (bắt buộc ghi chú); tổng giờ theo nhân viên.
- `PayrollService` (UC-TN-12):
  - Tạo kỳ: không chồng kỳ khác, tối đa 62 ngày.
  - Tính lương; tính lại vẫn giữ phụ cấp / khấu trừ.
  - Phụ cấp / khấu trừ bắt buộc có ghi chú.
  - Chốt: chặn khi còn dòng thiếu giờ ra hoặc kỳ chưa kết thúc; tính lại lần cuối trước khi chốt.
  - Phiếu lương.
- `RecipeService` (UC-BEP-06, 07):
  - Danh sách món + giá vốn ước tính.
  - Lưu công thức (thay toàn bộ): chặn trùng nguyên liệu, nguyên liệu đã ngừng dùng, định lượng ≤ 0 hoặc quá 3 số lẻ.
  - Số phần còn làm được theo món; tồn kho theo nguyên liệu.
- Phân quyền theo đường dẫn có sẵn: `/api/thu-ngan/attendance|payroll|employees` (Thu ngân), `/api/bep/recipes|stock-check|ingredient-options` (Bếp).
- Nhật ký module `payroll`, `kitchen`.

### Frontend
- **Bếp** (cùng nền tối với KDS, có thanh chuyển trang Hàng chờ · Kiểm tra nguyên liệu · Công thức):
  - `/bep/nguyen-lieu`: theo món (số phần, nguyên liệu giới hạn, nút Đánh dấu tạm hết khi còn 0 phần) và theo nguyên liệu; lọc danh mục, tình trạng.
  - `/bep/cong-thuc/:món`: danh sách món (lọc "Chưa có"), form định lượng, giá vốn / phần và % giá bán. Hỏi lại khi rời form chưa lưu hoặc khi xóa hết công thức.
- **Thu ngân**:
  - `/thu-ngan/cham-cong`: lọc nhân viên / khoảng ngày, tổng giờ theo nhân viên, thêm / sửa / xóa.
  - Hộp **Nhập từ Excel**: tải file mẫu, xem trước có lọc Hợp lệ / Trùng / Lỗi, chọn cách xử lý dòng trùng, tải file các dòng lỗi.
  - `/thu-ngan/bang-luong` và `/thu-ngan/bang-luong/:id`: tạo kỳ, phụ cấp / khấu trừ, tính lại, chốt, in bảng lương / phiếu lương.
- **Trang Nhật ký** (Quản lý): thêm tên module Bếp, Thu ngân, Chấm công – lương. Trước đây các dòng nhật ký của đợt 1–2 hiện trống tên module.

### Đã chạy thử
- API: 55/55 bước đạt.
  - Dùng file Excel thật tạo bằng openpyxl (ô ngày / giờ kiểu số, có dòng tên bảng phía trên), file CSV, file mẫu và file dòng lỗi đọc lại được.
- Chrome: 23/23 bước đạt.
  - Thu ngân: nhập file, thêm tay, tạo kỳ, phụ cấp, chặn chốt, in phiếu lương.
  - Bếp: kiểm tra nguyên liệu, khai báo công thức.

## Khác đặc tả / lưu ý
- **Combo → Set menu** (19/11/2026): combo cũ mở rộng thành set có giá, bán trên trang đặt món; Chatbot dùng chính các set này để gợi ý (xem mục "Làm mới thực đơn").
- **Lọc nhanh** (không cay / chay / không chứa chất gây dị ứng) chưa làm, đưa sang "phát triển sau" trong đặc tả.
- **Giờ mở cửa**: ngoài giờ trong Cấu hình hệ thống thì khách chỉ xem thực đơn, không gửi món được. Khi test ngoài giờ, sửa giờ mở cửa trong Cấu hình hệ thống.
- Món chưa có ảnh hiển thị ô màu kèm biểu tượng (dữ liệu mẫu chưa có ảnh món).
- **Đợt 2** (đặc tả đã cập nhật theo):
  - Khách được hủy yêu cầu thanh toán khi còn Mới và chưa có hóa đơn.
  - Lời cảm ơn hiện 15 phút sau khi thanh toán.
  - Lọc "Đang mở" ở Đơn hàng không gồm đơn chờ thanh toán.
  - Tài khoản nhận tiền đặt ở Cấu hình hệ thống → Thanh toán.
- **Đợt 3** (đặc tả đã cập nhật theo):
  - Giờ ra để trống khi nhập vẫn hợp lệ, đánh dấu "Thiếu giờ ra".
  - Kỳ lương tối đa 62 ngày, chỉ chốt khi kỳ đã kết thúc.
  - Tình trạng món: Sắp hết = 1–5 phần.
- Tài khoản nhận tiền trong dữ liệu mẫu là **giả** (Vietcombank 1234567890). Trước khi dùng thật, Quản lý phải sửa ở Cấu hình hệ thống → Thanh toán.

## Chỉnh giao diện (sau đợt 3, theo yêu cầu rà từng trang)

- **Màn hình chờ khi mở web** (15/11/2026): thay màn hình trắng bằng hình động kiểu Pac-Man: miệng tròn xanh lá thương hiệu đứng yên, các món (bò bít tết, hamburger, ly nước, khoai tây chiên — theo chủ đề món bò của nhóm, không dùng hình con bò) trượt vào miệng; chữ "Chờ chút, món ngon sắp lên…".
  - Viết sẵn trong `frontend/index.html` (hiện ngay, trước khi JavaScript tải xong); áp chế độ sáng / tối đã lưu trước khi vẽ để không chớp trắng.
  - Dùng lại cho lúc kiểm tra đăng nhập và lúc chuyển hướng trang chủ (`components/common/PageLoader.tsx`, thay vòng xoay cũ). Đổi chữ: hằng `LOADER_TEXT` và dòng chữ trong `index.html`.
  - Chỉ hiện khi phải chờ quá **0,3 giây**, mờ dần lên. Trang tải nhanh thì không thấy màn hình chờ (tránh nháy), chỉ thấy nền cùng màu với web. Không cố tình giữ lâu hơn thời gian tải thật. Chuyển trang trong ứng dụng không hiện màn hình này.
  - Tắt hiệu ứng khi máy bật "giảm chuyển động". Chỉ đổi giao diện, không ảnh hưởng chức năng / đặc tả.
  - **Đổi sang chủ đề Royal Beef (19/11/2026):** bỏ hẳn hình Pac-Man xanh lá (của Green Lotus). Hình mới vẽ bằng SVG + CSS: thớt gỗ có tay cầm, **miếng steak chín dần từ trái sang** (thanh "độ chín": hồng → nâu, lặp mỗi 3,6 giây), viền mỡ và vệt nướng, dao nĩa vàng đồng, nhánh hương thảo, hạt tiêu / muối, khói bốc. Màu Royal Beef (nền kem / nâu than, vàng đồng) cho mọi trang; giữ chữ "Chờ chút, món ngon sắp lên…". Co theo màn hình (rộng tối đa 340px, 84% bề ngang điện thoại). Giảm chuyển động: steak đứng yên ở mức chín vừa. Hình vẽ trong `index.html` và `PageLoader.tsx` phải giống hệt nhau. Sửa luôn tiêu đề tab "Royal Beef — Quản lý nhà hàng", mô tả trang và favicon (đầu bò vàng đồng trên nền đỏ rượu) — không còn chữ Green Lotus / "GL".
- **Phông chữ số** (15/11/2026): bỏ JetBrains Mono (số 0 có chấm ở giữa, rối mắt), dùng **Inter** với số đều cột cho mọi chỗ hiển thị số (tiền, giờ, số lượng, mã đơn / hóa đơn, đồng hồ bếp, trục biểu đồ).
  - Sửa ở `styles/tokens.css` (`--font-mono`), `globals.css` (lớp `font-mono` luôn `tabular-nums`), `main.tsx` (nạp `@fontsource-variable/inter`, gỡ gói JetBrains Mono), trục biểu đồ ở Dashboard quản lý và Dashboard kho. Số trong ô bảng không xuống dòng giữa chừng (mã HĐ "HD2611-154" bị ngắt dòng khi đổi phông).
  - Đã so sánh 5 phông: Plus Jakarta Sans có số 1 giống chữ l; Roboto Mono, DM Mono có số 0 gạch chéo. Chỉ đổi giao diện; bản in hóa đơn / phiếu lương dùng phông riêng, không đổi.
- **Trang đặt món của khách (QR) làm lại giao diện** (15/11/2026), theo ảnh mẫu app đặt đồ ăn người dùng gửi; chức năng giữ đúng UC-KH-01..06.
  - Bảng màu riêng cam – đỏ ấm (#FF6B2C, nền kem #FFF8F2), không dùng màu xanh của trang quản lý.
  - Thực đơn: lời chào + ô tìm kiếm; banner tự chuyển 3 món bán chạy nhất tuần; danh mục dạng ô biểu tượng dính đầu trang khi cuộn; hàng **Món nổi bật** (bán chạy hạng 4–10); lưới món 2 cột. Món chưa có ảnh dùng ô màu theo danh mục kèm biểu tượng (biểu tượng / màu tự gán theo tên danh mục).
  - Chi tiết món và giỏ món là **màn hình riêng toàn trang** (đường dẫn `?mon=` / `?gio=1`, nút Quay lại của điện thoại đóng được). Giỏ có nút xóa hết (hỏi lại).
  - Thanh tab dưới: Thực đơn · Món đã gọi · Gọi nhân viên · Thanh toán (thay 2 nút ở đầu trang). Thông báo nổi của trang khách hiện ở phía dưới để không che nút.
  - Backend: API thực đơn công khai trả thêm `bestSellers` (món bán chạy 7 ngày, ít số liệu thì 30 ngày, tối đa 10) — `QrOrderingService.menu`.
  - Không làm theo ảnh mẫu (không có dữ liệu / ngoài phạm vi): kích cỡ / món thêm có giá, đánh giá sao, calo, khuyến mãi, phí giao hàng, Yêu thích / Hồ sơ (khách không có tài khoản). Đặc tả UC-KH-02 đã cập nhật.
  - Trang đẹp hơn nhiều khi có ảnh món thật: Quản lý tải ảnh ở trang Món ăn (dữ liệu mẫu chưa có ảnh).
  - Đã chạy thử trên khung iPhone: banner, danh mục, tìm kiếm, chi tiết, giỏ, gửi món (bếp nhận ngay), hủy món, gọi nhân viên, yêu cầu thanh toán — 11/11 đạt.
- **Trang đặt món QR làm lại theo thiết kế Figma của nhóm** (16/11/2026), thay bản màu cam hôm trước. Luồng giữ đúng đặc tả (gửi món thẳng tới bếp, gọi thêm nhiều đợt, cuối bữa yêu cầu thanh toán, trả tại quầy); bỏ màn quét QR và phần sinh nhật của thiết kế.
  - **Bộ màu + phông riêng** chỉ cho trang khách: `features/ordering/qr-theme.css` (biến `--qr-*`, đỏ đậm #A71E25, bản tối #E2333B trên nền #0B0B0B), phông **Be Vietnam Pro** (`@fontsource/be-vietnam-pro`, chọn thay Urbanist của Figma vì Urbanist không có bộ chữ tiếng Việt). Sáng / tối tự theo điện thoại, có nút đổi (lưu trên máy).
  - Trang chính: "Bạn đang ngồi tại · Bàn …", nút Gọi nhân viên, **Món của tôi**; ảnh bìa + ô tìm kiếm + nút **Sắp xếp & lọc** (giá tăng / giảm, bán chạy; lọc bán chạy, chay, không cay, có cay, không chất dị ứng — lọc trên điện thoại); danh mục dạng viên có ảnh món (chưa có ảnh thì biểu tượng), chọn danh mục thì lọc danh sách; **Bán chạy** (thẻ dọc); **Tất cả món** (dòng); thanh nổi "[n] món | Xác nhận gọi món".
  - Màn hình riêng: chi tiết món (ghi chú cho bếp dạng danh sách lựa chọn "Miễn phí"), giỏ món (ghi chú từng món, giỏ trống có gợi ý món bán chạy), **Đã gửi tới bếp**, **Món của tôi** (theo dõi: Đã gửi → Đang chuẩn bị → Sắp xong → Sẵn sàng → Chúc ngon miệng, theo trạng thái món thật; kèm danh sách món theo đợt, hủy món, nút Gọi nhân viên / Thanh toán), **Thanh toán** (kiểu màn Checkout: nơi dùng bữa, món, chi tiết thanh toán, hình thức, VAT), **Hóa đơn** (mã hóa đơn, mã QR chuyển khoản), **Cảm ơn**.
  - **Ảnh bìa trang đặt món**: Quản lý tải ở Cấu hình hệ thống → Thông tin nhà hàng. `V13__anh_bia_trang_dat_mon.sql` (cột `restaurant_info.cover_image_url`), lưu qua `ImageStore` như ảnh món; API thông tin bàn công khai trả `coverImage`.
  - **Tranh minh họa theo dõi đơn**: chờ nhóm gửi 5 tranh xuất từ Figma. Đặt file vào `frontend/public/qr/tracking/` với tên `sent.png`, `cooking.png`, `almost.png`, `ready.png`, `served.png` là tự hiện; chưa có file thì dùng minh họa đơn giản (biểu tượng trên nền đỏ).
  - Không làm theo thiết kế (không có dữ liệu / khác UC): tùy chọn có giá thêm, calo, thời gian phục vụ dự kiến, đánh giá sao, mã khuyến mãi, phí phục vụ 10%, email nhận hóa đơn, thanh toán online, thanh toán trước khi bếp làm. Đặc tả UC-KH-02 đã cập nhật (lọc nhanh chuyển từ "phát triển sau" vào UC).
  - Đã chạy thử trên khung iPhone (sáng + tối): ảnh bìa từ Cấu hình, phông, danh mục, sắp xếp / lọc, chi tiết, giỏ, gửi món (bếp nhận ngay), theo dõi theo trạng thái bếp, gọi nhân viên, yêu cầu thanh toán, đổi sáng / tối — đạt.
- **Danh mục trên trang khách: bấm để cuộn tới mục** (16/11/2026, theo yêu cầu sau khi quét thử trên điện thoại): bấm viên danh mục → cuộn nhanh xuống đúng mục trong "Tất cả món" thay vì chỉ hiện món của danh mục đó; "Tất cả" → về đầu danh sách; tự cuộn thì viên danh mục tương ứng sáng (và tự trượt ngang cho thấy); đang tìm / lọc mà bấm danh mục thì bỏ tìm / lọc rồi cuộn. Đặc tả UC-KH-02 cập nhật. Đã chạy thử 6/6.
- **Màn hình bếp làm lại kiểu KDS** (16/11/2026, theo bố cục Lightspeed + tính năng học từ Toast, không dùng logo / tên thương hiệu):
  - Mỗi bàn một thẻ, trong thẻ chia đợt gọi (đợt mới nhất ở trên, nhãn "Mới gọi thêm"), mỗi đợt có đồng hồ riêng; sọc màu theo trạng thái (xanh dương còn món mới, cam đang làm).
  - Dải lọc Tất cả / Mới / Đang làm và viên danh mục kèm số; cách xem Theo món giữ nguyên.
  - Nút ⚙ cài đặt lưu trên từng máy (`rms-kds-settings`): nền sáng (mặc định) / tối, số cột, cỡ chữ, tối đa 4 mốc màu cảnh báo (mặc định 10/20/30 phút), danh mục màn này phụ trách (trạm). Trang Kiểm tra nguyên liệu, Công thức dùng cùng bộ màu (`kds-theme.css`).
  - Nhãn ĐÃ ĐỔI (khách / thu ngân hủy trong 10 phút, âm báo riêng + thông báo) và GỌI LẠI (bếp trả lại món đã xong) — migration **V14** thêm `order_items.recalled_at`.
  - Nút "Đã xong (n)" thay dải "Vừa hoàn thành": trả lại từng món / cả đợt. "TB hôm nay" = thời gian ra món trung bình.
  - Phím tắt: số chọn thẻ, ← →, Space = bắt đầu, Enter = xong, Esc.
  - API `/api/bep/queue` thêm `changed`, `avgMinutesToday`, `categories`; món thêm `recalledAt`, `cancelSource`, `cancelledAt`. Đặc tả UC-BEP-01, 03 cập nhật. Đã chạy thử 24/24.
- **Trang đặt món QR: hiệu ứng động + biểu tượng mới** (16/11/2026, người dùng chốt: sống động vừa phải; đủ 4 nhóm hiệu ứng; emoji 3D + icon mềm; danh mục cong luôn dính đầu trang, có "Tất cả"; bỏ nút ♡; tranh động Lottie):
  - Thư viện mới: `motion` (chuyển động), `lottie-web` (tranh động, tải khi cần), `@phosphor-icons/react` (icon bo tròn ở nút thao tác). Trang QR tải riêng (lazy) — thư viện không vào gói của trang quản lý (tách nhãn yêu cầu sang `requestLabels.ts`).
  - Emoji 3D Fluent (MIT) ở `frontend/public/qr/emoji/*.webp`, tranh động LottieFiles ở `frontend/public/qr/lottie/*.json`; nguồn ghi ở `frontend/public/qr/NGUON_TAI_NGUYEN.md`. Danh mục / món chưa có ảnh chọn emoji theo tên (`categoryEmoji`, `dishEmoji` trong `qrMotion.tsx`).
  - Dải danh mục cong như bánh xe (`CategoryArc`), món bay vào giỏ (`FlyProvider`), nút + biến thành bộ tăng giảm, số lăn / chạy số, ảnh bìa parallax, món hiện dần, khung chờ lấp lánh, màn hình trượt lên + kéo xuống để đóng, chuông rung.
  - Chi tiết món làm lại: ảnh tràn phóng to từ thẻ (thu về khi đóng), bảng bo tròn, thành phần dạng viên, dị ứng chỉ khi có, ghi chú viên + "Ghi chú khác", thanh dưới một hàng, xem ảnh toàn màn hình. Bỏ thông báo "Đã thêm …" (thay bằng hiệu ứng bay vào giỏ) và "Đã gửi …" (thay bằng màn chúc mừng).
  - Theo dõi đơn: tranh động theo giai đoạn + thanh 5 bước; giỏ trống / chưa gọi món có tranh động; màn cảm ơn có tranh động.
  - Sửa lỗi cũ: tiêu đề h1/h2 ở nền tối bị tô màu chữ của trang quản lý.
  - Đặc tả UC-KH-02, 03, 04 cập nhật. Đã chạy thử: kịch bản mới 15/15, hồi quy QR 15/15, nhảy danh mục 6/6.
- **Thông báo trạng thái trên trang khách thành viên nhỏ trên ảnh bìa** (16/11/2026, người dùng thấy khung vàng nằm sát dải danh mục trông xấu): "🌙 Ngoài giờ phục vụ · mở lại 10:00 sáng mai", "🧾 Hóa đơn … — chờ thanh toán" (bấm mở hóa đơn), "⏳ Bàn đang chờ thanh toán". API thông tin bàn thêm `reopenAt` (lần mở cửa kế tiếp theo bảng giờ mở cửa, `OrderCore.nextOpenAt`), không đổi CSDL. Đặc tả UC-KH-01 cập nhật.
- **Bỏ icon đứng cạnh chữ trên trang khách** (16/11/2026, người dùng: chữ đã mô tả thì không cần icon, trông không thuận mắt): bỏ emoji ở "Chào mừng đến với", viên trạng thái trên ảnh bìa, tiêu đề "Bán chạy" và tiêu đề từng danh mục, nhãn #1 / Bán chạy / Bán chạy #n, nhãn cay (giữ chữ màu cam) / chay (chữ xanh), bảng lọc, "Gợi ý món bán chạy", "Xóa hết giỏ món", "Đã gửi yêu cầu thanh toán", nút "Xem thực đơn". Giữ: nút chỉ có icon, vòng tròn danh mục, emoji thay ảnh món, khung cảnh báo dị ứng, túi giỏ, tranh động, và các icon người dùng chọn giữ (Món của tôi, ô tìm kiếm, mũi tên →, Gọi nhân viên / Thanh toán, chuông chờ nhân viên, ✓ viên ghi chú, + Ghi chú khác, ✓ Đã thêm, icon hình thức thanh toán, tranh chuông khi chờ). Xóa các file emoji không còn dùng. Đặc tả UC-KH-01, 02 cập nhật.
- **Thu ngân: sơ đồ bàn kiểu POS** (17/11/2026, theo ảnh mẫu người dùng gửi + tham khảo Odoo POS nhà hàng; người dùng chốt: tách khu POS / Văn phòng, lưới ô hiện có, nền sáng, bấm bàn mở bảng bên phải, "Quá giờ" = món chờ quá 25′, đặt bàn hiện trước 2 giờ, thêm 3 chức năng: đặt bàn trên sơ đồ, số khách / số ghế, in tạm tính):
  - Khung POS toàn màn hình (`CashierShell`): tab Sơ đồ bàn · Đơn hàng · Yêu cầu · Hóa đơn (kèm số), nút Văn phòng; Chấm công / Bảng lương / Thông báo giữ khung quản lý, menu trái có "Về quầy thu ngân".
  - Sơ đồ (`FloorPage`): bàn đúng hình + ghế quanh bàn, 8 màu trạng thái, đồng hồ, số khách, tạm tính / tên đặt dưới bàn, phóng to, dải chú thích có số lượng + tổng khách + đã thu. Bảng bên phải: chờ mang ra / đặt bàn hôm nay; bàn có khách: số khách, món, yêu cầu, In tạm tính, Chuyển bàn, Lập hóa đơn / Thu tiền.
  - Migration **V15** thêm `orders.guests`; API `POST /api/thu-ngan/orders/{id}/guests`; sơ đồ trả thêm số khách, số món quá giờ, danh sách đặt bàn hôm nay (gần nửa đêm vẫn lấy tới 2 giờ tới).
  - `tokens.css`: thêm `[data-theme='light']` để khu POS luôn sáng. Đặc tả UC-TN-01 viết lại. Đã chạy thử 21/21.
- **Sửa lỗi dải danh mục cong bị giật khi bấm mục xa** (17/11/2026, người dùng thấy trên điện thoại): bấm mục 4 thì dải khoanh 4 rồi giật về 1, 2, 3 mới tới 4 — do lúc trang tự cuộn mượt, phần "cuộn tới đâu sáng mục đó" chọn lần lượt các mục đi ngang. Nay tạm tắt phần đó trong lúc trang tự cuộn (mở lại khi trang dừng cuộn). Đã kiểm tra với cuộn mượt giả lập: trước sửa nhảy qua 4–6 mục, sau sửa đi thẳng tới mục.
- **Dữ liệu mẫu đổi sang nhà hàng Royal Beef** (17/11/2026, người dùng duyệt thực đơn trước khi làm): bò Úc hiện đại kèm món Việt, **38 món / 8 danh mục** (bỏ món không dùng bò và cà phê theo yêu cầu).
  - Viết lại dữ liệu mẫu `db/dev` V1_1, V3_1, V3_3, V10_1, V11_1 và 3 bộ sinh kho (`gen-v7_1/8_1/9_1.mjs` → V7_1/V8_1/V9_1): 29 nguyên liệu bò / rau / đồ uống, 6 nhà cung cấp, 27 công thức định lượng, ~690 đơn lịch sử (món bán chạy hợp lý, món giá cao 1 phần / dòng), combo, bài viết, đơn đang mở ở bếp / thu ngân, T-bone hết hàng + tạm hết.
  - Migration **V16** (mọi môi trường): tên nhà hàng, lời chào chatbot (Roy), gợi ý nhanh "Bít tết Úc" — chỉ đổi khi còn mặc định "Green Lotus".
  - Ảnh mẫu: `backend/database/seed-images/mon/` theo `danh-sach.csv` + `anh-bia.jpg`; `SeedImageLoader` (chỉ dev) tự gắn khi khởi động, không gắn đè ảnh Quản lý đã đổi / xóa. Người dùng tự tìm ảnh.
  - Trang khách: bỏ lọc "Món chay"; emoji danh mục theo tên mới (Món nước 🍜, Bít tết 🥩, Lẩu 🍲, danh mục "chay" 🥗), thêm emoji burger / khoai tây chiên / vang / trà.
  - **Mỗi người phải xóa `rms_db` rồi chạy backend** (sửa file dữ liệu mẫu đã chạy → sai checksum). Đã nạp thử trên CSDL sạch: 27 migration chạy hết, kịch bản QR 15/15, nhảy danh mục 6/6 + 9/9.
- **Trang QR: ảnh danh mục, chi tiết món mới, sửa giật khi thêm vào giỏ** (17/11/2026, người dùng chọn hướng trước khi làm):
  - Dải danh mục cong: bỏ emoji 3D, dùng **ảnh danh mục** (món tách nền trong vòng tròn trắng, kiểu app giao đồ ăn); "Tất cả" ghép 4 ảnh danh mục đầu; chưa có ảnh hiện chữ cái đầu.
  - Migration **V17** `dish_categories.image_url`; Quản lý tải ảnh ở Món ăn → **Danh mục món** (bật / tắt không mất ảnh). API `/api/dish-categories` và menu QR trả `image`. Ảnh mẫu: `seed-images/danh-muc/` theo `danh-sach.csv` (SeedImageLoader gắn như ảnh món). Prompt AI cho ảnh danh mục trong `PROMPT_ANH_AI.md`.
  - Chi tiết món làm lại: màn trượt lên, nền ảnh món làm mờ + ảnh món bo tròn nổi, các khối hiện lần lượt; **Độ chín** (5 mức, dải màu thịt) + **Sốt kèm** cho bít tết; **ghi chú nhanh theo loại món** (`features/ordering/dishOptions.ts` — lẩu không còn "Không đá"…), lựa chọn ghép vào ghi chú dòng món.
  - Thêm vào giỏ: trước đây ảnh bay và màn đóng chạy chồng nhau → giật ~1 giây. Nay màn đóng trước (0,26 giây), xong mới bay từ thẻ món vào giỏ; tách context "giỏ nảy" để các thẻ món không vẽ lại mỗi lần thêm.
  - Kiểm thử Playwright (iPhone 13, CSDL tạm): 13/13 — ảnh danh mục, độ chín mặc định, ghi chú ghép "Medium, Sốt nấm, Cắt sẵn", lẩu / đồ uống đúng ghi chú, màn đóng < 1,2 giây rồi mới bay, không lỗi trang. Đặc tả UC-KH-02 cập nhật, dựng lại file Word.
- **Trang QR: tông ấm khớp ảnh món** (17/11/2026, người dùng chọn mức "nhẹ" — vẫn theo Figma của nhóm): `qr-theme.css` đổi đỏ tươi → đỏ rượu vang `#8e1b22`, nền trắng → kem `#faf6f1`, viền / chữ phụ ngả nâu, bản tối đen → nâu than `#17110e`; ảnh bìa mặc định đỏ rượu chuyển nâu gỗ; bóng đổ ấm (biến `--qr-primary-glow`).
  - Tiêu đề (tên nhà hàng, Bán chạy, Tất cả món, tên danh mục, tên món ở chi tiết, đầu các màn) dùng chữ có chân **Playfair Display** (gói `@fontsource-variable/playfair-display`, giấy phép OFL, có tiếng Việt; chỉ nạp ở trang QR). Cả nhóm cần `npm install`.
  - Thẻ Bán chạy: ảnh tràn phần trên thẻ, phủ tối nhẹ ở đáy; dòng món ảnh 104px bo góc có bóng.
  - Đã chạy với 39 ảnh món thật (tạo bằng AI) trên CSDL tạm: kịch bản QR 12/13 (bước còn lại cần ảnh danh mục — chưa có), chụp sáng / tối.
- **Kịch bản test cập nhật + chạy test trên CSDL riêng** (17/11/2026): `KICH_BAN_TEST.md` sửa theo hệ thống hiện tại (bếp KDS, sơ đồ bàn POS 8 màu, trang QR tông ấm / ảnh danh mục / chi tiết món mới, T-bone tạm hết), thêm B17–B19 (độ chín, ghi chú theo loại món, ảnh danh mục) và E8b; đặt bàn ở website khách để sau. Chế độ test: backend chạy với `DB_NAME=rms_test` + `RMS_UPLOAD_DIR=uploads-test` (không đụng `rms_db` / `uploads`); máy cá nhân có `dev-test.bat` / `dev-test-reset.bat` (`dev.ps1 -Test / -ResetTest`, chỉ xóa `rms_test`); `.gitignore` thêm `uploads-test/`.
- **Sửa theo kết quả test lần 1 của người dùng** (17/11/2026, người dùng chốt hướng trước khi làm):
  - **Bếp bấm "Đã lấy"** thay cho thu ngân đánh dấu đã mang ra (thu ngân không thấy lúc món rời bếp, nhân viên phục vụ không có tài khoản): nút đầu trang bếp đổi "Chờ lấy (n)" (món đã xong của đơn đang mở, không giới hạn 30 phút; Trả lại vẫn trong 30 phút), API `POST /api/bep/items/serve`; bỏ API / nút "Đã mang ra" của thu ngân, sơ đồ bàn chỉ hiển thị "Chờ mang ra".
  - **"Đã báo nhân viên"** thay cho chuyển yêu cầu theo tên nhân viên (nhóm dùng bộ đàm): bỏ `GET /api/thu-ngan/staff`, `forward` không cần staffId; khách thấy "Nhân viên đang đến bàn bạn"; xử lý yêu cầu ngay trên bảng bàn của sơ đồ (Đã báo nhân viên / Hoàn thành; yêu cầu thanh toán: Lập hóa đơn / Thu tiền).
  - Thông báo yêu cầu mở `/thu-ngan/yeu-cau?id=…`, dòng yêu cầu / hóa đơn mở từ thông báo **sáng nhấp nháy** (`.rms-flash`).
  - Trang khách: gợi ý gọi nhân viên theo loại; màn "Đã gửi tới bếp" có danh sách món; thanh toán khi giỏ còn món chưa gửi thì hỏi (Gửi bếp / Bỏ / Quay lại); cảm ơn → "Xem thực đơn" về thẳng thực đơn; **độ chín dạng thanh kéo** màu thịt (input range, kéo hoặc bấm tên mức).
  - Prompt AI cho tranh trạng thái (thay Lottie) và clip đầu bếp lật bò cạnh tên quán (nền đen, trộn màu vào ảnh bìa) — chờ người dùng tạo.
  - Kiểm thử Playwright 20/20 (bếp Đã lấy → khách Đã mang ra, thu ngân không còn nút, Đã báo nhân viên trên bảng bàn → khách thấy, sáng dòng từ thông báo, gợi ý theo loại, giỏ chưa gửi, thanh kéo độ chín) + QR 13/13. Kịch bản test và đặc tả (UC-BEP-03, UC-TN-03/06, UC-KH-03/05/06) cập nhật, dựng lại Word.
- **Tranh trạng thái mô hình 3D + clip chảo hất bò** (17/11/2026, người dùng chọn phong cách mô hình 3D tí hon, không có người): bỏ tranh động Lottie (xóa `public/qr/lottie`, gỡ gói `lottie-web` — cả nhóm `npm install`); `features/ordering/qrScene.tsx` — `Scene` (ảnh 4:3 trong `public/qr/tranh`, hiệu ứng: lơ lửng + phóng chậm, hơi bốc, ánh đèn / nến lập lòe, kim tuyến; video lặp cho Đã gửi / Đang nấu) dùng ở màn Đã gửi, theo dõi đơn, giỏ trống, cảm ơn, hộp chờ nhân viên, trang mã QR lỗi / bàn tạm ngừng; `PanClip` cạnh tên quán (`public/qr/clip/chao-bo.mp4`, ~12 giây phát một lần, trộn screen + tăng tương phản + mờ mép). Giảm chuyển động / tiết kiệm dữ liệu: ảnh tĩnh, không clip. Ảnh nén còn 14–34 KB. Kiểm thử 7/7 (404 của mã QR sai là đúng). Đặc tả UC-KH-02/03/04 cập nhật, dựng lại Word; nguồn ghi ở `NGUON_TAI_NGUYEN.md`.
- **Chỉnh tranh trạng thái theo góp ý** (17/11/2026): giỏ trống / bàn chưa gọi món dùng lại tranh động xe hàng (Lottie `empty-cart`, cài lại `lottie-web`); màn Đã gửi + Cảm ơn: tranh gọn trong khung bo góc (~300px), không phủ nửa màn hình; **bỏ bước "Sắp xong"** (theo dõi đơn còn 4 bước: Đã gửi → Đang nấu → Sẵn sàng → Đã mang ra); clip chảo rõ hơn (to hơn, sáng hơn, mép mờ ít hơn); video không phóng / lơ lửng thêm và hiện đủ khung (object-contain). Dựng trang xem thử mẫu Lottie (chạy trực tiếp, tự tô lại màu Royal Beef) để người dùng chọn thay video.
- **Tranh trạng thái đổi sang Lottie tô màu Royal Beef** (17/11/2026, người dùng chọn mẫu): gỡ hết ảnh / video mô hình 3D và clip chảo hất bò (xóa `public/qr/tranh`, `public/qr/clip`, bỏ PanClip); 4 Lottie từ LottieFiles — Đã gửi `paper-plane-1`, Đang nấu `bbq-6`, Sẵn sàng `bell-0`, Đã mang ra / cảm ơn / trang lỗi `restaurant-2` — tô lại màu (đỏ rượu / vàng đồng / kem / nâu, bỏ lớp nền) lưu thành `public/qr/lottie/sent|cooking|ready|served.json`; `qrScene.tsx` → `StageLottie`: đĩa kem viền vàng đồng lơ lửng + hiệu ứng nền (quầng sáng, quầng lửa + tàn lửa, vòng sóng chuông, lấp lánh). Kiểm thử 7/7 đủ 4 giai đoạn + nền tối + trang lỗi.
- **Trang QR: đèn kéo dây, băng chuyền Bán chạy, nồi nấu, sửa lọt cuộn** (17/11/2026, người dùng chọn hướng): nút sáng / tối → `LampSwitch` (đèn thả chụp vàng đồng treo mép trên ảnh bìa, dây kéo bằng cử chỉ pan, thả thì dây nảy + đèn đung đưa; đổi màu lan theo vòng tròn từ núm đèn bằng View Transitions, trình duyệt không hỗ trợ thì đổi ngay); `BestCarousel` (khối nền nâu than luôn tối, thẻ to 212px, nhãn vàng "Bán chạy #n", đèn chiếu, tự trượt ~28px/s, dừng khi chạm / vuốt / rê chuột 4 giây, tới cuối quay về đầu, giảm chuyển động thì không tự trượt); Đang nấu dùng lại Lottie nồi nấu cũ tô màu Royal Beef; `scrollLock.ts` cố định body khi mở màn phủ / tấm trượt (sửa lỗi kéo lọt xuống thực đơn trên iPhone) + overscroll-contain cho các danh sách. Kiểm thử 9/9.
  - Băng chuyền Bán chạy đổi sang **chạy qua lại** (người dùng chọn): tới mép chậm dần, dừng 1,5 giây rồi đổi chiều, thay cho kéo nhanh về đầu.
  - Tranh nồi nấu tô riêng: bỏ nền tròn trong tranh (thìa / rau củ bị lẫn vào nền vàng), thìa gỗ nâu đậm, nồi đỏ rượu nắp vàng đồng, rau củ giữ màu tự nhiên.
- **Kiểm thử tự động đợt chức năng** (17/11/2026, CSDL tạm sạch): API bếp / thu ngân 25/25, yêu cầu – hóa đơn – thanh toán – chuyển bàn 70/70, chấm công – lương – công thức – kiểm tra nguyên liệu 55/55, **kho mới viết `api-kho.mjs` 46/46** (F1–F12, E3, E11, E12), đăng nhập 17/17. Các kịch bản cũ (tài khoản, món ăn, bài viết, ca làm, chatbot, giao diện kho) lỗi do còn dữ liệu Green Lotus, không phải lỗi hệ thống — chưa viết lại. Không phát hiện lỗi chức năng mới.

## Làm mới thực đơn: nhóm món + set menu (19/11/2026)

### Database
- Migration `V19__nhom_mon_va_set.sql`: bảng `dish_groups`; `dishes.group_id`, `variant_label`; `combos` thêm mô tả, giá, ảnh, `on_menu`, giờ bán `sell_from/sell_to`, thứ tự; `combo_items.allow_variant`, `sort_order`; bảng `order_sets` (chụp tên + giá set lúc gọi); `order_items.order_set_id`.
- Dữ liệu mẫu: `V3_1` thực đơn 55 món đang bán (thêm danh mục **Gọi thêm**, nước suối, vang chai, 6 nước ngọt; sửa mô tả / dị ứng); `V19_1` 3 nhóm món + 4 set (Steak 2 người 1.390k, Tomahawk 2.390k, Lẩu 4 người 1.090k, Trưa văn phòng 199k 10:30–14:00); `V7_1` sinh lại: 106 nguyên liệu, công thức đủ 56 món, giá vốn trung bình ~40%.
- Ảnh mẫu: `seed-images/mon` (56), `nhom/`, `set/`, `danh-muc/goi-them.png`, `anh-bia.jpg`; `SeedImageLoader` gắn thêm ảnh nhóm / set.
- **Cả nhóm phải xóa `rms_db`** rồi chạy lại (Flyway báo sai checksum vì dữ liệu mẫu V3_1 / V7_1 đổi).

### Backend
- `QrOrderingService`: thực đơn trả thêm `groups`, `sets`; gửi giỏ có dòng set → tạo `order_sets`, chia giá set cho từng món con theo tỉ lệ giá lẻ (phần lẻ làm tròn dồn vào 1 dòng, tổng luôn đúng giá set); khách hủy món con khi cả set còn chờ → hủy cả set. Set ẩn khi tắt / không bán trên thực đơn / ngoài giờ / món con tạm hết (món cho đổi loại thì lấy loại khác còn bán). Bán chạy chỉ tính món ăn (bỏ đồ uống, Gọi thêm, set), gộp theo nhóm.
- `DishService` / `DishController`: trường nhóm + tên loại; CRUD `/api/dish-groups` (xóa nhóm → món đứng riêng).
- `ChatbotMenuService`: combo → set (giá, ảnh, giờ bán, cho đổi loại, thông báo lỗi chữ "Set…").
- `OrderCore` / `InvoiceService` / `KitchenService`: món mang tên set; hóa đơn 1 dòng set kèm chi tiết món.

### Frontend
- Trang QR: thẻ nhóm + bảng chọn loại (`GroupPickSheet`), khu **Set menu** dưới Bán chạy (thẻ giấy thực đơn), màn chi tiết set (độ chín / sốt từng phần, chia loại nước ngọt), hàng "Gọi thêm cho món này" ở chi tiết món, ghi chú mặc định "Medium rare, Sốt tiêu đen" khi bấm + món steak, giỏ / Món của tôi hiện dòng set + "Hủy cả set"; có ảnh bìa thì bỏ dòng chào.
- Quản lý: nút **Nhóm món** (`GroupModal`), trang **Set menu** (`/quan-ly/mon-an/set-menu`), ô "Nhóm hiển thị" / "Tên loại trong nhóm" ở biểu mẫu món; tab Chatbot chỉ còn tóm tắt set + liên kết.
- Bếp: nhãn "SET · …"; Thu ngân: "Thuộc [set] · giá đã chia từ giá set", hóa đơn / in có chi tiết set.

### Đã chạy thử
- API: thêm bộ `tests/api/12-nhom-mon-set.mjs` (42 bước); sửa 03, 04, 08 theo dữ liệu mới — **12 bộ, 479/479 đạt**.
- Chụp màn hình trang QR (sáng / tối), màn set, bảng chọn loại, trang Set menu quản lý, bếp, thu ngân.
- Tài liệu: đặc tả `DacTa_UC_DatMon_Bep_ThuNgan.docx` (KH-02/03/04, BEP-01, TN-04/07) và `CodeUC_QLNH.docx` (UC-MON-01 thêm 3d / 3e / 5c / 5d + quy tắc, UC Chatbot đổi Combo → Set menu); `DU_LIEU_GIA`, `KICH_BAN_TEST` (B26–B37, C0, E8c, E8d), `CONG_THUC_DINH_LUONG`, `PROMPT_ANH_AI`.

### Chỉnh sau khi chạy thử (19/11/2026)
- **Khung Set menu**: thay danh sách thẻ xếp dọc bằng một khung giấy kem viền đôi, mỗi lần một set; vuốt ngang (hít đúng trang), tự sang set kế sau ~9 giây (chuyển nhanh, tới cuối chạy ngược lại; dừng khi mở màn khác / khung khuất / giảm chuyển động), hàng chấm chỉ báo vị trí ở đáy khung; **ruy-băng chéo góc "-x%"** (làm tròn xuống, dưới 5% không hiện) + dòng "Tiết kiệm [số tiền]".
- **Bảng chọn nhóm món** làm lại: nút + của thẻ nhóm không còn hiệu ứng bay vào giỏ (trước đây gây nhầm là đã thêm); mỗi loại một dòng − / +, bảng không tự đóng, mở ra thấy sẵn số trong giỏ; nút dính đáy "Thêm vào giỏ · n món · tổng" / "Cập nhật giỏ" / "Bỏ khỏi giỏ" — chỉ khi bấm mới đổi giỏ và ảnh mới bay vào giỏ; chạm ảnh / tên loại → chi tiết món; kết quả tìm kiếm ghi tên nhóm dưới tên món.
- **Ảnh bìa mới**: biển hiệu treo cao trên cửa kính (thanh tìm kiếm không che chữ), prompt cập nhật trong `PROMPT_ANH_AI.md`.
- Chỉ sửa frontend (`QrMenuExtras.tsx`, `QrParts.tsx`, `QrOrderPage.tsx`) + ảnh bìa; không đổi CSDL. Chụp màn hình sáng / tối: tự chuyển, vuốt, bảng chọn (nháp → thêm → cập nhật), chi tiết Sprite, tìm kiếm — không lỗi trang. Đặc tả KH-02 (thẻ Set menu, thẻ nhóm, luồng 4d) và kịch bản B26–B26c, B29–B29b, B37 cập nhật.

## Sửa giao diện theo quy tắc – nhóm 1: nền chung (26/11/2026)

Theo `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md` (đợt A + "Thiết kế theo từng trang"). Chỉ sửa frontend, không đổi nghiệp vụ / dữ liệu.
- **Màu:** trang nhân viên giữ xanh dịu mát; nền ánh xanh nhạt hơn, viền dịu, thẻ (`Card`) có bóng nhẹ `--shadow-card`; thêm `--brand` (đỏ rượu) chỉ cho logo "RB" (khung Quản lý / Kho, trang đăng nhập); vàng cảnh báo đậm hơn.
- **Menu trái kiểu Linear** (`AppShell`): ghim (mặc định) hoặc thu gọn = ẩn hẳn; rê chuột vào nút mở menu / mép trái → menu trượt ra nổi, rời chuột tự ẩn, bấm để ghim; máy tính bảng chạm để mở; phím `[`; nhớ trạng thái (`localStorage rms-sidebar-collapsed`); chấm đỏ số thông báo trên nút mở menu (sửa góp ý 3.1). Bỏ kiểu cột biểu tượng cũ.
- **Bảng lệnh Ctrl+K** (`CommandPalette`, thay `SearchBox`): nhóm Gần đây / Đi tới · Tạo mới (theo khu Quản lý / Kho) · Hệ thống (sáng / tối, thu gọn menu, đổi mật khẩu, đăng xuất); phím tắt bên phải; ↑ ↓ Enter Esc (góp ý 3.2).
- **Thông báo nổi kiểu Atlassian Flag** (trang nhân viên): thẻ nền trang, biểu tượng màu theo loại, tiêu đề + mô tả, nút hành động (Hoàn tác) chữ màu chính; màu theo sáng / tối của hệ thống.
- **Màn hình chờ** chỉ hiện khi tải quá 0,6 giây (trước 0,3 giây) → hết chớp khi tải lại (lỗi L7, dòng 1.3).
- **Đăng nhập:** gửi lại không xóa thông báo lỗi cũ, không ẩn hộp "phiên hết hạn" lúc đang gửi → khung không nhảy (dòng 2.3).
- **Nút:** thêm viền tập trung khi dùng bàn phím, ghi chú cấp nút.
- **Thành phần làm sẵn, chưa gắn trang:** `Banner` (dải cảnh báo), `FilterChips` (chip lọc + menu tìm loại lọc), `FilteredEmpty` (trang trống "n mục đang bị ẩn bởi bộ lọc · Xóa lọc"), `StickySaveBar` (thanh lưu dính đáy). Gắn dần khi sửa từng trang.
- Đăng xuất bấm Back ra website (2.10): giữ nguyên — đăng xuất đã thay trang hiện tại bằng trang đăng nhập; Back về trang trước khi vào hệ thống, không lộ dữ liệu.
- Kiểm tra: chụp sáng / tối, máy tính + máy tính bảng (Quản lý, Kho), Ctrl+K, phím `[`, thông báo, hộp xác nhận, đăng nhập sai — không lỗi trang. Typecheck sạch.
- **Chữ dễ hiểu (không dùng từ kỹ thuật):** hộp xóa món — món đã có trong hóa đơn cũ thì tiêu đề "Không xóa được …", giải thích hậu quả và nút **Ngừng bán** ngay trong hộp (món đã ngừng bán thì chỉ có Đóng); món chưa có trong hóa đơn nào: "Xóa rồi sẽ mất hẳn, không lấy lại được". Trang Chatbot: "Đồng bộ" → "Cập nhật", thẻ Gemini bỏ chữ "biến môi trường / backend".
- **Dòng phiếu test cần test lại:** 1.1–1.3, 2.3, 3.1, 3.2, 3.5, 3.6, 4.1, 9.3 (thông báo), 15.5 (đăng xuất ở cửa sổ khác vẫn đúng), 9.3 hộp xóa món (cả món đã bán và món chưa bán), 16.2.

## Sửa giao diện theo quy tắc – nhóm 2: Dashboard Quản lý (26/11/2026)

Theo mục B5 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md`. Đọc từ trên xuống: hôm nay thế nào → vì sao → làm gì tiếp.
- **Backend:** thêm `GET /api/dashboard/overview?period=` (`SalesDashboardService.overview`) trả mọi số liệu trong một lần gọi: 4 chỉ số kèm kỳ trước và % (doanh thu, số đơn, trung bình mỗi đơn, **số khách** = tổng `orders.guests` của đơn đã thanh toán), biểu đồ doanh thu, cơ cấu doanh thu theo danh mục (tiền món quy về đúng tổng hóa đơn) và theo cách trả tiền (`payments.method`), giờ đông khách (theo giờ tạo đơn), số phần / doanh thu từng món kỳ này + kỳ trước, loại món (món ăn / đồ uống / gọi thêm — cùng cách nhận biết với băng chuyền bán chạy ở trang QR). Giữ nguyên `/revenue`, `/top-dishes` (kiểm thử còn dùng).
- **Frontend:** dựng lại `DashboardPage` + `features/dashboard/OverviewBlocks.tsx`:
  - **Một bộ chọn thời gian chung cho cả trang** ở góc trên phải (trước đây mỗi khối chọn riêng) + nút So sánh kỳ trước (thêm đường nét đứt trên biểu đồ).
  - Hàng 1: 4 thẻ số có nhãn % xanh / đỏ "so với hôm qua / 7 ngày trước đó…"; điện thoại xếp 2 × 2.
  - Hàng 2: Doanh thu theo thời gian (biểu đồ cũ) + **Cơ cấu doanh thu** (vành khuyên, tối đa 5 phần + "Khác", tổng ở giữa; đổi Theo danh mục / Theo cách trả tiền).
  - Hàng 3: **Giờ đông khách** (cột theo giờ, giờ đông nhất tô đậm, đổi Số đơn / Số khách) + **Món bán chạy / bán chậm** dạng danh sách gọn có ảnh nhỏ, lọc Món ăn (mặc định) / Đồ uống / Tất cả.
  - Hàng 4: **Món đang lên / đang xuống** (3 + 3 món, chỉ xét món có từ 3 phần ở một trong hai kỳ) + **Kho cần chú ý** gọn.
  - Đổi kỳ: giữ số cũ mờ nhẹ, số chạy sang số mới, biểu đồ trượt (tắt khi máy bật giảm chuyển động). Thành phần mới `CountUp`; màu biểu đồ vành khuyên `--chart-1…5`.
  - Bỏ `RevenueCard`, `TopDishesCard`, `InventoryCard` cũ. Ảnh món lỗi thì `DishThumb` hiện biểu tượng đĩa.
- **Kiểm thử API:** bộ 03 thêm 11 bước cho `/overview` (khớp số với `/revenue`, `/top-dishes`; cơ cấu cộng lại = doanh thu; giờ đông khách đủ số đơn; thu ngân bị chặn 403). Chạy cả bộ trên CSDL tạm: 03 đạt 82/82; các bộ khác không đổi.
- **Lưu ý dữ liệu mẫu:** đơn cũ trong dữ liệu mẫu phần lớn chưa ghi số khách nên thẻ Số khách nhỏ, có dòng "Chỉ đếm bàn có ghi số khách lúc mở bàn".
- **Dòng phiếu test cần test lại:** cả trang 5 (5.1–5.11, đã viết lại trong `KICH_BAN_TEST.md` và `phieu-test.html`).
- **Kết quả test trang 5 (26/11/2026):** 11/11 đạt — ghi vào `docs/kiem-thu/ket-qua/ket-qua-test-rms-20261126-trang5.json` (gộp kết quả đợt 1, thay phần trang 5).
- **Chỉnh sau test:** biểu đồ Doanh thu và Giờ đông khách giãn vừa chiều cao khung bên cạnh (hết khoảng trắng, cả khi menu ghim / thu gọn); danh sách Đang lên / đang xuống giãn đều theo khung Kho; ghi chú "Chỉ đếm bàn có ghi số khách" chuyển thành biểu tượng ⓘ để 4 thẻ số cao bằng nhau; ô chọn thời gian tự đóng sau khi chọn. Thêm vào quy tắc 2 của `QUY_TAC_GIAO_DIEN.md`.
- **Chưa xong:** dữ liệu mẫu (cả `rms_db`: 694 đơn) chưa đơn nào ghi số khách → thẻ Số khách và chế độ "Số khách" ở Giờ đông khách gần như toàn 0. **Đã chốt 26/11/2026:** tạm để nguyên, ghi số khách khi làm bộ dữ liệu bán hàng mới. **Đã xong 11/12/2026:** bộ dữ liệu mẫu 2 tháng ghi số khách cho mọi đơn (xem Phiên 23 ở cuối file).

## Sửa giao diện theo quy tắc – nhóm 3: Thực đơn (26/11/2026)

Theo mục B8 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md`. Người dùng chốt: **không** làm Nhân bản món; form set **chuyển thành trang con**; menu trái **gộp một mục "Thực đơn"**. Chỉ sửa frontend + đặc tả, không đổi máy chủ / dữ liệu.
- **Trang "Thực đơn" 4 tab** (`features/dishes/MenuLayout.tsx`): Món ăn `/quan-ly/mon-an` · Set menu `/set-menu` · Danh mục `/danh-muc` (mới) · Nhóm món `/nhom-mon` (mới). Mọi tab cùng bố cục, nút chính "Thêm …" luôn ở góc phải. Bỏ hàng 4 nút cũ (2 nút mở hộp, 2 nút nhảy trang).
- **Menu trái:** "Quản lý món ăn" (2 mục con) → một mục **Thực đơn**. Ctrl+K: thêm Set menu / Danh mục món / Nhóm món; "Thêm set menu" mở thẳng trang thêm set.
- **Đường dẫn trên cùng** bấm được và có nhiều cấp: Trang chủ › Thực đơn › Món ăn › Sửa (`Breadcrumb` thêm `parentTo`, `trail`).
- **Tab Món ăn:** lọc bằng chip (`FilterChips`: Danh mục, Trạng thái) + trang trống khi lọc (`FilteredEmpty`); mỗi dòng **Sửa** + **⋯** (Xem chi tiết · Ngừng bán / Mở bán lại · Xóa món) — thành phần mới `RowActions` dùng lại cho các trang sau; bấm tên / ảnh món mở chi tiết.
- **Tab Danh mục / Nhóm món:** danh sách nằm ngay trên trang (trước là hộp chứa cả danh sách); thêm / sửa mở hộp nhỏ, câu hướng dẫn ảnh thành chữ nhỏ dưới ô ảnh. Bỏ `CategoryModal`, `GroupModal`.
- **Tab Set menu:** lưới thẻ to → danh sách như tab Món ăn: ảnh nhỏ · tên · "n món" (bấm mở xem món, món ngừng bán tô đỏ) · giá set / giá gốc / -x% · giờ bán · trạng thái · Sửa / ⋯ (Tắt set / Bật lại set · Xóa set).
- **Thêm / sửa món và set dùng chung một kiểu trang** (`MenuFormHeader`): tiêu đề, **Quay lại** + **Lưu** ở góc phải; thanh lưu dính đáy (`StickySaveBar`) khi có thay đổi — Hủy thay đổi / Lưu / "Còn n chỗ chưa đúng"; Quay lại khi chưa lưu thì hỏi "Bỏ các thay đổi chưa lưu?". Trang set mới `SetFormPage` (`/set-menu/them`, `/set-menu/:id/sua`): thanh dưới đáy luôn ghi số món, giá gốc, khách tiết kiệm; món đang có trong set nằm đầu danh sách chọn.
- Chữ: "Chatbot AI" → "trợ lý AI" ở các hộp xác nhận; trang Chatbot ghi "Thực đơn → Set menu".
- **Đặc tả** `CodeUC_QLNH.docx` (UC Quản lý món ăn + UC Chatbot): menu "Thực đơn" 4 tab, lọc chip, menu "⋯", tab Danh mục, form set ở trang riêng.
- Kiểm tra: typecheck sạch; tự chạy thử 4 tab, menu ⋯, lọc chip, hộp danh mục, sửa món có thay đổi → hỏi khi Quay lại → Lưu ở thanh dưới đáy, tắt / bật set — không lỗi trang.
- **Chỉnh sau test (26/11/2026):** (1) bỏ nút Lưu trên đầu trang thêm / sửa món và set — **chỉ còn một nút Lưu ở thanh dính đáy**, thanh **luôn hiện** ở cả hai trang ("Chưa có thay đổi", nút mờ tới khi sửa; trang set kèm số món / giá gốc / tiết kiệm), nền đặc; nút **Quay lại** có viền cho dễ thấy. (2) **Rời trang khi chưa lưu bằng bất kỳ cách nào** (menu trái, Ctrl+K, đường dẫn, Back, Quay lại) đều hỏi; tải lại / đóng tab trình duyệt tự hỏi — hook mới `useUnsavedGuard`; để làm được, `App.tsx` đổi `BrowserRouter` → `createBrowserRouter` + `RouterProvider` (danh sách trang trong `routes.tsx` giữ nguyên). Đã chạy thử: đăng nhập, chuyển hướng khi chưa đăng nhập, các khu khác mở bình thường.
- **Dòng phiếu test cần test lại:** trang 9 (9.1–9.7), 10 (10.1–10.9), 11 (11.1–11.8) — đã viết lại trong `KICH_BAN_TEST.md` và `phieu-test.html`; thêm 16.x (nút "Quản lý set" ở trang Chatbot vẫn mở tab Set menu).

## Sửa giao diện theo quy tắc – nhóm 4: Lịch phân công ca (26/11/2026)

Theo mục B9 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md`. Người dùng chốt: **"thiếu người" = bộ phận chính (Phục vụ, Bếp, Thu ngân) không có ai** trong ca — chưa thêm "số người cần" cho ca. Chỉ sửa frontend (`ShiftsPage.tsx`) + đặc tả.
- **Theo ca:** đường kẻ dọc giữa các ngày; cột hôm nay ghi "Hôm nay", tô nền nhạt; dòng ngày và cột tên ca **dính khi cuộn** (khung cuộn có chiều cao vừa màn hình). Đầu mỗi ô có **chip tóm tắt** "PV 3 · Bếp 2 · TN 1" (+ Kho / QL nếu có), bộ phận chính 0 người thì **đỏ** (chỉ hôm nay / sau này). Người chia theo bộ phận trong **khung nhỏ có vạch màu**. Ô hơn 4 người: hiện 3 + "+n người", bấm mở bảng đủ (đổi khu / hủy phân công được).
- **Theo nhân viên:** chú thích ca chuyển lên thanh công cụ dạng chip màu (tên + giờ); trong ô ghi tên ca + giờ ngắn ("Ca sáng 6–14"); dòng ngày / cột tên dính khi cuộn; kẻ dọc, tô cột hôm nay.
- **Đặc tả** `CodeUC_QLNH.docx` bước 5.2 (phân công ca): xem theo ca / theo nhân viên, chip số người, tô đỏ bộ phận chính chưa có người.
- Kiểm tra: typecheck sạch; chạy thử sáng / tối, cuộn, "+n người" — không lỗi trang.
- **Dòng phiếu test cần test lại:** 12.3, 12.6–12.9.

## Sửa giao diện theo quy tắc – nhóm 5: Cấu hình hệ thống (26/11/2026)

Theo mục B10 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md` (kiểu trang cài đặt Linear). Chỉ sửa frontend + đặc tả, không đổi máy chủ.
- **Bố cục mới** (`SettingsPage.tsx`): cột trái "Cấu hình" chia nhóm có **ô tìm cài đặt** (tìm cả tên cài đặt bên trong) — Nhà hàng (Thông tin, Giờ hoạt động, Thanh toán) · Vận hành (Gọi món tại bàn, Chấm công) · Khách hàng (Website) · Hệ thống (Sao lưu & phục hồi, Nhật ký hoạt động ↗). Bỏ hàng tab cũ; Giờ hoạt động và Gọi món tại bàn tách khỏi tab Thông tin thành mục riêng. Đường dẫn `?tab=` cũ vẫn mở được.
- **Mỗi cài đặt một dòng** (thành phần mới `SettingsSection`, `SettingRow`, `UnitInput`): tên + một dòng mô tả bên trái, ô nhập / công tắc bên phải; ô số có đơn vị ("phút", "ngày"). Chữ mô tả viết lại cho dễ hiểu ("Mạng của quán", "Độ chặt khi so khuôn mặt"…).
- **Một thanh lưu dưới đáy cho mỗi mục** (`SettingsSaveBar`), luôn hiện như trang Thêm / sửa món; đổi mục ở cột trái / rời trang khi chưa lưu thì hỏi (`useUnsavedGuard` thêm tùy chọn theo dõi `?tab=`). Hook mới `useDraft` giữ bản gốc / bản nháp để biết có thay đổi và Hủy thay đổi.
- **Thanh toán:** khung "Đang dùng trên hóa đơn" thay khung Xem trước; "Bỏ tài khoản" có hộp hỏi lại.
- **Sao lưu:** lịch tự động thành các dòng (tắt thì mờ); danh sách bản sao lưu: thời điểm in đậm, tên file nhỏ, nút **Tải xuống** + ⋯ (Phục hồi từ bản này · Xóa bản sao lưu).
- **Website:** chưa đổi bố cục (vẫn kiểu thẻ, nhiều ô dài + album); chỉ sửa chữ trỏ sang mục mới. Đổi sang kiểu dòng khi làm nhóm E (website).
- **Đặc tả** `CodeUC_QLNH.docx` UC Cấu hình hệ thống: bước 2 (các nhóm, mỗi cài đặt một dòng), bước 5 (thanh lưu dưới đáy, hỏi khi rời mục).
- Kiểm tra: typecheck sạch; chạy thử mọi mục, tìm "wifi", sửa → hỏi khi đổi mục → Lưu → giá trị đã lưu — không lỗi trang.
- **Chỉnh sau góp ý (26/11/2026):** menu thu gọn thì trang dồn sang trái, bên phải trống → cả cụm (cột trái + nội dung) **căn giữa**, bề ngang tối đa 1064px (mục Website 1320px).
- **Dòng phiếu test cần test lại:** cả trang 18 (18.1–18.11, viết lại; phiếu HTML trang 18 trước bị lệch cột, đã sửa); 18.1 thử cả menu ghim và thu gọn.

## Sửa giao diện theo quy tắc – nhóm 6: Kho (26/11/2026)

Theo mục C của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md`: đồng bộ 14 trang Kho với các mẫu đã làm bên Quản lý. Chỉ sửa frontend + đặc tả, không đổi máy chủ. Nhóm chốt 4 điểm: gộp menu, thanh đáy phiếu mua có Lưu nháp + Đặt hàng, Dashboard tick chọn + một nút Tạo phiếu mua, nút Nhập kho về góc phải.
- **Menu trái Kho gọn:** Nguyên liệu · Nhà cung cấp · Phiếu mua (bỏ menu con Danh sách / Thêm; nút Thêm nằm trên trang danh sách, vẫn có trong Ctrl+K). Đường dẫn trên cùng: Trang chủ › Nguyên liệu › Thêm nguyên liệu (bấm được).
- **Danh sách** (Nguyên liệu, Nhà cung cấp, Phiếu mua, Nhập kho, Xuất kho, Kiểm kê, Công nợ): ô chọn lọc / nút gạt → **chip lọc** (+ Lọc); lọc không ra → "Không có … phù hợp · Xóa lọc"; hàng biểu tượng mỗi dòng → **nút chữ + menu ⋯** (việc nguy hiểm chữ đỏ, nằm cuối). Phiếu mua: nút chính đổi theo trạng thái (Sửa / Nhận hàng / Xem); cột Phiếu mua gộp mã + tên để bảng vừa màn 1440 khi ghim menu.
- **Form** (Nguyên liệu, Nhà cung cấp, Phiếu mua, Nhập không phiếu, Nhận hàng theo phiếu mua, Xuất kho): đầu trang nút **Quay lại** có viền; **một thanh dính đáy luôn hiện** (Chưa nhập gì / Có thay đổi chưa lưu / Còn n chỗ chưa đúng + tổng tiền, Hủy thay đổi, nút chính). Phiếu mua: **Lưu nháp** (nút phụ) + **Đặt hàng**; Xóa phiếu nháp lên đầu trang. Rời form khi chưa lưu bằng bất cứ cách nào (menu trái, Ctrl+K, Back) đều hỏi — thay `useLeaveGuard` cũ của Kho (chỉ hỏi khi bấm nút "Về…") bằng `useUnsavedGuard` chung.
- **Chi tiết** (Nguyên liệu, Nhà cung cấp, Phiếu mua, Phiếu nhập, Phiếu xuất, Kiểm kê, Công nợ): thành phần mới `SubPageHeader` — nhãn trạng thái cạnh tiêu đề, bên phải Quay lại · nút việc chính · ⋯ (`RowActions` thêm kiểu `inHeader`); bỏ ô "Trạng thái" trùng. Phiếu kiểm kê: nút Gửi duyệt / Duyệt / Từ chối / Hủy phiếu xuống **thanh dính đáy** (`StickyActionBar`, kèm "Đã đếm x/y"). Chi tiết phiếu mua: hai bảng lịch sử xếp dọc (cạnh nhau bị cắt cột).
- **Dashboard kho:** bảng Nguyên liệu cần nhập có **ô tick** + một nút **Tạo phiếu mua (n)**; form phiếu mua nhận `?nl=1,2,3`, gợi ý NCC bán được nhiều nguyên liệu nhất ("bán x/y nguyên liệu đã chọn"), tự chọn khi chỉ có một, thêm sẵn các dòng; nguyên liệu NCC không bán ghi dưới ô NCC. Bên phải Phiếu mua chờ nhận + Phiếu kiểm kê xếp chồng, cao bằng cột trái; Hao hụt nhiều nhất cả hàng.
- **Sửa chung (ảnh hưởng mọi trang):** nhãn trạng thái không xuống dòng; đầu trang không đẩy nút xuống dưới khi mô tả dài; bảng có chữ ẩn ở cột cuối không còn làm cả trang tràn ngang (khung bảng thêm `relative`); `StickySaveBar` thêm `canSave`, `saveIcon`, `extraActions`.
- **Đặc tả** `DacTa_UC_QuanLyKho.docx`: bảng menu, các bước "chọn menu …", quy ước "Rời form thêm / sửa" (thay "Hủy form"), UC-KHO-01 (tick chọn), UC-KHO-13 1a (nhiều nguyên liệu), menu ⋯.
- Kiểm tra: typecheck sạch; chụp 14 trang + 7 trang chi tiết ở 1440 menu ghim / thu gọn; đo mọi bảng không tràn (trừ bảng đếm của phiếu kiểm kê đang sửa — nhiều ô nhập, cuộn ngang như cũ); tick 3 nguyên liệu → form có NCC gợi ý; rời form → hỏi; không lỗi trang.
- **Dòng phiếu test cần test lại:** cả trang 20–27 (viết lại, 38 dòng). Trang 19 (Quản lý duyệt kiểm kê) chỉ đổi đầu trang chi tiết.

## Sửa giao diện theo quy tắc – nhóm 11: D16 Thu ngân POS + B6 đặt bàn ở thu ngân (26/11/2026)

Theo mục D16, B6 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md` + nhóm chốt: gỡ **chấm công cá nhân** (khóa "chưa vào ca", nút Chấm công, trang Tôi); **giữ** Chấm công văn phòng (Excel / thêm tay) + Bảng lương trong ☰; trang phụ mở riêng có nút "Về quầy"; màn POS dùng được trên máy tính; sơ đồ **to rõ, vẽ như trang Sơ đồ bàn của Quản lý, hiện được cả 2 tầng**.
- **Máy chủ:** bỏ hẳn `OnDutyInterceptor` (không vai trò nào còn bị khóa vì chưa chấm công). **Đặt bàn cho thu ngân:** `GET /api/thu-ngan/reservations?date=` (lịch trong ngày kèm khu, mã bàn), `POST` (thêm lịch, `source` phone / walk_in, xác nhận luôn, ghi người tạo), `PUT /{id}` (sửa), `PATCH /{id}/status` (confirmed / cancelled / no_show; "Đã đến" chỉ qua Mở bàn). `ReservationService.create`, `day`, `nextCode` (mã DB-… dùng chung với website). Lịch khách đặt qua website **báo cả thu ngân**.
- **Khung** (`CashierShell`): thanh trên ☰ (số đỏ = yêu cầu thanh toán + hóa đơn chưa thu) · THU NGÂN + thứ / ngày · kết nối · giờ lớn · chuông; bỏ dải tab, nút Chấm công / Văn phòng, dải "chưa vào ca", menu tài khoản. **Menu ☰:** Quầy thu ngân · Yêu cầu thanh toán · Hóa đơn · Đơn hàng · *Văn phòng*: Chấm công · Bảng lương · Thông báo · Đổi mật khẩu · Đăng xuất (hỏi lại). Trang phụ (Đơn hàng, Hóa đơn, Yêu cầu, Chi tiết đơn, **Chấm công, Bảng lương** — trước dùng khung quản lý) dùng chung khung này với nút lớn **Về quầy thu ngân**.
- **Màn POS** (`pages/thu-ngan/FloorPage.tsx`): trái 3 mục gập mở được (nhớ trạng thái) — **Yêu cầu thanh toán**, **Đặt bàn hôm nay** (nút Thêm; ≤ 2 giờ tô tím, quá giờ "Trễ x giờ y phút", lịch đã xử lý gập riêng), **Bàn đang có khách** (đã ngồi bao lâu, tạm tính); giữa: **sơ đồ cả tầng** (tường, vùng khu, bàn có ghế), tab **Tất cả tầng · Tầng 1 · Tầng 2** kèm "n/m có khách" + số chờ thanh toán / khách gọi; **Vừa khung** tự co (− / + chỉnh tay); **Tự chọn**: màn đủ rộng (bàn ≥ 50%) hiện mọi tầng, màn 1440 hiện một tầng có việc cần xử lý; bàn trên POS vẽ to hơn 10%, chữ có cỡ tối thiểu; phải: khung chi tiết chỉ hiện khi chạm bàn (giữ nguyên các việc: số khách, món, In tạm tính, Chuyển bàn, Lập hóa đơn, Thu tiền…). Bỏ khung "Chờ mang ra" (bếp bấm Đã mang đi).
- **Hộp đặt bàn** (`CashierReservationDialog`): thêm (Khách gọi điện / Khách đến quầy) / sửa — tên, SĐT, ngày, giờ, số khách, khu, bàn (không bắt buộc, ghi "ít ghế"), ghi chú; lỗi tại ô theo quy tắc chung; Xác nhận lịch · **Khách đã đến – Mở bàn** · Khách không đến · Hủy lịch (hỏi lại).
- Gỡ `/thu-ngan/toi`; xóa `SelfPages.tsx`, `SelfShell.tsx`, `DutyBanner.tsx` (giữ `MyInfo` để dựng Cổng nhân viên).
- **Kiểm thử:** bộ mới **`tests/api/17-dat-ban-thu-ngan.mjs`** (18 bước); bộ 13: "thu ngân chưa vào ca mở bàn được". Chạy 17 bộ trên CSDL mới: **734 / 735** (bước không đạt: bộ 05 cần lịch đặt trong 2 giờ tới — dữ liệu mẫu chỉ tới 20:00, chạy lúc 23h). Giao diện: **17 / 17** bước ở 1440 và 1920 (☰, cột trái, một tầng / cả 2 tầng, khung chi tiết, thêm lịch có lỗi tại ô, trang Chấm công có Về quầy, đăng xuất hỏi lại), không lỗi trang.
- **Đặc tả** `DacTa_UC_DatMon_Bep_ThuNgan.docx`: mô tả tác nhân Thu ngân, **Nhân viên phục vụ** (nay có tài khoản, khu theo lịch ca); UC-TN-01 (bố cục POS, tab tầng / Tự chọn, cột trái, khung chi tiết, ☰, 4d–4e nhận / sửa đặt bàn, không cần vào ca, lịch website báo thu ngân). **Chưa làm:** dòng "ca hiện tại" trên thanh trên (cần nguồn ca của quầy — chờ Cổng nhân viên); trang Đặt bàn của Quản lý chưa có nút Thêm (thu ngân nhận đặt bàn).
- **Dòng phiếu test cần test lại:** trang 36 (36.1–36.15, viết lại), 41, 42 (mở qua ☰, có Về quầy), 43 (tạm gỡ); mục "Không cần cho nhân viên vào ca" ở đầu phiếu.

## Sửa giao diện theo quy tắc – nhóm 10: D15 Phục vụ trên điện thoại (26/11/2026)

Theo mục D15 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md` + nhóm chốt: **gỡ chấm công** khỏi khu phục vụ; **chia khu theo lịch ca** (không theo chấm công); tab Mang món → **Món xong chỉ xem**; bỏ tab **Tôi** — phần cá nhân (chấm công, lịch sử, phiếu lương, hồ sơ, ca của tôi) sau gom về **Cổng nhân viên `/nhan-vien`** cho mọi vai trò (làm cuối cùng, nhóm tìm hiểu rồi thống nhất; nhân viên được xem ca của chính mình).
- **Máy chủ:** `DutyService.waitersOnDuty` = phục vụ có ca theo **lịch phân công** đang diễn ra (không còn dựa vào chấm công); `waitersFor` giờ không ai có ca → **mọi phục vụ** nhận thông báo (thêm `allWaiters`); nhắc đơn quá giờ cũng vậy. Bỏ `WaiterGuard` (khóa "chưa vào ca") và API `POST /api/phuc-vu/serve` (bếp bấm Đã mang đi). Sơ đồ phục vụ trả `onShift` + `nextLabel` (ca kế tiếp) thay `clockedIn` / `scheduledLabel`. Thông báo khuôn mặt cho nhân viên không còn trỏ về `/…/toi`.
- **Khung** (`WaiterShell`): 4 tab Sơ đồ · Yêu cầu · **Món xong** (số đỏ = món xong của khu mình) · Thực đơn; dòng ca "Ca … · khu" hoặc "Ngoài ca · ca tới …"; âm báo + rung cả khi bếp vừa xong món của khu mình; bỏ dải "chưa vào ca".
- **Sơ đồ:** nút gạt khu bo tròn (chấm đỏ khu cần xử lý), thẻ bàn bo tròn; bảng dưới: Mở bàn / Gọi món cho khách (nút lớn) / Chuyển / Ghép; món xong chỉ ghi "Xong – lấy ở bếp", bỏ nút Mang ra / Đã mang hết; bỏ khóa thao tác.
- **Gọi món** (`WaiterMenuPage`): lưới món ảnh tròn + nút **+** (đã chọn thì bộ đếm − n + xuống dòng dưới giá), chip danh mục + tìm; **Set menu mở màn chi tiết của trang QR** (`SetDetailScreen`: độ chín / sốt, chia loại nước — gửi kèm món con); thanh lớn **Xem giỏ · n món · tổng**; giỏ: ảnh tròn, giá, ô Thêm ghi chú, − / +, nút lớn **Gửi bếp · tổng tiền**. Thực đơn tra cứu cùng lưới, bấm món mở bảng thông tin.
- **Món xong** (`/phuc-vu/mon-xong`, đường cũ `/phuc-vu/mang-mon` chuyển về): chỉ xem theo bàn, bàn chờ lâu nhất trên, phút chờ đỏ khi ≥ 5, nút gạt Khu của tôi / Tất cả khu.
- **Yêu cầu:** bỏ khóa; nút xác nhận đơn lớn bo tròn. Gỡ `/phuc-vu/toi`, `/phuc-vu/ca-lam`.
- **Kiểm thử:** bộ 13 viết lại phần đầu — ngoài ca không bị khóa, không ai có ca → báo mọi phục vụ, API bưng món đã bỏ, xếp ca (chưa chấm công) → khu của ca; bưng món → bếp bấm Đã mang đi, món rời "Món xong". Chạy 16 bộ trên CSDL mới: **716 / 717** (bước không đạt: bộ 05 cần lịch đặt trong 2 giờ tới — dữ liệu mẫu chỉ tới 20:00, chạy lúc 22h). Giao diện điện thoại (iPhone 13): **16 / 16** bước, không lỗi trang (sửa: giá bị bẻ dòng khi có bộ đếm).
- **Đặc tả Word:** `DacTa_UC_DatMon_Bep_ThuNgan.docx` chưa có phần Nhân viên phục vụ (vẫn ghi "phục vụ không có tài khoản, thu ngân báo bộ đàm") — cần viết bổ sung (đã báo nhóm).
- **Dòng phiếu test cần test lại:** trang 31 (31.1–31.12), 32 (32.1–32.6), 33 (33.1–33.7), 34 Món xong (34.1–34.4), 43.1; mục "Cho nhân viên vào ca" ở đầu phiếu.

## Sửa giao diện theo quy tắc – nhóm 9: D14 Công thức + trang phụ của bếp (26/11/2026)

Theo mục D14 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md`; làm luôn cho xong khu bếp trước khi nhóm test một lượt.
- **Khung trang phụ** (`KitchenShell`): ☰ (menu dùng chung với màn chính: Màn hình bếp · Kiểm tra nguyên liệu · Công thức · Đăng xuất có hỏi lại; màn chính thêm Món tạm hết, Cài đặt màn hình) · BẾP · **tiêu đề trang** · nút việc của trang · **Về màn bếp**. Bỏ dải tab cũ. Menu ☰ và hộp hỏi đăng xuất chuyển vào `KitchenShell` (`KitchenMenu`, `KitchenLogoutDialog`) để hai nơi dùng chung.
- **Công thức** (`pages/bep/RecipesPage.tsx`): trái lọc **Tất cả / Chưa có / Đã có** kèm số, nhãn **% giá vốn / giá bán** tô màu (≤ 35% xanh, ≤ 45% vàng, cao hơn đỏ); phải bảng định lượng — **ô chọn nguyên liệu gõ tìm** theo tên / mã (hiện tồn, ↑ ↓ Enter, nguyên liệu đã có ở dòng khác bị mờ, thiếu chỗ thì mở lên trên), **đơn vị nằm trong ô định lượng**; **thanh dính đáy** giá vốn / phần · % giá bán · Chưa có thay đổi / Có thay đổi chưa lưu / Còn n chỗ chưa đúng · Hủy thay đổi · Lưu công thức; Lưu có lỗi thì **tô đỏ dòng, cuộn tới dòng lỗi đầu và đặt con trỏ vào ô**; rời trang / đổi món / Back khi chưa lưu thì hỏi (đóng tab trình duyệt tự hỏi).
- **Kiểm tra nguyên liệu**: tiêu đề lên thanh trên; lọc tình trạng bằng **chip có số** (Tất cả · Hết hàng · Sắp hết · Đủ hàng).
- Sửa: tiêu đề trang phụ bị mất ở nền tối (thẻ h1 ăn màu chung) → dùng màu chữ của bộ màu bếp.
- **Kiểm thử:** không đổi máy chủ. Giao diện 15 / 15 bước (trang phụ + ☰, chip lọc, lọc Chưa có / Đã có, nhãn %, thanh dính đáy, đơn vị cạnh ô, ô chọn có tìm, lỗi cuộn tới dòng + con trỏ, hỏi khi đổi món / Về màn bếp, Hủy thay đổi, lưu, nền tối); chạy lại màn bếp D13 15 / 15; bộ API 02 đạt.
- **Đặc tả** `DacTa_UC_DatMon_Bep_ThuNgan.docx`: đường vào UC-BEP-05/06/07 qua ☰; UC-BEP-06 chip lọc; UC-BEP-07 danh sách (nhãn %, lọc Chưa có / Đã có), ô chọn có tìm, thanh dính đáy, hỏi khi rời, cuộn tới dòng lỗi.
- **Dòng phiếu test cần test lại:** trang 29 (29.1–29.4) và 30 (30.1–30.9), viết lại.

## Sửa giao diện theo quy tắc – nhóm 8: D13 Màn bếp (26/11/2026)

Theo mục D13 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md` + nhóm chốt thêm: bếp là người bấm **Đã mang đi** (không còn chờ phục vụ); **Chờ lấy đưa ra ngoài** thành cột cố định bên phải; **gỡ chấm công khỏi bếp** (chấm công sẽ là trang riêng quét QR — nhóm mô tả sau; thu ngân / phục vụ gỡ khi tới lượt).
- **Thanh trên cùng:** ☰ · BẾP · giữa là ô đếm **Tất cả · Mới · Đang làm · Chờ lấy** (bấm để lọc) · phải: kết nối (biểu tượng), TB hôm nay, đồng hồ lớn. Dải thứ hai: trạm, viên danh mục, Theo bàn / Theo món, **Tổng hợp món**.
- **Menu ☰** (trái): Kiểm tra nguyên liệu, Công thức, Món tạm hết (số đỏ), Cài đặt màn hình; cuối menu người đăng nhập + **Đăng xuất có hỏi lại**. Không còn nút phụ / đăng xuất nằm ngoài.
- **Cột Chờ lấy** (cố định bên phải, từ 1024 px): mỗi bàn một khối (gộp đợt, bàn chờ lâu nhất trên, phút chờ đỏ khi ≥ 5), nút lớn **Đã mang đi (n)**, ✓ từng món, ↺ Trả lại (30 phút). Màn hẹp: bấm ô Chờ lấy mở khung. Lọc theo trạm như thẻ bàn.
- **Tổng hợp món:** bảng Món · Mới · Đang làm · Chờ lấy (cộng số phần) theo trạm / danh mục, thay chỗ cột Chờ lấy; Về Chờ lấy để trở lại.
- **Gỡ chấm công khỏi bếp:** bỏ tab Chấm công (trang phụ), dải "chưa vào ca", trang `/bep/toi` (gõ thẳng thì về `/bep`). Máy chủ `OnDutyInterceptor` **không còn chặn bếp** (thu ngân vẫn phải vào ca). Màn mở đầu đổi "Bắt đầu ca" → "Bắt đầu".
- Trang phụ của bếp (`KitchenShell`): Đăng xuất cũng hỏi lại.
- **Kiểm thử:** bộ 13 đổi bước "bếp chưa vào ca bị chặn" → "không bị chặn". Chạy 16 bộ trên CSDL mới: 609 / 610 khi chạy chung lúc 21h — bước không đạt là bộ 05 cần lịch đặt trong 2 giờ tới (dữ liệu mẫu chỉ có tới 20:00, không liên quan); bộ 13 bị dữ liệu bộ trước làm lệch khi chạy chung, chạy riêng **110 / 110**. Giao diện: 15 / 15 bước chụp màn (không dải vào ca, cột Chờ lấy, Đã mang đi, Tổng hợp món, menu ☰, đăng xuất hỏi lại, trang phụ không tab Chấm công, `/bep/toi` về `/bep`, màn hẹp) — không lỗi trang.
- **Đặc tả** `DacTa_UC_DatMon_Bep_ThuNgan.docx`: UC-BEP-01 (đầu trang, ô đếm, cột Chờ lấy, menu ☰, Tổng hợp món, không chấm công), UC-BEP-03 (Đã mang đi), các chỗ "bếp bấm Đã lấy" ở thu ngân.
- **Chưa làm (để tới lượt):** nút "Mang ra / Đã mang hết" và trang Mang món bên **phục vụ** (D15 — hỏi lại nhóm); chấm công thu ngân / phục vụ; trang chấm công QR riêng.
- **Dòng phiếu test cần test lại:** cả trang 28 (28.1–28.22, viết lại); 43.1.

## Sửa giao diện theo quy tắc – nhóm 7: B7 Sơ đồ bàn theo tầng (26/11/2026)

Theo mục B7 của `docs/thiet-ke/QUY_TAC_GIAO_DIEN.md` (bị sót khi làm nhóm B, làm bù sau nhóm C). Nhóm chốt: **thêm Tầng**; trình sửa **bàn + vùng khu + tường**; Quản lý xem **trạng thái trực tiếp như thu ngân**; khối "Không gian" của website để nhóm E (dữ liệu đã sẵn).
- **Máy chủ — migration `V28__so_do_tang.sql` (đặt V26 lúc làm, đổi V28 khi gộp vì trùng số với migration chatbot của nhóm):** bảng `floors` (tên, cols × rows ô) và `floor_walls` (tường thẳng: outer / inner / fence); `areas` thêm `floor_id` + vùng khu `zone_x/y/w/h`; `dining_tables.pos_x/pos_y` từ nay là tọa độ trên **tầng** (một ô một bàn theo tầng, kiểm ở TableService; bỏ ràng buộc cũ theo khu). Dữ liệu cũ: tạo "Tầng 1", xếp mỗi khu thành khối 8 × 5, cộng vị trí bàn, vẽ tường ngoài.
- **Dữ liệu mẫu `V28_1` (dev):** đổi tên khu "Tầng 1" → **Sảnh chính**, "Tầng 2" → **Khu gia đình**; 2 tầng gọn (12 × 7, 10 × 6) có vùng khu, tường, hàng rào sân vườn, vách phòng VIP. Đã ghi `DU_LIEU_GIA.md`.
- **API mới:** `GET/POST /api/floors`, `PUT/DELETE /api/floors/{id}`, `PUT /api/floors/{id}/layout` (lưu cả tường, vùng, vị trí + khu của bàn một lần; kiểm hết rồi mới ghi), `GET /api/floors/live` (sơ đồ trực tiếp cho Quản lý, cùng dữ liệu thu ngân). Khu vực có `floorId`, `zone`; thêm bàn vào ô trống trong vùng khu; đổi khu thì tìm ô trong vùng mới; khu còn bàn không chuyển tầng; thu nhỏ tầng không được cắt mất bàn / vùng / tường. Sơ đồ thu ngân / phục vụ trả `floors` + vùng khu thay `cols/rows`.
- **Trang Quản lý `Sơ đồ bàn`** (menu trái một mục): chọn tầng ở đầu trang (+ Thêm tầng, ⋯ Đổi tên / kích thước, Xóa tầng); 3 kiểu xem `?che-do=`:
  - **Xem trực tiếp** — vẽ cả tầng bằng đúng cách vẽ của thu ngân (tường, vùng khu tô gạch chéo có nhãn tên, bàn có ghế, màu trạng thái, đã ngồi bao lâu, giờ đặt), chú thích màu có số đếm, bấm bàn → khung chi tiết (Sửa thông tin, Mã QR), tự làm mới 20 giây.
  - **Sửa sơ đồ** (`features/floorplan/FloorEditor.tsx`) — khung trái Công cụ (Chọn & kéo · Vẽ tường: ngoài / trong / hàng rào · Vẽ vùng khu theo khu) · Bàn (Thêm bàn) · Đang chọn (sửa / Mã QR / xóa bàn; đổi loại / xóa tường; vẽ lại / xóa vùng); kéo bàn có ô đích xanh / đỏ, kéo vào vùng khu khác thì đổi khu; Hoàn tác / Làm lại (Ctrl+Z / Ctrl+Y), phím Delete; thanh dưới đáy Hủy thay đổi · Lưu; rời tầng / kiểu xem / trang khi chưa lưu thì hỏi.
  - **Danh sách bàn** — bảng khu vực của tầng (số bàn, vùng trên sơ đồ, Sửa · ⋯) và bảng bàn (Sửa · ⋯ Mã QR, Xóa).
- **Phần vẽ dùng chung** (`floorParts.tsx`): `PlanBackdrop` (lưới, vùng khu, tường), `FloorCanvas` nhận khung xem; `areaWindow` cắt khung quanh vùng khu. **Thu ngân, phục vụ** vẫn xem theo khu như cũ nhưng giờ thấy vùng khu + tường quanh khu.
- **Kiểm thử:** bộ mới `tests/api/16-so-do-tang.mjs` (27 bước); bộ 13 sửa theo tên khu mới và cách tìm ô trống theo tầng. Chạy đủ 16 bộ trên CSDL mới: **719 / 719 đạt**. Giao diện: chụp 3 kiểu xem, kéo bàn, kéo trùng ô, vẽ tường, hoàn tác, hỏi khi rời, lưu; thu ngân + phục vụ (điện thoại) vẽ đúng — không lỗi trang.
- **Đặc tả** `CodeUC_QLNH.docx` mục 6.4 (sơ đồ theo tầng). **Chưa làm:** sofa, trang trí, sàn (để sau như đã ghi ở B7); khối "Không gian" trên website (nhóm E).
- **Dòng phiếu test cần test lại:** cả trang 8 (8.1–8.12, viết lại); trang 31 và 36 xem lại phần sơ đồ (có vùng khu, tường).

## Kịch bản test bằng mắt (22/11/2026)
- Viết lại `docs/kiem-thu/KICH_BAN_TEST.md` cho toàn hệ thống sau đợt phục vụ / chấm công / trợ lý / website: chỉ kiểm giao diện, thao tác và nghiệp vụ giữa các vai trò (phần API đã có trong `tests/`). Sắp theo **từng trang** (52 trang, 10 phần: chung, Quản lý, Kho, Bếp, Phục vụ, Thu ngân, Thông tin của tôi, trang QR + trợ lý, website, kiểm tra xuyên suốt) để test xong một trang rồi mới sang trang khác; mỗi trang có dòng "Liên quan" chỉ các trang dùng chung dữ liệu. Thêm bước chuẩn bị "cho nhân viên vào ca" bằng chấm công tay. Cột "Kịch bản" trong `tests/README.md` đổi theo mã mới.

## Việc để sau / ghi chú quyết định (18/11/2026)

- **Phục vụ xác nhận món trước khi xuống bếp (X1):** tạm giữ như hiện tại — khách gửi là xuống bếp thẳng. Nhóm chạy thử và thống nhất ở buổi họp thứ 6 (21/11/2026); nếu cần sẽ làm chế độ phục vụ nhập mã PIN trên điện thoại khách để xác nhận, Quản lý bật / tắt trong Cấu hình.
- **Đề xuất nhập hàng – chỉnh theo sự kiện (B13):** chưa làm. Ý tưởng để sau: Kho nhập "tăng / giảm X%" cho kỳ có lễ / Tết / tiệc lớn, hoặc tự cộng theo số khách đặt bàn trước của kỳ tới.
- **Chatbot AI:** để sau (hướng dự kiến: mô hình ngôn ngữ qua API + công cụ chỉ đọc thực đơn, không cho AI đọc thẳng CSDL).
- **Mở bàn** (18/11/2026, người dùng chốt A1–A8): mã QR chỉ gửi được món khi thu ngân đã mở bàn. Mở bàn = tạo đơn rỗng (người mở, số khách, phiếu đặt) — `POST /api/thu-ngan/tables/{id}/open`; đóng bàn chưa gọi món `POST /api/thu-ngan/orders/{id}/close` (có món thì dùng Hủy đơn); tự đóng bàn mở quá N phút chưa gọi món (tác vụ mỗi phút; Cấu hình hệ thống → Gọi món tại bàn, `GET/PUT /api/settings/ordering`, mặc định 30, 0 = tắt; migration V18); bàn đặt trước có nút "Khách đã đến – Mở bàn" (phiếu đặt → seated). Trang khách: bàn chưa mở thì viên "Bàn chưa mở" trên ảnh bìa, giỏ báo và khóa nút Gửi, gợi ý gọi nhân viên "Mở bàn giúp tôi"; bàn đóng / lượt khách mới thì xóa giỏ chưa gửi. Kiểm thử API 19/19 (`api-open.mjs`) + giao diện 9/9; các bộ cũ cập nhật thêm bước mở bàn: 25/25, 70/70, 55/55, kho 46/46. Đặc tả thêm UC-TN-14, UC-KH-03 ngoại lệ 7e; kịch bản test thêm A2b, B22–B25.
- **Kiểm thử tự động mức API – đưa vào repo** (18/11/2026): 11 bộ trong `tests/api/`, chạy `node tests/run-all.mjs` (hướng dẫn: `tests/README.md`). Cấu hình chung `tests/lib/env.mjs` (mặc định backend 8080 + CSDL `rms_test`, từ chối `rms_db`), file mẫu chấm công ở `tests/fixtures/`. Đã viết lại các bộ còn dữ liệu Green Lotus (tài khoản, món ăn, chatbot) theo dữ liệu Royal Beef. Kết quả trên CSDL sạch: **437/437 bước đạt**.
- **Khi nào làm kiểm thử đơn vị JUnit (mức c):** chưa làm. Ưu tiên các phép tính khó thấy sai bằng mắt: tính tiền hóa đơn (giảm giá, VAT, làm tròn), giá vốn bình quân khi nhập kho, tính lương từ chấm công. Cũng viết JUnit **trước khi sửa lớn** (tách / gộp service) các phần trên để biết có làm hỏng không. Các phần còn lại (CRUD, phân quyền) đã có kiểm thử API phủ, không cần JUnit.


## Làm lại giao diện trang gọi món QR theo "Bếp than đêm" (02–03/12/2026)
- **Thiết kế và kế hoạch:**
  - `docs/ke-hoach/2026-12-02-trang-qr-bep-than-thiet-ke.md`;
  - `docs/ke-hoach/…-ke-hoach.md`;
  - trang tham khảo `docs/thiet-ke/tham-khao/goi-mon-QR-trang-ban-dau/qr-ref.html`;
  - quy tắc giao diện ở DESIGN.md, mục "Guest QR ordering page".
- **Không đổi API và phần xử lý:** giỏ, cập nhật trực tiếp, nút Back, giỏ lưu theo bàn giữ nguyên. Đổi toàn bộ phần hiển thị:
  - **Màu:** nền khói / than; cam chỉ cho hành động gọi món.
  - **Chữ:** chữ đứng Barlow cho tiêu đề và giá; bỏ đỏ rượu, vàng đồng, Playfair.
  - **Góc bo:** riêng của QR, mềm hơn website (nút 12px, thẻ 14–16px, set 20px, tấm trượt 22px).
- **Câu chữ nói đúng luồng:**
  - nhân viên xác nhận rồi mới xuống bếp;
  - "Xem giỏ · n món", "Gửi n món", "Lần gọi thứ n", "Yêu cầu thanh toán";
  - độ chín tiếng Việt (Tái / Tái vừa / Vừa / Chín vừa / Chín kỹ, mặc định Tái vừa; ghi chú gửi bếp cũng thành tiếng Việt).
- **Thành phần mới:**
  - băng chuyền "Bán chạy", có thanh bộ đếm trên đĩa;
  - ruy băng thẻ treo cho set;
  - khối lựa chọn ở chi tiết món; hàng 3 đặc điểm (khẩu phần, độ cay, dị ứng);
  - tấm chọn nhanh độ chín khi bấm "+" ở bít tết (`QuickPickSheet`);
  - "Ăn kèm" có bộ đếm (về 0 là bỏ khỏi giỏ);
  - bộ lọc dạng lưới, có số món sẽ thấy;
  - lỗi gửi món hiện ngay trong giỏ, kèm nút "Gửi lại";
  - thông báo theo màu QR (`qrToast`);
  - logo quán ở danh mục "Tất cả";
  - nút trợ lý tròn luôn bên trái (dùng chung `ChatBubbles` với website).
- **Logic dùng chung có test đơn vị:**
  - file: `lib/dishName.ts`, `features/ordering/qrStatus.ts`;
  - chạy test: `cd frontend && node --experimental-strip-types --test tests-unit/qr-logic.test.mjs`.
- **Hiệu ứng luôn bật,** kể cả khi máy bật giảm chuyển động (quy tắc K3). Trước đây cả trang QR tự tắt hiệu ứng theo máy.
- **Kiểm tra:**
  - critique 27 → 28 → (lần 3, xem `.impeccable/critique/`);
  - bộ dò lỗi Impeccable trên trang thật không còn lỗi tương phản / chữ nhỏ / bóng phát sáng;
  - tsc, lint, build đạt.
- **Để đợt sau:** bán món tự trừ kho và giới hạn số lượng theo kho (đã chốt hướng, làm trong đợt sửa quản lý / kho; xem `docs/ke-hoach/2026-12-02-qr-viec-mai.md` mục E).

## Đầu trang QR: băng chào đầu bếp + danh mục ảnh to (07–08/12/2026)
- **Hàng trên cùng:**
  - chữ lớn "ROYAL BEEF" (trước đây là số bàn), dòng dưới là "Bàn … · khu";
  - chuông và "Món của tôi" giữ nguyên;
  - bỏ khung ghi chú "Gửi món xong, nhân viên xác nhận…".
- **Băng chào** (`features/ordering/QrBanner.tsx`):
  - nền xanh mực có nét vẽ dao / nĩa / bít tết rải mờ, viền đứt;
  - mái hiên sọc kem – xanh trời mép vỏ sò, quầy kẻ ô cờ;
  - câu chữ: "Mỗi món ăn là một câu chuyện" / "Lật thực đơn, chọn chuyện bàn mình".
- **Đầu bếp len dạ, 2 tư thế** (`public/images/qr/dau-bep-bat-den.webp`, `dau-bep-tat-den.webp`, chủ dự án tạo):
  - đèn treo dưới mái hiên là công tắc sáng / tối của trang;
  - đèn bật: đầu bếp mở mắt cười;
  - đèn tắt: đầu bếp ngủ gật, nền băng tối lại, chữ vẫn sáng rõ.
- **Chùm sáng:** nằm trong phần lắc của đèn (`LampSwitch`, thuộc tính `beam`), nên đung đưa cùng đèn. Chỉ còn một chùm sáng.
- **Danh mục** (`CategoryArc` trong `QrParts.tsx`):
  - bỏ mục "Tất cả";
  - ảnh tròn 84px, tên bên dưới;
  - cuộn theo trang, không dính đầu trang nữa;
  - bấm một mục thì trang cuộn xuống mục đó.
- `public/images/brand/logo-rb.png` không còn dùng (trước đây là ảnh của mục "Tất cả").
- **Bản mẫu đã so:** `docs/ke-hoach/mau-noi-bo/qr-dau-trang/`.
- **Kiểm tra:** tsc đạt; chụp nền sáng / tối khung 390px; bấm đèn thì đổi chế độ và đổi ảnh đúng.

### Chỉnh băng chào: chữ nghệ thuật + chi tiết quanh đầu bếp (08/12/2026)
- **Chữ xếp tầng lệch** (bỏ kiểu căn trái như văn bản):
  - "Mỗi món ăn" / "là một" viết tay (font Dancing Script, gói `@fontsource/dancing-script`, nạp trong `qr-theme.css`);
  - "CÂU CHUYỆN" chữ in đậm to, nghiêng nhẹ, có nét gạch vẽ tay màu xanh trời;
  - câu phụ tách 2 dòng.
- **Quanh đầu bếp:**
  - đèn bật: 3 sợi hơi nóng bốc lên từ đĩa;
  - đèn tắt: chữ Zzz bay lên;
  - muôi, chảo nhỏ, dao chặt treo dưới mái hiên, lắc theo đèn mỗi lần bấm;
  - cối tiêu, thớt, chậu hương thảo trên quầy (nét vẽ cùng kiểu hoạ tiết nền).
- Người dùng bật "giảm chuyển động" thì hơi nóng / Zzz đứng yên, dụng cụ không lắc.
- **Bản mẫu:** `docs/ke-hoach/mau-noi-bo/qr-dau-trang/chu-nghe-thuat.html`.

## Khu nhân viên lần 1: giao diện Thu ngân + Cổng nhân viên (10/12/2026, nhánh `ui/quan-ly-mau-cham`, chưa commit)
- **Màu và kiểu chung:** Thu ngân và Cổng nhân viên dùng bộ màu chàm, bo góc nhỏ giống khu Quản lý / Kho.
- **Màn quầy Thu ngân** (hướng "Dải việc trên, sơ đồ rộng"):
  - Thanh trên có tab Sơ đồ bàn / Đơn hàng / Yêu cầu / Hóa đơn, ô tìm bàn, tiền đã thu hôm nay, giờ, chuông, nút tài khoản (Thông báo, Đổi mật khẩu, Đăng xuất).
  - Dải "Cần làm ngay": 2 việc gấp nhất (khách gọi tính tiền / chờ thu tiền, rồi bàn chờ món lâu), còn lại gom "Xem thêm".
  - Dải giờ lịch đặt hôm nay (6 tiếng quanh giờ hiện tại, vạch đỏ = bây giờ, luôn 2 hàng, hết chỗ gom "+N"). Bấm một lịch → thẻ nhỏ: khách đã đến (mở bàn), mở lịch, xem bàn. Có lịch trễ từ trước, lịch đã xử lý, nút Thêm lịch.
  - Sơ đồ rộng hết màn, bàn tô nhạt + viền + chữ trạng thái. Đổi chữ "Quá giờ" thành "Chờ món lâu" (món chờ bếp quá số phút cấu hình). Bỏ cột trái "Bàn đang có khách".
  - Đơn hàng, Hóa đơn: bấm cả dòng để mở chi tiết. "SL" → "Số lượng".
  - Sửa lỗi: nút "Xác nhận thanh toán" khóa khi tiền mặt khách đưa chưa đủ.
- **Cổng nhân viên:**
  - Điện thoại: đầu trang có dải tuần + dải giờ ca, thẻ vào / tan ca, nhắc đăng ký khuôn mặt, ô chức năng, thanh dưới Hôm nay / Ca làm / Phiếu lương / Hồ sơ.
  - Máy tính: hồ sơ, ca tiếp theo, lịch ca tháng (bấm ngày → bảng tuần), 4 thẻ số (ca tuần này, giờ công tháng, phiếu lương mới nhất, thông báo), chấm công gần đây. Trang Ca làm là bảng tuần ngày × ca, ghi đã chấm / chấm lệch ca / không chấm công.
  - **Nhân viên kho** được dùng Cổng nhân viên (tự chấm công khuôn mặt, xem ca, phiếu lương); lối vào trong menu tài khoản khu Kho. Quản lý vẫn không có.
- **Chủ dự án chốt (làm ở bước sau):**
  - "Gọi nhân viên" đổi thành **"Nhắn nhà hàng"** (khung tin nhắn bàn ↔ thu ngân, thu ngân điều phục vụ bằng bộ đàm, app Phục vụ không nhận yêu cầu nữa).
  - Lịch đặt website chưa xếp bàn tính vào sức chứa khu.
  - Bỏ các chức năng chỉ có trên nhánh develop (kết ca kiểm két, duyệt giảm giá > 10%, chia hóa đơn, hủy món đã làm, mã PIN).
- **Kiểm thử:** API trên rms_test sạch 960/961. Bước hỏng của bộ 05 cần lịch đặt trong 2 giờ tới, chạy sau 20:00 thì không còn; không do sửa đổi.

### Lần 1 — phần làm tiếp 11/12/2026 (Phiên 15–16)
- **Test chạy được cả khuya:** test tự mở giờ phục vụ cả ngày (trả lại khi xong), dùng ngày theo giờ máy, tự tạo / tự dọn lịch đặt và chấm công cần cho bước test. Bộ test dừng giữa chừng giờ tính là không đạt.
- **Cổng nhân viên:** khung riêng có đường dẫn "Tổng quan › …" và nút quay lại; Ca làm ghi Đã chấm / Đang trong ca / Chấm lệch ca / Thiếu giờ ra; thẻ Vào / tan ca ghi "Mở chấm công lúc …" khi chưa tới giờ; Hồ sơ có khối khuôn mặt + nút Đăng ký; máy tính có bảng Lịch sử chấm công (tổng giờ) và Phiếu lương; thẻ số "Trễ / về sớm tháng N" thay thẻ thông báo. Kho: bỏ "Thông báo" trùng ở menu trái; Quản lý: bỏ "Cài đặt" trùng ở menu tài khoản. Cột nhỏ ở tổng quan có ô số liệu khi rê / chạm / dùng phím mũi tên.
- **Thu ngân:** chú thích "Đang giữ bàn"; chân khung bàn báo "Còn N món bếp chưa làm xong"; tab "Tất cả tầng" chỉ hiện khi mọi tầng vừa khung; dải lịch báo lịch tiếp theo khi mấy giờ tới chưa có lịch; nút quay lại có viền.
- **"Nhắn nhà hàng" thay "Gọi nhân viên" (V37):** khung tin nhắn bàn (QR) ↔ thu ngân, tự trả lời, "Đã xem", 200 ký tự / tin, 30 tin / lượt, cách nhau 3 giây; bàn chưa mở chỉ có "Nhờ mở bàn"; thanh toán / hủy đơn / đóng bàn thì đóng khung, chuyển bàn thì đi theo. Thu ngân: bàn "Khách nhắn" trên sơ đồ, đầu "Cần làm ngay", phần tin nhắn trong khung bàn và tab Yêu cầu. Phục vụ không nhận yêu cầu của khách nữa (tab đổi thành "Xác nhận" — chỉ còn xác nhận đơn QR). Nút trên trang QR vẫn là biểu tượng chuông.
- **Lỗi #1:** lịch đặt chưa xếp bàn cùng khu, chồng giờ được tính giữ chỗ khi kiểm tra sức chứa khu.
- **Đặc tả Word:** `DacTa_UC_DatMon_Bep_ThuNgan.docx` (UC-KH-05 Nhắn nhà hàng, UC-TN-01 giao diện mới, UC-TN-06, mục 6.4, tác nhân, mục mới 14 Cổng nhân viên UC-NV-01…04); `CodeUC_QLNH.docx` (quy tắc sức chứa khu).
- **Kiểm thử:** `-ResetTest` rồi chạy toàn bộ: 979/979 (bộ mới `23-nhan-nha-hang`, thêm bước lỗi #1 ở bộ 17).
- **Để sau:** dọn phần sót của "Gọi nhân viên" ở đợt rà cắt gọn code; X6 phân trang Chấm công nhân viên; X12 Kho tràn ngang ở 390px; X13 cột nhỏ nhạt; sơ đồ một tầng cuộn dọc nhẹ ở 1366×650; tự đăng xuất máy dùng chung.


### Lần 2 — khu Bếp và trang đăng nhập 11/12/2026 (Phiên 18–19)
- **Trang đăng nhập / Đổi mật khẩu:** mảng phải nền sáng vệt màu chàm, danh sách 5 khu (việc chính + nơi vào); "Giữ đăng nhập trên máy này" + dòng nhắc "Không chọn nếu máy dùng chung."; câu "Quên mật khẩu?" mới; bỏ nút sáng / tối (trang luôn sáng); nút con mắt 44px.
- **Màn hình bếp chia 3 cột:** Mới gọi (nút lớn "Bắt đầu" cuối thẻ) · Đang làm (ô ✓ từng món, nút "Xong cả bàn") · Chờ mang ra ("Mang món này", "Mang đi cả bàn", "Trả lại"). Nút "…" trên thẻ mở bảng từng món ghi đợt / giờ, có Hủy món / Bắt đầu / Xong và xem chi tiết đơn. Một bàn gọi thêm khi đợt trước đang làm thì có ở cả hai cột, có nhãn "Gọi thêm" / "Có món đang làm".
- **Dải "Đang chờ làm"** luôn hiện dưới đáy (gộp số phần từng món), bấm để mở bảng Tổng hợp món. Cách xem Theo món cũng chia theo cột, gộp "T01 ×3". Màn hẹp dưới 1024px chọn cột bằng tab.
- **Màu:** khung chàm như khu nhân viên; giữ màu trạng thái quen thuộc (xanh dương Mới, cam Đang làm, xanh lá Xong); món trễ chỉ hiện ở ô phút + viền thẻ theo mốc trong Cài đặt; ghi chú khung viền có biểu tượng; nền tối trung tính. Bo góc 8px.
- **Đọc từ xa / bấm bằng tay:** tên món 20px, ghi chú 16px đậm, bỏ mã đơn trên thẻ, giờ chờ "65′" (dưới 100 phút); mọi nút ≥ 44px ở cả 3 trang. Số đếm trên nút, đầu cột và dải dưới đều tính theo phần.
- **Cài đặt màn hình:** bỏ mục "Số cột thẻ". Phím tắt giữ nguyên, đánh số nối cột Mới gọi rồi Đang làm, số chỉ hiện khi có bấm bàn phím; Enter làm nút lớn của thẻ. Món tạm hết: nút ghi việc ("Báo tạm hết" / "Bán lại").
- **Kiểm tra nguyên liệu:** sửa câu sai "Bán món không tự trừ kho" thành "Món xuống bếp đã tự trừ nguyên liệu trong kho, hủy món thì cộng lại…"; "Giới hạn bởi" → "Hết trước vì"; "Nhập công thức →".
- **Công thức món:** bếp không xem giá vốn / % giá bán nữa; cột "Lượng cho 1 phần"; một nút "Thêm nguyên liệu".
- **Kiểm tra:** Impeccable chấm khu Bếp 27/40 → 31/40, kỹ thuật 13/20 → 16/20, sau đó sửa tiếp toàn bộ lỗi còn lại; không tràn ngang 820–1440; tsc + eslint sạch. Không đổi backend.
- **Để sau:** nút Hoàn tác cho "Đã mang đi" (cần thêm API).

### Lần 3 — khu Phục vụ (điện thoại) 11/12/2026 (Phiên 20–21)
- **Màu và khung:** khu Phục vụ dùng bộ màu chàm, bo góc nhỏ như các khu nhân viên. Thanh trên ghi tên trang + dòng ca ("Đã vào ca · Ca … · khu"), nút quay lại khi gọi món; tên tab trình duyệt theo trang ("Việc · Phục vụ — Royal Beef").
- **Trang "Việc" (trang đầu, `/phuc-vu`):** gộp 3 loại việc — Cần xác nhận (đơn khách gửi qua QR), Mang món ra (món bếp nấu xong, theo bàn, ghi "chờ lâu n′" từ 5 phút), Khách đặt sắp đến ("Hẹn 13:30 — còn n phút"). Nút "Khu của tôi / Tất cả khu". Đơn quá giờ có dải đỏ "Khách chờ n phút" trên đầu thẻ. Số trên tab Việc = số trên nút "Khu của tôi" (chỉ việc phải làm ngay; khách đặt có số riêng). Thanh dưới còn 3 tab: Việc / Sơ đồ bàn / Thực đơn. Đường dẫn cũ `/phuc-vu/yeu-cau`, `/mon-xong` chuyển về trang Việc.
- **Sơ đồ bàn (`/phuc-vu/so-do`):** thẻ bàn tô nhạt + viền + chữ trạng thái giống Thu ngân, màu hồng riêng cho "Chờ xác nhận"; "Quá giờ" → "Bếp làm lâu"; thêm "n món xong"; bỏ trạng thái sót "Khách đang gọi". Bảng bàn là hộp thoại đúng chuẩn (Esc đóng, giữ con trỏ bàn phím, trả về thẻ bàn); từ 768px là khung bên phải, lưới còn 2 cột. Số khách gọn 1 dòng + nút "Đổi", đặt dưới danh sách món. Chú thích màu ở kiểu xem sơ đồ. Bấm việc ở trang Việc mở sẵn đúng bàn.
- **Gọi món hộ khách:** tiêu đề "Gọi món · Bàn X", ẩn thanh tab khi đang gọi, giỏ giữ theo từng bàn khi tải lại trang, rời trang thì hỏi lại; giỏ là hộp thoại chuẩn, ghi chú món dòng riêng; ô tìm món có nhãn, cao 48px.
- **"Của tôi" chuyển sang Cổng nhân viên:** phục vụ chấm công, xem ca, phiếu lương, hồ sơ ở `/nhan-vien` (có "Về khu Phục vụ"); dải "Chưa vào ca — chỉ xem" trong khu Phục vụ có nút Chấm công mở Cổng; không tự nhảy sang trang chấm công nữa. Thông báo phục vụ: đơn → `/phuc-vu?order=…`, chấm công → `/nhan-vien`.
- **Kiểm tra:** Impeccable chấm khu Phục vụ 25/40 → 28/40, kỹ thuật 12/20 → 15/20, rồi sửa tiếp các lỗi chủ dự án chọn (đơn quá giờ, số đếm, nhãn đọc màn hình, tên tab, ô tìm, màu viết cứng); không tràn ngang 390 / 768; tsc + eslint sạch. Test API `-ResetTest` rồi chạy toàn bộ: 979/979.
- **Để sau:** trang gọi món dạng danh sách gọn 1 dòng (tên · giá · nút cộng trừ, dấu dị ứng); xác nhận / bỏ món ngay trong bảng bàn thay vì chuyển sang trang Việc; bàn "Ngưng dùng" trên sơ đồ chữ hơi nhạt (4,49:1, bàn đã tắt nên không bắt buộc).

### Việc nhỏ còn sót — Thu ngân, Bếp (11/12/2026, Phiên 22, rms_test)
- **Chấm công nhân viên** (Cổng nhân viên): thêm ô "Tìm theo tên nhân viên" (gõ không dấu cũng được, lọc cả bảng lẫn khung Tổng giờ) và chia trang 20 lượt; đổi bộ lọc thì về trang 1.
- **Hóa đơn đã hủy:** bỏ nút In hóa đơn trong hộp xem hóa đơn (chỉ để xem lại, tránh đưa nhầm cho khách).
- **Tự đăng xuất máy dùng chung** (`components/auth/IdleLogout.tsx`, gắn ở gốc app): Thu ngân, Quản lý, Kho để yên 15 phút → hộp "Sắp tự đăng xuất" đếm 60 giây (Vẫn làm tiếp / Đăng xuất ngay), hết giờ thì đăng xuất. Nhiều thẻ cùng tài khoản dùng chung mốc thao tác (không đăng xuất nhau sai lúc). Bếp và Phục vụ không áp dụng.
- **Bếp — Hoàn tác "Đã mang đi":** bấm Đã mang đi / Mang đi cả bàn xong, thông báo có nút Hoàn tác trong 10 giây → món quay lại cột Chờ mang ra. API mới `POST /api/bep/items/unserve` {ids} (máy chủ nhận trong 60 giây, bàn đã lập hóa đơn thì từ chối). "Trả lại" (món đã xong, 30 phút) giữ nguyên.
- Test API: `02-dat-mon-bep.mjs` thêm 6 bước Hoàn tác mang đi. Toàn bộ 985/985 trên rms_test sạch (22 bộ), sau đó thêm 1 bước ở `06-kho.mjs` chạy riêng đạt → tổng 986 bước.
- **Chấm lại Chấm công nhân viên** (critique A+B, `.impeccable/critique/2026-12-11T09-30-00Z__nguyen-lieu-cham-cong.md`): 28/40. Đã sửa P1 + P2: 3 ô số tính theo ô tìm (ghi "theo ô tìm"); ô chọn nhân viên và ô tìm loại trừ nhau (dùng ô này thì xóa ô kia); danh sách ngắn lại thì lùi về trang cuối còn dòng; tìm không thấy có nút "Xóa lọc"; bảng vừa khung ở 1280 (minWidth 900 → 860); cột thao tác có chữ ẩn. Để sau (P3): sắp xếp / lọc "Chỉ thiếu giờ ra", thùng rác đỏ mọi dòng, thứ tự danh sách Tổng giờ, vùng bấm 32px.
- Sơ đồ một tầng ở 1366×650 cuộn dọc: **giữ nguyên, đóng mục** (chủ dự án chốt — khung còn ~365px, ở mức 60% sơ đồ cần ~530px; màn quầy thường cao 768 trở lên).
- Đặc tả `DacTa_UC_DatMon_Bep_ThuNgan.docx`: UC-BEP-03 thêm luồng 5a Hoàn tác; Thu ngân thêm 4d tự đăng xuất; UC-TN-09 nút In không có ở hóa đơn đã hủy; UC-TN-11 thêm ô tìm tên + 20 lượt mỗi trang.

### Dọn phần "Gọi nhân viên" cũ của yêu cầu khách (bàn giao 4.1, 13/12/2026)
- Từ V37 khách chỉ gửi **yêu cầu thanh toán** (gọi nhân viên đã thành "Nhắn nhà hàng"). Phần sót được dọn:
  - Bỏ trạng thái "Đã báo NV" (`forwarded`).
  - Bỏ các trường người được giao (`assignedName`) và giờ báo (`forwardedAt`) trong dữ liệu trả về.
  - Bỏ nhãn loại Hỗ trợ / Tư vấn / Khác ở màn Thu ngân.
  - Bỏ API `POST /api/thu-ngan/requests/{id}/done`. Yêu cầu thanh toán tự hoàn thành khi thu tiền; API này vốn chỉ còn trả 409.
- Migration **V38** `don_yeu_cau_cu`:
  - Yêu cầu còn treo ở `forwarded` đưa về `new`.
  - `chk_sr_status` còn `new / done / cancelled`.
  - Xóa quyền `service_request.serve`.
  - Đổi tên quyền `service_request.handle` thành "Nhận yêu cầu thanh toán của khách".
  - Giữ các cột `assigned_to`, `forwarded_at`, `received_by` và loại yêu cầu cũ để lịch sử cũ vẫn đọc được.
- Bỏ API không còn màn nào gọi: `GET /api/notifications/unread-count`. Chuông lấy số chưa đọc từ `GET /api/notifications`.
- Frontend: xóa 50 file không còn được import, gồm 47 file shadcn trong `components/ui` (giữ `sonner`, `tooltip`), `components/common/Banner.tsx`, `hooks/use-mobile.tsx` và `hooks/use-toast.ts`. Bỏ thêm hook `useUnreadCountQuery`.
- Test API: `03-thu-ngan.mjs` kiểm API Hoàn thành đã bỏ (404) và kiểm V38 (không còn quyền `serve`, ràng buộc không còn `forwarded`).
- Đợt 2 (14/12/2026):
  - Đổi tên file vì không còn là dữ liệu giả: `lib/mock.ts` thành `lib/common.ts`; `mocks/menu.ts` thành `lib/nav-menu.ts`; `mocks/notifications.ts` (danh sách trang cho ô tìm) thành `lib/page-index.ts`. Bỏ thư mục `src/mocks`.
  - Bỏ các hàm không ai dùng trong `common.ts`: `delay`, `uid`, `paginate`, `collapseSpaces`, `TIME_RE`.
  - Gỡ 36 gói npm không còn file nào import: 22 gói radix, `react-hook-form`, `@hookform/resolvers`, `zod`, `date-fns`, `class-variance-authority`, `cmdk`, `vaul`, `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-resizable-panels`, 2 gói font `@fontsource-variable`. Sửa `manualChunks` trong `vite.config.ts` theo.
  - Kết quả: build còn khoảng 36 giây (trước 1 phút 46). `npm audit --omit=dev` không còn cảnh báo `zod`, chỉ còn `react-router` (cao) và 1 mức trung bình.
  - Đặc tả `CodeUC_QLNH.docx`: các đoạn "Gọi nhân viên / Thu ngân chuyển tiếp yêu cầu" (mục 6.1, 6.2, 7.2, tác nhân, tổng kết, mục lục) viết lại theo "Nhắn nhà hàng": khách nhắn tin, Thu ngân trả lời và báo phục vụ qua bộ đàm.

### Mã bàn 4 số theo lượt khách (KT-14, V39, 14/12/2026)
- Vấn đề: mã QR dán cố định trên bàn, ai từng chụp được mã (khách lượt trước) đều gửi món hoặc hủy món "Chờ" của lượt khách sau được.
- Cách làm: QR vẫn cố định. Thêm công tắc **"Khách nhập mã bàn"** ở Cấu hình hệ thống → Gọi món tại bàn (`qr.require_table_code`, mặc định **tắt**).
  - Khi bật, mỗi lần mở bàn sinh một mã 4 số ngẫu nhiên (`orders.table_pin`).
  - Mã hiện ở bảng bàn của Thu ngân và Phục vụ ("Mã bàn cho khách", `TableCodeNote.tsx`); nhân viên đọc mã cho khách.
  - Trang khách **không bao giờ** nhận mã: mã nằm trong `OrderDetail.tablePin` của nhân viên, không nằm trong `OrderView`.
- Thao tác cần mã: gửi món, hủy món, nhắn nhà hàng, yêu cầu / hủy yêu cầu thanh toán. Mã đi kèm header `X-Table-Code` và được kiểm ở `ordering/TableCodeGuard`.
  - Xem thực đơn và "Nhờ mở bàn" (bàn chưa mở) không cần mã.
  - Nhân viên gọi món hộ không cần mã.
  - Thiếu hoặc sai mã → 403.
  - Đoán sai quá 5 lần mỗi IP cho một bàn, hoặc 20 lần cả bàn, trong 10 phút → 429. Bộ đếm giữ trong bộ nhớ.
  - Đóng hoặc hủy đơn thì mã hết hiệu lực; chuyển bàn thì mã đi theo đơn.
- Trang khách (`features/ordering/tableCode.tsx`, `tableCodeStore.ts`):
  - Hộp "Nhập mã bàn" hiện trước thao tác đầu tiên, hoặc khi máy chủ báo sai mã / đã sang lượt mới, rồi tự gửi lại thao tác đó.
  - Mã được nhớ trong máy (`localStorage`) theo mã QR và đơn đang mở.
  - Bấm "Để sau" thì không gửi và không báo lỗi; giỏ giữ nguyên.
- Migration `V39__ma_ban_theo_luot.sql`: thêm cột `orders.table_pin`, cấp mã cho các đơn đang mở, thêm khóa cấu hình.
  - Đơn mở trước V39 mà không có mã thì không bị kiểm.
  - Đơn do lệnh nạp mẫu 2 tháng tạo cũng không có mã; mở bàn mới là có.
- Test API: bộ mới `24-ma-ban.mjs` (28 bước), tự bật rồi tắt lại cấu hình. Toàn bộ 23 bộ trên CSDL test mới: **1.001/1.001**, log backend không có lỗi.
- Đã chụp màn hình:
  - Hộp nhập mã và báo sai mã trên trang khách (390).
  - Mã ở bảng bàn Phục vụ (390) và Thu ngân (1440).
  - Dòng cấu hình (1440, 1024).
  - Không trang nào tràn ngang.
- Đặc tả `DacTa_UC_DatMon_Bep_ThuNgan.docx`:
  - Quy tắc "Mã QR của bàn".
  - UC-KH-03 thêm luồng 7f.
  - UC mở bàn: bảng bàn hiện mã, thêm quy tắc mã bàn.
  - Bỏ "Mã QR đổi theo từng lượt khách" khỏi mục phát triển sau.

### Kết ca, kiểm két (V40, 14/12/2026)
- Mục 4.5 của file bàn giao. Quầy có **một két tiền mặt**; mỗi lúc tối đa một ca két đang mở (cột `open_flag` + `UNIQUE`).
- Màn Thu ngân: tab mới **"Kết ca"** (`/thu-ngan/ket-ca`, `pages/thu-ngan/CashSessionPage.tsx`).
  - Chưa mở ca: nhập tiền đầu ca (gợi ý = số đếm được lúc kết ca trước), chọn thu ngân đứng quầy (máy quầy dùng chung, như hộp Thu tiền KT-09) → **Mở ca**.
  - Đang mở: thấy tiền đầu ca, tiền mặt đã thu (số lần thu), tiền phải có trong két.
  - Kết ca: nhập tổng số tiền hoặc **đếm theo tờ** (500.000 → 1.000 đ, tự cộng). Màn hình báo ngay khớp / thiếu / thừa; lệch thì **bắt buộc ghi lý do** (ít nhất 5 ký tự). Có hộp hỏi lại trước khi chốt.
  - Bên dưới: các ca két theo ngày; bấm một dòng để xem các lần thu tiền mặt trong ca.
  - Hộp Thu tiền nhắc "Chưa mở ca két" khi thu tiền mặt lúc chưa có ca mở (vẫn cho thu).
- Cách tính: mỗi khoản thu **tiền mặt** gắn vào ca đang mở (`payments.cash_session_id`, khóa `FOR SHARE` để kết ca chờ khoản thu đang ghi dở).
  - Tiền phải có = tiền đầu ca + tiền mặt đã thu. Số tiền thu là phần áp vào hóa đơn, không tính tiền thối.
  - Chỉ tính khoản thu của hóa đơn còn "Đã thanh toán". (Trước 19/12/2026 Quản lý hủy được hóa đơn đã thu, KT-03; nay đã gỡ, xem mục cuối.)
  - Lúc kết ca, các con số và từng khoản thu (`payments.cash_counted`) được chốt lại: hủy hóa đơn sau khi kết ca không làm đổi số của ca đã kết.
  - Tiền mặt thu lúc chưa mở ca không vào ca nào; màn kết ca và Quản lý đều thấy tổng "thu ngoài ca".
- Kết ca có chênh lệch → thông báo cho Quản lý (loại `cash_session`), bấm vào mở tab Kết ca. Mở ca và kết ca đều ghi nhật ký.
- Quản lý: tab **"Kết ca"** trong Xem số liệu (`/quan-ly/so-lieu?tab=cash`), chỉ xem: danh sách ca (tối đa 62 ngày), tổng thiếu / thừa, tiền mặt thu ngoài ca, chi tiết từng ca. Quản lý không mở / kết ca được (403).
- Backend: `ordering/CashSessionService`, `CashSessionController` (`/api/thu-ngan/cash-sessions…`); `SecurityConfig` mở 2 GET danh sách / chi tiết cho Quản lý. Mã ca `KC2612-001` (doc_sequences theo tháng).
- Migration `V40__ket_ca_kiem_ket.sql`: bảng `cash_sessions`, cột `payments.cash_session_id`, `payments.cash_counted`, loại thông báo `cash_session`.
- Chưa làm: rút tiền / nộp tiền giữa ca, nhiều két cùng lúc.
- Đặc tả `DacTa_UC_DatMon_Bep_ThuNgan.docx`: thêm **UC-TN-15 – Kết ca, kiểm két** (dòng trong bảng danh sách Use Case và khối mô tả ngay sau UC-TN-09).
- Test API: bộ mới `25-ket-ca.mjs` (42 bước). Toàn bộ 24 bộ trên CSDL test mới: 1.056/1.057; bước hỏng nằm ở bộ 08 (một câu đọc SQL của bộ test trả rỗng, lần chạy trước bước này đạt), không liên quan kết ca. Log backend không có lỗi.
- Đã chụp màn hình Thu ngân và tab Quản lý ở 1440 và 1024 (chưa mở ca, đang mở + đếm theo tờ, chi tiết ca, danh sách). Không trang nào tràn ngang.
- Sửa kèm: `isTableCodeCancelled` (KT-14) khai báo kiểu trả về `boolean`; trước đó TypeScript tự suy thành hàm thu hẹp kiểu làm `tsc` báo lỗi ở `QrOrderPage.tsx` (bản build không chạy `tsc` nên không lộ ra).

### Hủy món bếp đang làm (V41, 14/12/2026)
- Trước đây món đã bắt đầu chế biến thì không ai hủy được. Giờ:
  - **Bếp** hủy được món Chờ chế biến và món **Đang chế biến** (thêm lý do "Làm hỏng / làm sai", chỉ hiện với món đang làm). Món đã xong thì bếp không hủy, báo "Nhờ thu ngân hủy".
  - **Thu ngân** hủy được món Chờ chế biến, **Đang chế biến** và **Đã xong chưa mang ra** (khách đổi ý, gọi nhầm, khách bỏ về). Món đã mang ra thì không hủy.
  - Khách (trang QR) vẫn chỉ hủy được món Chờ chế biến.
  - Hủy cả đơn vẫn chỉ khi chưa có món nào bắt đầu làm; thông báo lỗi hướng dẫn hủy từng món hoặc lập hóa đơn.
  - Đơn đã lập hóa đơn thì không hủy món đã bắt đầu làm.
- Kho: hủy món chưa làm vẫn cộng lại nguyên liệu vào kho bếp như cũ. Hủy món **đã bắt đầu làm thì không cộng lại** (nguyên liệu đã dùng); món được đánh dấu `order_items.cancel_stage` = `cooking` / `done`.
- Hộp hủy (Bếp và Thu ngân) nhắc rõ "nguyên liệu đã dùng vẫn trừ kho". Ở màn bếp, món đang làm mở hộp với lý do mặc định "Làm hỏng / làm sai" và ô "Đánh dấu món tạm hết" tắt.
- Màn bếp: khi thu ngân hủy món bếp đang làm, dòng món đổi hiện "dừng làm món này".
- Chi tiết đơn của Thu ngân: món hủy ghi thêm "hủy lúc bếp đang làm" / "sau khi bếp làm xong".
- Quản lý, Xem số liệu → Món hủy: dòng tóm tắt thêm số món hủy sau khi bếp làm, trị giá và **tiền nguyên liệu hao hụt** (theo giá vốn lúc trừ kho); từng món hiện giai đoạn hủy và tiền hao hụt.
- Nhật ký: hành động "Hủy món đang làm".
- Migration `V41__huy_mon_sau_khi_lam.sql`: cột `order_items.cancel_stage` + ràng buộc `chk_oi_cancel_stage`. `KitchenStock.restoreCancelled` bỏ qua món có `cancel_stage`.
- Sửa kèm: chi tiết đơn của Thu ngân ở màn 1024 bị bóp bảng món (tên món xuống dòng từng chữ, cột phải bị che). Dưới 1280px khung tạm tính nằm trên, bảng món dùng hết chiều ngang.
- Đặc tả `DacTa_UC_DatMon_Bep_ThuNgan.docx`: quy tắc "Trạng thái món" (mục 5), bảng 6.1 thêm 2 dòng "Đang chế biến → Đã hủy" và "Đã xong → Đã hủy", UC-BEP-04 và UC-TN-04 (tiền điều kiện, hậu điều kiện, lý do, luồng, ngoại lệ, quy tắc), ghi chú tồn kho ở UC-BEP-05.
- Test API: bộ mới `26-huy-mon-dang-lam.mjs` (24 bước: bếp hủy món đang làm, bếp không hủy món đã xong, thu ngân hủy món đang làm / đã xong, kho không cộng lại, món đã mang ra và hủy cả đơn bị chặn, khóa đơn khi có hóa đơn, báo cáo tiền hao hụt). Bộ `03-thu-ngan.mjs` bỏ bước "hủy món đang chế biến → 409". Toàn bộ trên CSDL test mới: 1.038/1.039; bước hỏng là bộ 14 dừng ở dòng đầu vì câu đọc SQL của bộ test trả rỗng, chạy lại riêng bộ 14 đạt 42/42. Log backend không có lỗi.
- Đã chụp màn bếp 1440, Thu ngân 1440 / 1024, Quản lý 1440 / 1024. Không trang nào tràn ngang.

### Duyệt giảm giá lớn bằng mã của Quản lý (V42, 14/12/2026)
- Trước đây thu ngân giảm quá 10% thì bị chặn, phải nhờ Quản lý vào Xem số liệu → Hóa đơn. Giờ Quản lý **nhập mã duyệt 6 số ngay trên máy quầy**, khách không phải chờ.
- Hộp Thu tiền → Giảm giá: số tiền giảm vượt mức thu ngân tự giảm thì hiện thêm ô **"Mã duyệt của Quản lý"** (ô che số). Dòng gợi ý ghi rõ mức: "Thu ngân tự giảm tối đa 10% tạm tính (46.800 đ)".
  - Mã đúng: hóa đơn ghi người duyệt (`invoices.discount_approved_by`), hộp hiện "Quản lý duyệt: [tên]", nhật ký ghi "… – [tên] duyệt bằng mã", Quản lý đó nhận thông báo (loại `discount_approval`, bấm vào mở Xem số liệu → Hóa đơn) để biết ngay nếu mã bị lộ.
  - Mã sai: báo dưới ô kèm số lần còn thử. Sai 5 lần liên tiếp trên cùng tài khoản máy quầy thì chặn 10 phút (429), bộ đếm trong bộ nhớ như chống dò mật khẩu.
  - Chưa Quản lý nào có mã: báo lỗi, hướng dẫn giảm ở Xem số liệu → Hóa đơn như cũ.
  - Giảm lại trong mức hoặc bỏ giảm giá thì xóa người duyệt. Quản lý tự giảm ở Xem số liệu thì ghi chính Quản lý là người duyệt.
- Cấu hình hệ thống → Thanh toán: mục mới **"Giảm giá tại quầy"** (đặt trên mục tài khoản nhận tiền).
  - **Thu ngân tự giảm tối đa** (% tạm tính, 0–100; 0% = lần nào cũng cần duyệt). Trước đây khóa `invoice.cashier_max_discount_percent` không có trong CSDL và không sửa được trên giao diện; V42 thêm dòng mặc định 10.
  - **Mã duyệt của bạn**: Quản lý đang đăng nhập đặt / đổi / xóa mã của mình (phải nhập mật khẩu đăng nhập). Mã 6 số, không được là 6 số giống nhau hay liên tiếp, không trùng mã Quản lý khác. Chỉ lưu bản băm bcrypt. Tài khoản Quản lý bị khóa thì mã hết hiệu lực.
  - Chưa Quản lý nào có mã thì mục hiện cảnh báo.
- Backend: `ordering/DiscountApprovalService`, `DiscountApprovalController` (`/api/settings/discount`, `…/my-code`, `…/my-code/remove`, thuộc khối chỉ Quản lý). `InvoiceService.discount` nhận thêm `approvalCode`; hóa đơn trả thêm `cashierMaxDiscount`, `cashierMaxPercent`, `discountApprovedBy`.
- Migration `V42__ma_duyet_giam_gia.sql`: cột `users.approval_code_hash`, `users.approval_code_set_at`, `invoices.discount_approved_by`, dòng cấu hình mức 10%, loại thông báo `discount_approval`. Seed dev `V42_1__ma_duyet_mau.sql`: `tuan.nguyen` có mã `246810`.
- Đặc tả `DacTa_UC_DatMon_Bep_ThuNgan.docx`: quy tắc tính tiền (mục 5) có giảm giá; UC-TN-08 thêm 3 dòng dữ liệu đầu vào, luồng phụ 2b, ngoại lệ 2b1–2b2, quy tắc mức giảm và mã duyệt; bỏ "giảm giá" khỏi mục phát triển sau.
- Test API: bộ mới `27-ma-duyet-giam-gia.mjs` (40 bước). Bộ `21` đổi bước "giảm quá 10% → 409" thành "không kèm mã duyệt → 422". Toàn bộ 26 bộ trên CSDL test mới: **1.120/1.120**. Log backend không có lỗi.
- Đã chụp hộp Thu tiền (cần mã, mã sai, đã duyệt) và trang cấu hình của Quản lý ở 1440 / 1024. Không trang nào tràn ngang.
- Bổ sung sau (cùng ngày): danh sách hóa đơn ở Quản lý → Xem số liệu → Hóa đơn hiện dòng nhỏ dưới cột Tổng: "Giảm … · duyệt: [tên Quản lý]" (rê chuột ghi rõ thu ngân tự giảm hay Quản lý duyệt). API danh sách trả thêm `discount`, `discountApprovedBy`.

### Mã PIN người đứng máy (V43, 14/12/2026)
- Vấn đề: máy quầy dùng chung một tài khoản (`khu.thu.ngan`). Khi thu tiền, mở ca hay kết ca két phải chọn tên thu ngân (KT-09), nhưng ai chọn tên ai cũng được, nên phiếu thu có thể ghi sai người.
- Cách làm: Quản lý bật **"Thu ngân nhập mã PIN"** ở Cấu hình hệ thống → Thanh toán → mục **"Mã PIN thu ngân"** (`cashier.require_pin`, mặc định **tắt**). Khi bật, sau khi chọn tên phải nhập **mã PIN 4 số của chính người đó**.
  - Áp dụng cho: hộp Thu tiền, Mở ca, Kết ca két (ô chọn tên và ô PIN nằm chung một dòng, `features/ordering/CashierPick.tsx`).
  - Người được chọn chưa đặt PIN: ô báo "… chưa đặt mã PIN", nút gửi bị khóa (máy chủ cũng chặn, 422).
  - PIN sai: báo dưới ô kèm số lần còn thử, ô PIN tự xóa. Sai 5 lần liên tiếp cho **cùng một thu ngân** thì PIN của người đó tạm khóa 10 phút (429); thu ngân khác vẫn thu bình thường. Bộ đếm trong bộ nhớ.
  - Tài khoản thu ngân riêng (không phải máy quầy) không chọn tên, không nhập PIN.
- Thu ngân tự đặt / đổi / xóa PIN ở **Cổng nhân viên → Hồ sơ → "Mã PIN đứng quầy"** (`features/self/MyPinBlock.tsx`), phải nhập mật khẩu đăng nhập. PIN 4 số, không được lặp hay liên tiếp (1234, 9999). Chỉ lưu bản băm bcrypt. Chỉ tài khoản thu ngân riêng thấy mục này.
- Quản lý xem danh sách thu ngân đã / chưa đặt PIN, **xóa PIN** của một người khi lộ mã hoặc quên mã. Đang bật mà có thu ngân chưa đặt mã thì mục hiện cảnh báo kèm tên.
- Nhật ký: "Bật / Tắt nhập mã PIN thu ngân", "Đặt / Đổi / Xóa mã PIN thu ngân".
- Backend: `ordering/CashierPinService`, `CashierPinController`:
  - Quản lý: `GET/PUT /api/settings/cashier-pin`, `POST /api/settings/cashier-pin/{userId}/clear`.
  - Thu ngân: `GET/PUT /api/toi/pin`, `POST /api/toi/pin/remove`.
  - `InvoiceService.receiver(cashierId, cashierPin)` kiểm PIN, dùng chung cho thu tiền và mở / kết ca két. `GET /api/thu-ngan/cashiers` trả thêm `pinRequired` và `hasPin` từng người.
- Migration `V43__ma_pin_thu_ngan.sql`: cột `users.cashier_pin_hash`, `users.cashier_pin_set_at`, khóa cấu hình `cashier.require_pin`. Seed dev `V43_1__ma_pin_mau.sql`: `linh.tran` PIN `1357`, `khoa.le` PIN `2468`.
- Test API: bộ mới `28-ma-pin-thu-ngan.mjs` (46 bước), tự bật rồi tắt lại cấu hình, trả PIN về như seed. Toàn bộ 27 bộ trên CSDL test mới: **1.166/1.166**, log backend không có lỗi.
- Đã chụp hộp Thu tiền (cần PIN, PIN sai), trang Kết ca, cấu hình của Quản lý, danh sách hóa đơn có người duyệt ở 1440 / 1024; hồ sơ thu ngân ở 1440 / 1024 / 390. Không trang nào tràn ngang.
- Lưu ý khi chạy test: VS Code (Java) có thể tự build lại `backend/target/classes` trong lúc backend đang chạy bằng `mvn spring-boot:run`, gây `NoClassDefFoundError` và test hỏng ngẫu nhiên. Muốn chạy chắc ăn thì đóng gói (`mvn package`), chép `target/rms.jar` ra chỗ khác rồi chạy `java -jar` (đứng trong thư mục `backend` để đọc `.env.properties`).

### Kiểm thử đơn vị JUnit cho phép tính tiền (14/12/2026)
- Thư mục mới `backend/src/test/java`. Chạy `cd backend; mvn test` (không cần CSDL, không cần backend đang chạy).
- Các phép tính được tách thành hàm thuần để test:
  - `ordering/InvoiceMath`: mức thu ngân tự giảm, tổng cộng, % giảm, VAT đã gồm trong giá.
  - `StockLedger.movingAverage`: giá vốn bình quân gia quyền khi nhập kho.
- Các test:
  - `InvoiceMathTest`: tiền hóa đơn, độ dễ đoán của mã duyệt / PIN.
  - `StockCostTest`: giá vốn bình quân, tiền phiếu mua, phải trả theo hàng đã nhận, đơn giá nhập kho (`PurchaseMath`).
  - `PayrollMathTest`: thực lãnh, không âm, làm tròn giờ.
- Kết quả: **14/14** test đạt. `mvn package` cũng chạy các test này (lần đầu Maven tải thêm plugin surefire-junit-platform).

### Sửa lỗi kiểm thử bảo mật / nghiệp vụ (16/12/2026, tối)
Theo `qa-tests/` (BUG-001…008, 012, 013, 017, 019, 020). Mỗi lỗi có bước kiểm trong `tests/api`.
- **Chống dò mã dùng chung `common/AttemptGuard`**: giữ chỗ lần thử một cách nguyên tử TRƯỚC khi so bcrypt, nên gửi đồng thời nhiều yêu cầu cũng chỉ tối đa 5 lần được so (trước đây lọt 11–13). Có dọn định kỳ (`@Scheduled`) để bộ nhớ không phình.
  - Đăng nhập (BUG-002, BUG-007): đếm theo cặp (tên đăng nhập, IP): sai 5 lần chặn cặp đó 5 phút; thêm trần theo tên: 20 lần sai từ mọi IP trong 15 phút thì chặn tên đó 15 phút. Người lạ gõ sai không còn khóa được chủ tài khoản ở máy khác. Bộ 01.
  - Báo số lần còn thử (26/12/2026, chưa commit): đăng nhập sai báo "Còn N lần thử trước khi bị tạm chặn 5 phút" (lấy mức thấp hơn của hai tầng; tầng theo tên chạm trước thì ghi 15 phút), lần thứ 5 báo đã bị chặn. Bộ đếm theo tên gõ vào nên tên không tồn tại cũng ra đúng câu đó, không lộ tài khoản. Mã bàn sai cũng báo "còn N lần thử". PIN thu ngân và mã duyệt đã báo từ trước. Bộ 01, 24.
  - PIN thu ngân, mã duyệt giảm giá (BUG-004): dùng chung `AttemptGuard`. Mở ca két kiểm "đang có ca mở" trước khi kiểm PIN, nên không dò PIN được qua mở ca. Bộ 27, 28.
- **Mã duyệt trùng (BUG-017)**: đặt mã không còn báo "trùng mã Quản lý khác" vì câu này làm lộ mã của người khác. Nếu hai Quản lý trùng mã thì lúc duyệt trả 409 "nhờ Quản lý đổi mã", không giảm giá. Bộ 27.
- **Hóa đơn 0 đ (BUG-003)**: Quản lý giảm 100% thì thu ngân bấm **Hoàn tất (0 đ)**, không cần khoản thu (`payments: []`). Đơn đóng, bàn trống. Bộ 27.
- **Mã bàn (BUG-005)**: so mã trước. IP đã đoán sai 5 lần bị chặn. Cả bàn bị đoán sai quá 20 lần thì mỗi IP chỉ được sai 1 lần, nhưng khách thật ở máy khác nhập đúng mã vẫn được nhận, không còn khóa cả bàn. Bộ 24.
- **X-Forwarded-For (BUG-006)**: `server.tomcat.remoteip.internal-proxies` mặc định chỉ tin proxy cùng máy (127.0.0.1 / ::1). Proxy ở máy khác thì đặt `RMS_TRUSTED_PROXIES` (xem `TRIEN_KHAI.md`). Đã thử gọi qua IP LAN: header giả bị bỏ qua.
- **Phiếu lương cá nhân (BUG-008)**: `/api/toi/payslips/{id}` trả record riêng `SelfService.MyPayslip`, không có tổng quỹ lương, số nhân viên, người lập. Bộ 13.
- **Ảnh riêng tư (BUG-001)**: chặn `/uploads/cham-cong/`, `/uploads/khuon-mat/` không phân biệt hoa thường. Bộ 13.
- **Ngày sai định dạng (BUG-012)**: `Times.dateParam` trả 422 "Ngày không hợp lệ" cho các API lọc của kho (phiếu nhập, xuất, tổng quan, nhập–xuất–tồn, phiếu mua, kiểm kê, thẻ kho). Bộ 06.
- **Phần tử null trong mảng (BUG-013)**: `common/Lists.rows` trả 422 ở `field.i` cho gửi món QR, phiếu xuất, nhập, mua, công thức, khoản thu, chấm công, tường sơ đồ, nhà cung cấp. Bộ 02, 06.
- **Trang QR (BUG-019)**: `TableInfo.requireConfirm`. Khi tắt bước xác nhận thì ghi "Món đã được chuyển xuống bếp". Bộ 02.
- **Sơ đồ thu ngân (BUG-020)**: bàn đã gọi thanh toán thì hiện "Khách gọi thanh toán" trước "Khách nhắn". Tin hệ thống không bị tính là chưa đọc, nhưng tin thật của khách từng che yêu cầu thanh toán.
- Bộ test: `tests/lib/env.mjs` `sql()` hỏi lại một lần khi câu chỉ đọc trả rỗng, vì `mysql.exe` thỉnh thoảng thoát mã 0 mà stdout rỗng, làm bộ 13 hỏng ngẫu nhiên.
- Đặc tả Word (17/12/2026, script `tools/bao-cao/cap_nhat_dac_ta.py`): `DacTa_UC_DatMon_Bep_ThuNgan.docx` thêm quy tắc chung "Chống dò mã" (đăng nhập, mã duyệt, PIN, mã bàn), hóa đơn 0 đ (quy tắc tính tiền, UC-TN-08 luồng 2c), mã duyệt trùng (2b3 + quy tắc đặt mã), mã bàn chặn theo máy (UC-KH-03 7f), màn "Đã gửi món!" theo cấu hình xác nhận (UC-KH-03), mở ca kiểm ca đang mở trước PIN (UC-TN-15), "Gọi tính tiền" trước "Khách nhắn" (UC-TN-01, UC-TN-06), phiếu lương cá nhân (UC-NV-03); `CodeUC_QLNH.docx`: xem thực đơn / đặt bàn / hỏi AI (giới hạn tần suất) và mục Website (Đầu trang chủ, video).

## Hóa đơn đã thanh toán không sửa, không hủy (19/12/2026, chưa commit)

Rà soát đặc tả phát hiện mâu thuẫn: đặc tả UC-TN-08 ghi "Thanh toán là bước cuối: hóa đơn đã thanh toán không sửa, không hủy", nhưng code cho Quản lý hủy hóa đơn đã thanh toán (KT-03, tab Hóa đơn ở Xem số liệu). Chủ dự án chốt **làm theo đặc tả**: gỡ chức năng này.
- **Backend:** bỏ `POST /api/quan-ly/hoa-don/{id}/huy` (`ManagerInvoiceController`) và `InvoiceService.voidPaid`. Gọi lại đường dẫn này nay trả 404.
  - Các đường khác vẫn chặn hóa đơn đã thanh toán như trước: thu ngân hủy → 409 "Hóa đơn đã thanh toán, không thể hủy"; giảm giá (thu ngân hay Quản lý) → 409; thu lại → 409.
  - Không đổi CSDL. Hóa đơn cũ đã bị hủy theo KT-03 vẫn giữ trạng thái "Đã hủy"; kết ca vẫn chỉ tính khoản thu của hóa đơn "Đã thanh toán" nên số cũ không đổi.
- **Giao diện:** tab Hóa đơn ở Xem số liệu bỏ nút "Hủy" và hộp "Hủy hóa đơn …?". Hóa đơn chưa thanh toán vẫn có nút "Giảm giá".
- **Thu nhầm thì làm gì:** hệ thống không hoàn tiền. Nhà hàng xử lý ngoài hệ thống (trả lại tiền cho khách, ghi chú khi kết ca nếu lệch két). Hoàn tiền một phần vẫn nằm trong "Phát triển sau" của đặc tả.
- **Test:** bộ 21 thay các bước KT-03 bằng: Quản lý gọi API hủy → 404, máy quầy / tài khoản thu ngân riêng không hủy được, Quản lý giảm giá hóa đơn đã thu → 409, hóa đơn vẫn "Đã thanh toán". Bỏ bước KT-05 "Quản lý hủy hóa đơn → lịch quay về Đã đến". Bộ 25 (kết ca) thay bước hủy hóa đơn trong ca và sau ca bằng kiểm tra tiền phải có / số đã chốt không đổi.
- **Đặc tả Word (21/12/2026, script `tools/bao-cao/cap_nhat_dac_ta.py`):** giữ câu "hóa đơn đã thanh toán không sửa, không hủy" (UC-TN-08). `CodeUC_QLNH.docx` mục Xem số liệu bỏ câu "Quản lý được hủy hóa đơn đã thu"; `DacTa_UC_DatMon_Bep_ThuNgan.docx` mục Phát triển sau ghi lại "Hoàn tiền / hủy hóa đơn đã thanh toán" (hiện không hủy được, kể cả Quản lý). Kịch bản kiểm thử Word: ca QL-14 đổi thành "không hủy, không sửa".

## Chống gửi món trùng, bỏ tự chọn sẵn người thu tiền (V45, 21/12/2026, chưa commit)

Hai góp ý còn ngỏ trong báo cáo kiểm thử 16/12.
- **Chống gửi món trùng (V45 `order_submits`):** mạng chập chờn, yêu cầu gửi món đã ghi xong nhưng trình duyệt không nhận được trả lời; khách bấm "Gửi lại" thì bếp nhận hai lượt món giống hệt (tắt bước xác nhận thì món trùng xuống bếp ngay).
  - Trình duyệt kèm `submitId` (mã ngẫu nhiên, 8–64 ký tự chữ / số / `-` / `_`) mỗi lần gửi giỏ, giữ nguyên khi gửi lại cùng giỏ; giỏ đổi hoặc gửi xong thì tạo mã mới (`newSubmitId`, có dự phòng khi http qua IP LAN không có `crypto.randomUUID`).
  - `QrOrderingService.send`: khóa bàn, gặp mã đã ghi cho đơn đang mở thì trả đơn hiện tại, không thêm món. Kiểm trước mọi bước khác (giờ phục vụ, món hết…) vì lần đầu có thể đã dùng hết phần cuối. Khóa chính `(order_id, submit_key)` chặn hai yêu cầu đồng thời. Mã gắn theo đơn: lượt khách mới không bị ảnh hưởng.
  - Áp dụng cho trang gọi món QR và Phục vụ gọi món hộ. Không kèm `submitId` (bản cũ) thì gửi như trước. Mã sai dạng → 422 ô `submitId`.
  - Test: bộ mới `29-chong-gui-mon-trung.mjs` (gửi lại cùng mã, 5 yêu cầu đồng thời, mã khác, không mã, sai dạng, gửi lại sau khi món ngừng bán, đơn mới).
- **Người thu tiền ở máy quầy chung (`CashierPick`):** trước đây hộp Thu tiền / Mở ca / Kết ca tự chọn sẵn thu ngân đầu tiên đang trong ca; người bấm không để ý thì tiền ghi cho người khác, kết ca két lệch người. Nay để trống, nút gửi khóa với lời nhắc "Chọn thu ngân đang đứng quầy"; chỉ chọn sẵn khi đúng **một** thu ngân đang trong ca. Máy chủ vẫn bắt buộc chọn (KT-09, bộ 21).


## Sửa hộp lịch đặt ở Thu ngân: mở từ thông báo, Xác nhận lưu bàn, khóa bàn ít ghế (27/12/2026, chưa commit)

Người dùng báo 3 lỗi khi xử lý lịch khách đặt qua website ở khu Thu ngân.
- **Bấm thông báo "Lịch đặt bàn mới" không xem được gì:** đường dẫn của thông báo đặt bàn chỉ có cho Quản lý, nên Thu ngân bấm vào chỉ đánh dấu đã đọc rồi thông báo mất khỏi tab "Chưa đọc". Nay thông báo trỏ `/thu-ngan?lich=<id>`: sơ đồ bàn tải lịch đó qua API mới `GET /api/thu-ngan/reservations/{id}` (lịch ngày khác cũng mở được; `ReservationService.dayItem`) rồi mở hộp lịch đặt.
- **Chọn bàn rồi bấm "Xác nhận lịch" không lưu bàn:** nút này chỉ đổi trạng thái, bỏ qua mọi thứ vừa sửa. Nay form đã sửa (bàn, giờ, số khách…) thì lưu trước rồi mới xác nhận ("Đã lưu thay đổi và xác nhận lịch"); lỗi ô hiện ngay dưới ô.
- **Lịch 5 khách vẫn chọn được bàn SV01 4 ghế:** ô Bàn liệt kê mọi bàn của khu, bàn thiếu ghế chỉ ghi "(ít ghế)" (máy chủ vẫn từ chối khi lưu). Nay bàn không đủ chỗ bị khóa, ghi "không đủ chỗ cho N khách" và xếp xuống cuối; bàn đang gắn sẵn vẫn giữ.
- Test: bộ `17-dat-ban-thu-ngan.mjs` thêm đường dẫn thông báo, GET một lịch, 404, phục vụ bị chặn 403.

## Dải lịch đặt Thu ngân: thanh kéo mở rộng + nút ‹ › đổi khung giờ (27/12/2026, chưa commit)

Người dùng yêu cầu thấy được các lịch bị gom vào "+N" và xem lịch ở khung giờ sau.
- **Thanh kéo** (`StripResizer` trong `CashierTopStrip.tsx`) nằm giữa dải lịch và sơ đồ bàn: kéo xuống / lên đổi số hàng ô lịch từ 2 đến 6 (bắt theo từng hàng 42px). Lịch trùng giờ xếp thêm hàng thay vì gom "+N"; "Cần làm ngay" hiện thêm việc cho vừa chiều cao. Nhớ trong `localStorage` (`rms-pos-strip-lanes`). Nhấp đúp: chuyển nhanh 2 ↔ 6 hàng. Bàn phím: ↑ ↓ Home End (`role="separator"`). Sơ đồ bàn tự co theo khung còn lại.
- **Nút ‹ ›** cạnh tiêu đề "Lịch đặt hôm nay": lùi / tiến khung 6 tiếng mỗi lần 3 tiếng (00:00–24:00), hiện khung đang xem (vd. 17:00–23:00); "Bây giờ" quay về khung quanh giờ hiện tại. Khi dời khung: nút lịch phía trước ghi "N lịch trước HH:00" (khung mặc định vẫn là "N lịch quá giờ chưa xử lý"), khung trống ghi "Không có lịch chờ khách trong khung giờ này".

### "Nhờ mở bàn" báo vào chuông thu ngân (27/12/2026, chưa commit)
- Trước đây khách bấm "Nhờ mở bàn" trên trang QR thì thu ngân chỉ thấy trên sơ đồ ("Cần làm ngay"), chuông không báo.
- Nay `TableMessageService.sendByCustomer` gửi thêm thông báo loại `service_request` "Bàn {mã} nhờ mở bàn" tới thu ngân (tài khoản màn hình chung). Chuông hiện ngay qua kênh `user:{id}`.
- Mỗi lượt nhờ chỉ có một thông báo: bấm lại khi chưa ai xem thì bị chặn ("Đã nhờ mở bàn..."). Tin nhắn thường của khách vẫn không vào chuông.
- Đã thử trên `rms_test`: stream thu ngân nhận `notification` và `change`, danh sách thông báo có "Bàn T01 nhờ mở bàn".
- Bấm thông báo mở đúng bàn: thông báo trỏ `/thu-ngan?ban=<id>` (`NotificationService.href`, `ref_table = dining_tables`), sơ đồ bàn chọn sẵn bàn đó. Trước đây đường dẫn rỗng nên bấm vào chỉ đánh dấu đã đọc rồi mất (cùng lỗi với thông báo lịch đặt). Bộ 23 có bước kiểm.
