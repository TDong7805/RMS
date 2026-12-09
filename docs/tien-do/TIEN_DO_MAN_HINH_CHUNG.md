# Màn hình chung, Cổng nhân viên, khóa phục vụ theo chấm công, Tin tức & Ưu đãi (27/11/2026)

Tài liệu cho nhóm: đã làm gì, tài khoản để test, cách test, còn gì chưa xong.

> **Lưu ý cho nhóm:** đợt này **đổi lại** một quyết định của nhóm ngày 26/11 (ghi trong `TIEN_DO_THU_NGAN_BEP.md`, mục D15).
> Trước: phục vụ không bị khóa, khu lấy theo lịch ca. Nay: phục vụ **phải chấm công vào ca** mới được thao tác và nhận
> thông báo. Lý do: không để nhân viên làm việc từ nhà, và không để điện thoại vẫn báo sau khi đã tan ca.

## Tài khoản để test

Mọi tài khoản dùng mật khẩu **`Rms@2026`**. Đây là dữ liệu mẫu, chỉ có ở môi trường dev (`db/dev`). Khi chạy thật, quản lý tự tạo tài khoản ở **Tài khoản → Thêm**.

| Tài khoản | Vai trò / loại | Đăng nhập xong vào | Dùng để test |
|---|---|---|---|
| `tuan.nguyen` | Quản lý nhà hàng | `/quan-ly` | Mọi trang quản lý, Bài viết, Sơ đồ bàn, Tài khoản, Cài đặt → Chấm công |
| **`khu.thu.ngan`** | Thu ngân – **màn hình chung** (máy ở quầy) | `/thu-ngan` | Màn POS: sơ đồ bàn, đơn hàng, yêu cầu thanh toán, hóa đơn, đặt bàn tại quầy |
| **`khu.bep`** | Bếp – **màn hình chung** (màn ở bếp) | `/bep` | Màn bếp, kiểm tra nguyên liệu, công thức |
| `linh.tran` | Thu ngân – tài khoản riêng | `/nhan-vien` | Cổng nhân viên + **Chấm công nhân viên**, **Bảng lương** |
| `khoa.le` | Thu ngân – tài khoản riêng | `/nhan-vien` | Như trên (người thứ hai) |
| `hung.pham` | Bếp – tài khoản riêng | `/nhan-vien` | Cổng nhân viên: chấm công, ca, lịch sử, phiếu lương, hồ sơ |
| `mai.vo`, `son.dang` | Bếp – tài khoản riêng | `/nhan-vien` | Như trên |
| `nam.hoang` | Phục vụ | `/phuc-vu` (giao diện điện thoại) | Sơ đồ, yêu cầu, xác nhận đơn, gọi món hộ, tab **Của tôi** |
| `vy.ngo`, `phuc.do`, `quynh.ly`, `binh.vu` | Phục vụ | `/phuc-vu` | Thử nhiều phục vụ ở các khu khác nhau |
| `thao.bui` | Quản lý kho | `/kho` | Khu kho |
| `duc.huynh`, `hoa.dinh` | Bếp / Kho, **chưa đổi mật khẩu** | `/doi-mat-khau` | Bắt đổi mật khẩu lần đầu |
| `trang.phan`, `an.truong` | Thu ngân / Phục vụ, **bị khóa** | — | Đăng nhập báo "Tài khoản đã bị khóa" |

Website khách: mở `http://localhost:3000/`, không cần đăng nhập. Trang gọi món tại bàn: `/goi-mon/<mã QR của bàn>`. Lấy mã ở **Quản lý → Khu vực bàn → In mã QR**.

## Đã làm

### 1. Tách tài khoản màn hình chung và tài khoản riêng (thu ngân, bếp)
- **Màn hình chung** (`khu.thu.ngan`, `khu.bep`): máy đặt ở quầy / bếp, cả ca dùng chung.
  - Chỉ mở được màn làm việc: POS, màn bếp.
  - Nhận thông báo công việc: yêu cầu thanh toán, bếp hủy món, đặt bàn qua website, khách gọi khi chưa phục vụ nào vào ca.
  - Không chấm công, không có thông tin cá nhân, không mở bảng lương. Không có trong lịch ca, danh sách chấm công hay bảng lương.
- **Tài khoản riêng** (`linh.tran`, `hung.pham`…): chỉ vào **Cổng nhân viên `/nhan-vien`**, gồm chấm công khuôn mặt, ca làm, lịch sử chấm công, phiếu lương, hồ sơ.
  - Thu ngân có thêm **Chấm công nhân viên** (sửa tay, nhập Excel) và **Bảng lương**, chuyển khỏi máy quầy dùng chung.
  - Đường cũ `/thu-ngan/cham-cong` và `/thu-ngan/bang-luong` tự chuyển về chỗ mới.
- Quản lý chọn loại tài khoản ở **Tài khoản → Thêm / Sửa**: với vai trò Thu ngân hoặc Bếp có thêm lựa chọn "Tài khoản riêng / Màn hình chung". Đổi loại thì người đang đăng nhập bị đăng xuất ngay.
- Gõ nhầm sang khu khác thì bị đưa về khu của mình.

### 2. Chấm công chặt hơn (chống chấm công hộ bằng điện thoại)
- Ngưỡng khuôn mặt riêng cho **thu ngân / bếp: 0,3** (phục vụ giữ ngưỡng cũ). Chỉnh ở **Cài đặt → Chấm công**, khoảng 0,2–0,6.
- Bước kiểm tra người sống đổi thành **lệnh ngẫu nhiên**: quay sang trái hoặc phải (chọn ngẫu nhiên) và nhắm mắt khoảng 1 giây, thứ tự cũng ngẫu nhiên. Mỗi lệnh có 12 giây, quá giờ thì đổi bộ lệnh mới.
- Giới hạn: kiểm tra chạy trên trình duyệt, nên chặn được người giơ ảnh / video trước camera, nhưng không chặn được người sửa mã trang.

### 3. Phục vụ: khóa theo chấm công
- Chưa vào ca hoặc đã tan ca thì **chỉ xem**: không mở / đóng / chuyển / ghép bàn, không gọi món, không nhận yêu cầu, không xác nhận đơn, không có thông báo và âm báo.
- Máy chủ chặn (`WaiterGuard`, lỗi 409), giao diện cũng báo ngay khi bấm.
- Đầu màn hình hiện dải **"Chưa vào ca"** kèm nút **Chấm công**. Đăng nhập lúc đang có ca mà chưa chấm thì app tự mở trang chấm công.
- Thêm tab **Của tôi** (`/phuc-vu/toi`): chấm công / tan ca, lịch làm, lịch sử, phiếu lương, hồ sơ. Có chấm đỏ khi đang có ca mà chưa chấm.
- Không phục vụ nào vào ca thì yêu cầu của khách và đơn chờ xác nhận được báo về **quầy thu ngân**.
- Muốn ở nhà không vào ca được: nhập IP WiFi quán ở **Cài đặt → Chấm công → Mạng của quán**. Để trống là không kiểm tra mạng.

### 4. Quản lý bài viết có tác dụng trên website
- Bài **đã xuất bản** hiện trên website khách. Bài nháp hoặc đã ẩn thì không hiện.
  - Trang chủ có mục **"Tin tức & Ưu đãi"**: 3 bài mới nhất, chưa có bài thì mục tự ẩn.
  - `/tin-tuc`: mọi bài đã xuất bản, lọc theo Ưu đãi / Sự kiện / Tin tức.
  - `/tin-tuc/:slug`: đọc một bài, cuối bài có nút Đặt bàn và bài khác.
  - Menu và chân trang có thêm mục "Tin tức".
- Quản lý **ẩn bài** thì bài biến mất ngay, link cũ báo "Bài viết đã được gỡ".
- API công khai: `GET /api/public/posts?category=&limit=`, `GET /api/public/posts/{slug}`.

### Cơ sở dữ liệu
- `V30__tai_khoan_man_hinh_chung.sql`: cột `users.shared_screen`, cài đặt `attendance.face_threshold_counter` = 0,3.
- `db/dev/V30_1__tai_khoan_man_hinh_chung_mau.sql`: hai tài khoản `khu.thu.ngan`, `khu.bep`.
- Không cần xóa `rms_db`. Lần khởi động backend tiếp theo Flyway sẽ tự chạy hai file này.

## Cách test nhanh (mở nhiều trình duyệt / cửa sổ ẩn danh, mỗi cửa sổ một tài khoản)

1. **Phân quyền:**
   - Đăng nhập `khu.thu.ngan` thì vào POS. Gõ `/nhan-vien` thì bị đưa về `/thu-ngan`.
   - Đăng nhập `linh.tran` thì vào Cổng nhân viên. Gõ `/thu-ngan` thì bị đưa về `/nhan-vien`.
   - Menu ☰ của quầy không còn Chấm công / Bảng lương.
2. **Khách gọi hỗ trợ khi chưa ai vào ca:** mở trang QR của một bàn, bấm "Gọi nhân viên". Phục vụ (`nam.hoang`) không có thông báo, quầy (`khu.thu.ngan`) có.
3. **Phục vụ chưa vào ca:** `nam.hoang` bấm một bàn → Mở bàn thì bị báo "chưa vào ca". Có dải "Chưa vào ca" và nút Chấm công.
4. **Phục vụ vào ca** (cần camera; điện thoại phải mở trang bằng HTTPS):
   - Tab **Của tôi** → đăng ký khuôn mặt. Quản lý duyệt ở **Nhân viên → Khuôn mặt**.
   - Quản lý xếp ca cho `nam.hoang` đúng giờ hiện tại.
   - Quay lại tab **Của tôi** → Chấm công. Làm theo lệnh (trái/phải + nhắm mắt). Sau đó mở bàn, nhận yêu cầu được, và có thông báo khi khách gọi.
5. **Quản lý đổi sơ đồ bàn:** quản lý kéo một bàn ở Sơ đồ bàn. Phục vụ đang mở app hiện ngay "Quản lý vừa thay đổi sơ đồ".
6. **Gọi món:** khách gửi món qua QR → phục vụ đã vào ca thấy ở tab Yêu cầu → Xác nhận → món hiện trên màn `khu.bep`.
7. **Đặt bàn trên website:** khách đặt ở `/dat-ban`. `khu.thu.ngan` và quản lý nhận thông báo, `linh.tran` thì không.
8. **Bài viết:** quản lý thêm bài, chọn **Xuất bản** → trang chủ (mục Tin tức & Ưu đãi) và `/tin-tuc` có bài. Ẩn bài thì bài biến mất.
9. **Ngưỡng thu ngân:** `linh.tran` chấm công trong Cổng nhân viên (cần đăng ký khuôn mặt và có ca). Ngưỡng hiện ở Cài đặt → Chấm công.

## Kiểm thử đã chạy (CSDL `rms_test` sạch)

- **API tự động** (`node tests/run-all.mjs`): **793 / 796** bước đạt.
  - Đã cập nhật các bộ 01, 02–05, 07, 09, 12, 13, 16, 17.
  - Bộ 13 viết lại phần khóa phục vụ, thêm bước thử ngưỡng 0,3. Bộ 09 thêm 7 bước cho Tin tức trên website.
- **3 bước trượt ở bộ 15 (lá thư bếp trưởng trên website) là lỗi có sẵn, không do đợt này:**
  - Chạy toàn bộ trên code trước đợt này (commit `b5c18d8`) cũng trượt đúng 3 bước đó.
  - Chạy riêng bộ 15 thì đạt 77/77. Lỗi chỉ xuất hiện khi chạy chung sau các bộ khác.
  - Cần người phụ trách website xem lại.
- **Bấm thử bằng Chrome tự động** (Playwright): đi qua mọi trang của 7 loại tài khoản và website khách, cùng các luồng ở mục "Cách test nhanh". Không có lỗi JavaScript hay lỗi máy chủ.

## Chưa xong / cần biết

- **Chưa thử quét mặt bằng camera thật** (lệnh nhắm mắt, quay trái/phải). Kiểm thử tự động giả lập phần chấm công trong CSDL.
- Bảng **Bảng lương** trên điện thoại hẹp bị cắt cột bên phải, phải vuốt ngang mới thấy hết.
- Bài viết mẫu chưa có ảnh bìa nên website hiện khung trống. Quản lý chọn ảnh bìa thì sẽ có ảnh.
- Đặc tả Word (`DacTa_UC_DatMon_Bep_ThuNgan.docx`, `CodeUC_QLNH.docx`) **chưa cập nhật** theo đợt này.

---

# Giao diện Quản lý + Kho: màu chàm, bo góc nhỏ (08/12/2026, nhánh `ui/quan-ly-mau-cham`)

Kế hoạch và các quyết định: `docs/ke-hoach/2026-12-08-quan-ly-mau-cham.md`.

## Đã làm
- **Màu và bo góc chỉ cho Quản lý + Kho.**
  - `AppShell` gắn `data-shell="noi-bo"` lên thẻ `<html>` khi mở; rời khu thì gỡ.
  - `styles/tokens.css` có thêm hai khối ghi đè (sáng và tối): nền `#eef1f6`, màu chính chàm `#24347a`, cam nghệ, xanh ngọc, đỏ chỉ cho lỗi. Bo góc khung 8px, ô 6px.
  - Thu ngân, Bếp, Phục vụ, Cổng nhân viên và website khách **giữ nguyên màu cũ**. Đã kiểm tra: `linh.tran` không có `data-shell`.
  - `tailwind.config.ts`: `rounded-card` / `rounded-item` / `rounded-control` nay đọc biến `--radius-*`. Ở các khu khác giá trị không đổi (24/16/12px).
- **Menu trái kiểu Gọn** (`Sidebar.tsx`):
  - Rê chuột chỉ hiện nền xám nhạt; mục đang chọn mới có màu chàm.
  - Dòng thấp hơn, biểu tượng 18px.
  - Huy hiệu số đếm màu xám, riêng việc gấp màu đỏ.
- **Tổng quan Quản lý, làm lại theo cách thể hiện của bản mẫu v3** (`features/dashboard/OverviewBlocks.tsx`, `NeedsAttention.tsx`, `LineChart.tsx`):
  - **Dải số liệu liền 5 ô:** Doanh thu, Hóa đơn đã thu, Bình quân / đơn, Khách, **Món bị hủy** (lấy theo kỳ đang lọc). Câu so sánh đầy đủ hiện khi rê chuột.
  - **Doanh thu theo giờ / theo ngày:** đường có tô nền và nhãn tại điểm mới nhất (xem Hôm nay thì đường dừng ở giờ hiện tại). Bên dưới là **dải giờ đông khách** (ô đậm nhạt, chọn Số đơn / Số khách), thay cho khung cột cũ.
  - **Cột phải:** "Cần xem" (danh sách: kỳ lương hết hạn chưa chốt, lịch đặt chờ xác nhận, ảnh khuôn mặt chờ duyệt, lịch đặt hôm nay) chồng lên **"Kho sắp hết"** (thanh theo mức còn, phiếu chờ nhận, nợ nhà cung cấp). Biểu đồ giãn theo cột phải nên không hở khoảng trắng.
  - **Hàng dưới:** bảng **Món bán nhiều nhất** (hạng, phần, doanh thu, cột "so kỳ trước"), thay luôn khung "Món đang lên / xuống". Bên cạnh là **Doanh thu theo nhóm món** (thanh ngang) và các ô **Thanh toán**.
  - Giữ nút "So sánh kỳ trước" (tắt mặc định), bộ lọc kỳ và font hiện tại của app.
  - **Cột nhỏ 7 ngày** trong cả 5 ô số liệu (ngày cuối tô đậm, nhãn T2…CN, rê chuột xem số từng ngày).
    - Backend: `GET /api/dashboard/overview` thêm `days` gồm 7 ngày liền, kết thúc ở ngày cuối của kỳ đang xem. Mỗi ngày có doanh thu, số hóa đơn, bình quân, số khách, số món bị hủy (`SalesDashboardService.days`). Không đổi CSDL.
    - CSDL dev hiện không có hóa đơn trong 7 ngày gần nhất nên các cột đang thấp đều. Hình đã được kiểm tra bằng số giả chèn trong trình duyệt khi chụp.
  - Không làm tờ lịch bên trái của v3.
- **Tổng quan Kho:** cột "Xuất" đổi sang màu cam nghệ để khác cột "Nhập".

- **Lịch đặt bàn (Quản lý), sửa theo đánh giá Impeccable 24/40:**
  - **Đầu trang:** dải số liệu liền gồm Lịch hôm nay · Khách hôm nay · Chờ xác nhận · **Quá hạn** (chỉ hiện khi có). Bấm ô nào thì danh sách lọc theo ô đó. Bỏ nút "Lịch hôm nay".
  - **Chờ xác nhận** nay chỉ đếm lịch từ hôm nay. Lịch đã qua ngày mà vẫn chờ là **Quá hạn**, có nhãn đỏ (`GET /api/reservations/summary` thêm `overdue`). Cần xem ở Tổng quan có thêm mục "Lịch đặt quá hạn chưa đóng".
  - **Danh sách:** mặc định là lịch **sắp tới**, chia nhóm theo ngày ("Hôm nay · T3 08/12 · 3 lịch · 14 khách"), sớm trước. Nút **Đã qua** xem lịch cũ, mới nhất trước (`GET /api/reservations` thêm `scope=all|upcoming|past`, mặc định `all` như cũ). Lọc một ngày thì xếp sớm trước.
  - **Bỏ cột "Thao tác / Xem chi tiết".** Có thể bấm cả dòng. Mũi tên › cuối dòng chuyển màu chàm khi rê chuột. Tên khách là nút thật (Tab + Enter, máy đọc màn hình đọc "Xem lịch đặt của …").
  - **Giờ in đậm đứng đầu dòng.** Mã đặt xuống dòng phụ cạnh số điện thoại. "Chưa xếp bàn" màu cam. "Đã hủy" / "Không đến" nay màu xám.
  - **Đổi chữ:** bỏ "Cần gọi lại cho khách". Mô tả mới: "Thu ngân gọi xác nhận với khách; quản lý xem và sửa khi cần". Quyền sửa của quản lý giữ nguyên.
  - **Hủy lịch / Khách không đến:** hỏi lại trước khi đổi, vì đổi xong không quay lại được.
  - Sửa lỗi giờ lệch 7 tiếng khi lấy giờ từ chuỗi ISO (đổi sang giờ máy trước).

## Kiểm tra
- `tsc` đạt.
- `eslint` không có lỗi (còn 4 cảnh báo fast-refresh có sẵn từ trước).
- Đã chụp 1440×900 bằng Playwright: Quản lý (sáng, tối, bật so sánh, kỳ 30 ngày), Kho (`thao.bui`).

## Chưa làm
- Bố trí bên trong từng trang. Thứ tự: Lịch đặt bàn → Ca làm → Thực đơn → Sơ đồ bàn → Xem số liệu → Cấu hình.
- Một số chỗ còn ghi cứng bo góc lớn (`rounded-[12px]`…) trong trang Ca làm, Cấu hình, Khuôn mặt và vài thành phần dùng chung: sửa dần theo từng trang.
- Đặc tả Word chưa cập nhật.

### Trang Ca làm (08/12/2026, tối, nhánh `ui/quan-ly-mau-cham`, chưa commit)
Impeccable chấm **22/40**, chủ dự án duyệt hướng sửa; bản chấm lưu trong `.impeccable/critique/`.
- **Luật thiếu người tính theo giờ** (chủ dự án chốt): mỗi ca phải có phục vụ, bếp và thu ngân. Một bộ phận chỉ bị coi là thiếu khi có đoạn giờ trong ca không ai thuộc bộ phận đó có mặt, tính cả người ở ca khác cùng ngày và ca qua đêm hôm trước.
  - Ví dụ: Ca gãy 10–14 không báo thiếu thu ngân nếu Ca sáng đã có.
  - Hở một đoạn thì nhãn ghi giờ ("Thiếu bếp 14–17").
  - Logic ở `features/management/shiftCoverage.ts`, chỉ chạy ở giao diện.
  - Trang lấy thêm phân công của ngày trước thứ Hai.
- **Màu đỏ chỉ khi gấp:**
  - Đỏ cho hôm nay và ngày mai, hoặc ô đã có người mà vẫn thiếu bộ phận.
  - Ô trống xa hơn ghi xám "Chưa xếp người".
  - Hàng dưới thanh công cụ có dòng tổng "Còn n ca thiếu người · m ca trong hôm nay và ngày mai", đủ người thì "Đã đủ người các ngày còn lại".
  - Lọc theo bộ phận thì ô chỉ báo bộ phận đó.
- **Hủy phân công:**
  - Nút × tới được bằng phím Tab, vùng bấm 24px.
  - Thông báo có nút **Hoàn tác** (xếp lại đúng ca, ngày, khu).
- **Hộp phân công:**
  - Chọn ca trước rồi mới chọn người.
  - Danh sách người chia nhóm theo bộ phận; mở từ ô đang thiếu thì bộ phận đó lên đầu, ghi "(đang thiếu)".
  - Cạnh tên ghi số ca trong tuần và "đã có Ca …"; người trùng giờ bị làm mờ.
  - `SelectInput` dùng chung có thêm tùy chọn `group` (optgroup).
- **Chủ nhật mở thẳng tuần sau.**
- **Giao diện:**
  - Bỏ màu ghi cứng; chấm bộ phận theo bảng màu biểu đồ, Bếp không còn đỏ.
  - Bỏ vạch màu bên trái khung tên, thay bằng chấm màu đầu tên.
  - Kiểu "Theo nhân viên": ô ca nền nhạt, chữ đậm, chấm màu (trước là chữ trắng trên nền màu, thiếu tương phản).
  - Ngày đã qua nhạt bằng màu chữ, không làm mờ cả ô.
  - Bảng màu chọn cho ca đổi sang tông chàm, có tên màu; ca cũ giữ màu đã lưu.
  - Bo góc theo biến chung; bỏ tiêu đề cột viết hoa.
- **Kiểm tra:** `tsc` đạt, `eslint` 0 lỗi; chụp Playwright sáng/tối với dữ liệu giả chỉ trong trình duyệt. Hủy bằng bàn phím + Hoàn tác đã thử trên một lượt tạo tạm rồi xóa.
- **Chưa làm** (đề xuất, chờ duyệt):
  - "Chép tuần trước" (cần API mới);
  - lời giải thích ca qua đêm và mô tả hộp phân công cho đời thường hơn;
  - hộp xóa ca đang có phân công vẫn hiện nút "Xóa";
  - tiêu đề viết hoa ở bảng dùng chung `Th`.
- **Đặc tả Word:** cần ghi luật thiếu người theo giờ, Hoàn tác, mở tuần sau vào Chủ nhật.

#### Ca làm: đợt 2, 6 đề xuất chủ dự án duyệt (08/12/2026, tối)
- **Chép tuần trước:**
  - Nút "Chép tuần trước" có hộp xác nhận ghi số lượt và tuần nguồn → tuần nhận.
  - API mới `POST /api/shift-assignments/copy-week {weekStart}` (`ShiftService.copyWeek`): chép cùng thứ, cùng ca, cùng khu của phục vụ, chỉ vào các ngày từ hôm nay.
  - Bỏ qua kèm lý do khi: người đã khóa hoặc đã nghỉ, ca đã có sẵn, trùng giờ. Tuần đã qua → 409.
  - Có ghi nhật ký "Chép phân công tuần trước".
  - Bộ test 10 thêm 8 bước (42/42 đạt).
- **Câu chữ đời thường:**
  - "Ca qua đêm: nhập giờ kết thúc nhỏ hơn giờ bắt đầu, ví dụ 22:00 – 06:00."
  - Mô tả hộp phân công đổi thành "Không xếp được nếu người đó đã có ca trùng giờ…".
  - Cột "Số lần đã xếp".
- **Xóa ca đang có phân công:** chỉ báo lý do (lượt các ngày đã qua phải giữ để tính lương) và nút "Đóng".
- **Tiêu đề bảng dùng chung (`Th` trong `PageParts.tsx`):** bỏ viết hoa và giãn chữ, chuyển sang chữ thường in đậm. Mọi bảng trong app đổi theo. Còn khoảng 19 chỗ viết hoa tự viết ở các trang khác, chưa đụng.
- **Tên khu của phục vụ** xuống dòng thứ hai, không bị cắt.
- **Bỏ dòng mô tả** dưới tiêu đề trang Ca làm.
- **Test API toàn bộ** (`rms_test` làm mới, backend riêng cổng 8081, chạy lúc 22 giờ): 671/689 đạt. 18 bước hỏng không liên quan đợt này:
  - "Nhà hàng hiện ngoài giờ phục vụ" (chạy sau giờ mở cửa);
  - thiếu ảnh mẫu vì `uploads-test` bị xóa tay thay vì chạy `dev.ps1`;
  - một bước đếm chấm công phụ thuộc ngày.
  - Nên chạy lại bằng `dev.ps1 -ResetTest` trong giờ mở cửa trước khi commit.

#### Dò lỗi kỹ thuật khu Quản lý (09/12/2026, rms_test)
- `/impeccable audit` 28 trang × 1440 / 1024 / tối: 15/20, không tràn ngang, không lỗi JavaScript.
- Sửa: màu chữ cảnh báo khu nội bộ đậm hơn (`--warning` #9a5410, đạt 4,95:1); số phút bàn trễ trên sơ đồ theo màu đỏ của giao diện sáng/tối; nút "Hủy" hóa đơn ở Xem số liệu không còn mờ.
- Test API (rms_test reset sạch, chạy trong giờ mở cửa): 937 bước đạt, 0 không đạt (20 bộ).
- Đặc tả: viết lại mục 6.4 (chức năng Quản lý) trong `docs/dac-ta/CodeUC_QLNH.docx` theo menu hiện tại.

#### Quét nhanh các trang còn lại của Quản lý (09/12/2026)
- **Lịch đặt bàn: Quản lý chỉ xem.** Hộp chi tiết chỉ còn nút "Đóng" và dòng "Thu ngân xác nhận, xếp bàn và đổi lịch cho khách tại quầy"; bỏ hộp sửa lịch (`ReservationModals.tsx`), bỏ hàm gọi sửa / đổi trạng thái (`api/reservations.ts`). Máy chủ gỡ `PUT /api/reservations/{id}` và `PATCH /api/reservations/{id}/status` (thu ngân vẫn dùng `/api/thu-ngan/reservations`); thêm 2 bước test trong `tests/api/17-dat-ban-thu-ngan.mjs`. Sửa chữ mô tả trang và chữ "để quản lý gọi lại cho khách" ở Form đặt bàn.
- **Tiêu đề trang không còn bị cắt ở 1024px** (`PageHeader`, `SubPageHeader`): khung chữ tối thiểu ~24rem, hẹp hơn thì nút xuống dòng; tiêu đề dài xuống tối đa 2 dòng. Áp cho mọi trang dùng chung (cả Kho).
- **Duyệt kiểm kê (chi tiết, dùng chung với Kho):** dưới 1280px "Thông tin phiếu" và "Lịch sử" xếp dọc, 4 ô số thành 2×2; thông tin trong khung chia 3 cột theo độ rộng khung.
- **Tài khoản / Nhật ký:** tên và vai trò giữ trên 1 dòng (bảng cuộn ngang ở 1024px thay vì rớt chữ 3–4 dòng).
- **Chatbot:** ô số "Mức tự do khi trả lời (0–1)" thay bằng 3 mức "Cách trợ lý diễn đạt": Bám sát (0,2) / Vừa – nên dùng (0,4) / Thoải mái (0,7); giá trị cũ không trùng mức hiện "Đang đặt riêng". "Tone giọng" → "Giọng điệu".
- **Nhãn in hoa → chữ thường:** loại thông báo ("Đặt bàn", "Tồn kho"…), nhãn "Xem trước khung chat" / "Xem trước form của khách" (lớp `.overline`).
- **Bo góc số cứng → biến dùng chung:** Tài khoản (menu), Khuôn mặt (ảnh phóng to), Thông báo (khung chờ), Form đặt bàn (2), Chatbot (3, giữ dáng bóng chat).
- **Bài viết theo mẫu chung (chủ dự án chọn):** danh sách bấm cả dòng mở trang sửa, bên phải chỉ còn "Sửa" + menu ⋯ (Xuất bản / Ẩn bài viết, Xóa bài viết đỏ cuối) như Thực đơn; trang Thêm/Sửa bài viết và Tạo/Sửa tài khoản bỏ nút chữ "Về danh sách", dùng ô tiêu đề chung `SubPageHeader` với nút viền "← Quay lại".
- Lỗi của Kho chỉ ghi lại ở `docs/ke-hoach/2026-12-08-quan-ly-mau-cham.md` (Phiên 8) cho đợt Kho.

#### Trang Cấu hình của Quản lý (09/12/2026)
- **Đánh giá Impeccable:** 25/40, bản lưu `.impeccable/critique/2026-12-08T19-02-37Z__frontend-src-pages-settingspage-tsx.md`. Chủ dự án duyệt: cột trái thành tab ngang ở màn hẹp, bắt gõ chữ khi phục hồi, ô giờ 24h riêng, cả 4 nhóm việc thêm.
- **Bố cục** (`SettingsPage.tsx`):
  - từ 1280px giữ cột trái chia nhóm; hẹp hơn thì thành hàng tab ngang ở trên (không icon, "Sao lưu & phục hồi" rút thành "Sao lưu", bỏ lối tắt Nhật ký vì menu chính đã có). Ở 1024px hàng tab vừa khít (696/696px);
  - bề ngang cố định 1180px cho mọi mục, đổi sang Website không còn nhảy;
  - ô tìm: Enter mở mục đầu tiên khớp, Esc hoặc nút X xóa chữ;
  - tên nhóm ở cột trái bỏ chữ in hoa giãn cách.
- **Dòng cài đặt dùng chung** (`SettingsParts.tsx`): khung hẹp dưới 600px thì tên ở trên, ô nhập ở dưới (container query), hết lỗi "Tên pháp nhân" mỗi chữ một dòng. Bo góc dùng `--radius-card`. Thanh Lưu thành thẻ đủ viền, bo 4 góc, dính cách đáy màn 12px, không còn thành nửa cái thẻ ở trang ngắn.
- **Ô giờ 24h** (`Form.tsx`, `TimeInput`): mọi `TextInput type="time"` giờ hiện kiểu "22:00" ở mọi máy (trước theo ngôn ngữ máy, có máy ra "10:00 PM" và bị cắt chữ). Gõ "9" → 09:00, "2215" → 22:15; có `step` thì làm tròn theo bước. Ảnh hưởng thêm: Ca làm, Thêm set (giờ bán), Chấm công của thu ngân, Đặt bàn ở quầy.
- **Sao lưu:**
  - phục hồi phải gõ "PHỤC HỒI" thì nút mới bấm được (quy tắc 5); xóa bản sao lưu giữ như cũ;
  - bản an toàn tự tạo trước khi phục hồi (tên có `truoc-phuc-hoi`) có nhãn "Trước khi phục hồi"; thông báo sau khi phục hồi chỉ tới nhãn này;
  - thanh Lưu nằm ngay dưới khung "Sao lưu tự động" (trước nằm dưới bảng bản sao lưu dù chỉ lưu lịch);
  - bảng hẹp lại (tối thiểu 420px): ở 1024px thấy đủ nút Tải xuống và "⋯".
- **Chữ dễ hiểu:**
  - Chấm công: "Mạng wifi của quán", nút "Thêm mạng đang dùng", bỏ "IP / modem" trong mô tả; độ chặt nhận khuôn mặt thành 3 mức Dễ / Vừa (nên dùng) / Chặt (phục vụ 0,5 / 0,4 / 0,3; thu ngân, bếp 0,4 / 0,3 / 0,2). Ngưỡng cũ không trùng mức nào thì hiện thêm "Đang đặt riêng (…)". Máy chủ không đổi;
  - Gọi món tại bàn: "0 = không tự đóng" thành công tắc "Tự đóng bàn chưa gọi món" + dòng "Đóng sau … phút" (máy chủ vẫn nhận 0 = tắt);
  - bỏ ghi chú "ảnh mẫu… của giao diện cũ" ở Thông tin và Website; mục gập cuối tab Website đổi tên "Các mục website hiện không hiển thị" (vẫn giữ dữ liệu).
- **Một cách lưu rõ ràng:** khung "Thực đơn trên website" ghi "Bật hay tắt công tắc là lưu ngay, không cần bấm Lưu"; lưới món 2 cột chỉ khi khung rộng từ 760px (ở 1024px một cột, hết mất tên món).
- **Việc nhỏ:** Thanh toán bỏ khối "Đang dùng trên hóa đơn" lặp 3 ô, nút "Bỏ tài khoản" sang khung riêng "Ngừng nhận chuyển khoản"; ô Tải logo không cắt chữ.
- **Kiểm tra:** tsc (`tsconfig.app.json`) sạch, eslint chỉ còn cảnh báo cũ; ảnh chụp 1024 / 1280 / 1440 mọi mục; nút Phục hồi mờ trước khi gõ, sáng sau khi gõ (không bấm); ô giờ "9" → 09:00. Không bấm Lưu nào trên `rms_db`.
- **Chưa làm (để ngỏ):** tên "Cấu hình" (cột trái) khác "Cấu hình hệ thống" (đường dẫn); ô mạng vẫn hiện con số IP (là dữ liệu thật của ô); khoảng "(1–60)" có lúc xuống dòng giữa chừng.

#### Trang Xem số liệu của Quản lý (09/12/2026)
- **Đánh giá Impeccable:** 23/40, bản lưu `.impeccable/critique/2026-12-08T18-15-00Z__frontend-src-pages-managerreportspage-tsx.md`. Chủ dự án duyệt: chặn ngày + nút nhanh, giữ nút Hủy nhưng làm nhẹ, cả 4 phần việc.
- **Khoảng ngày** (`ManagerReportsPage.tsx`, `RangeBar`):
  - dùng chung cho mọi tab, nên chuyển tab không mất lựa chọn;
  - nút nhanh Hôm nay / 7 ngày / Tháng này; mặc định vẫn 7 ngày;
  - ghi "Tối đa 31 ngày" (Hóa đơn) và "Tối đa 62 ngày" (Món hủy, Chấm công) theo giới hạn máy chủ. Đổi một đầu mà vượt giới hạn thì đầu kia tự đi theo; chuyển sang tab có giới hạn ngắn hơn thì "Từ ngày" tự dời lên;
  - máy chủ từ chối bộ lọc thì khung báo đúng lý do, không còn ghi "Kiểm tra kết nối";
  - Phiếu mua và Phiếu xuất trước mặc định 30 ngày, nay theo khoảng chung (7 ngày).
- **Hóa đơn, Chấm công:** chia trang 20 dòng ngay trên trình duyệt (API vẫn trả cả danh sách). Ô ngày giờ, bàn · đơn, thu ngân không còn xuống dòng.
- **Bảng Hóa đơn theo bề rộng màn:**
  - từ 1536px đủ 9 cột;
  - 1280–1535px: "Lập lúc" thành dòng phụ dưới "Thu lúc";
  - dưới 1280px: gộp thêm bàn · đơn vào cột Mã, thu ngân vào cột Hình thức; nút chỉ còn biểu tượng. Ở 1024px bảng vừa khung, không cuộn ngang.
- **Nút Hủy hóa đơn:** vẫn ở mỗi dòng, mờ khi để yên (máy có chuột), rõ khi rê vào dòng hoặc đi tới bằng bàn phím. Trình đọc màn hình đọc "Hủy hóa đơn HD…".
- **Phiếu xuất:** bỏ nút "Xem"; bấm cả dòng để mở phiếu, giống Lịch đặt bàn (`rowLink`). Mã phiếu là nút cho người dùng bàn phím.
- **Dòng tổng:**
  - con số chính to và đậm hơn (16px);
  - Phiếu mua có dòng tổng "N phiếu mua · tổng · còn nợ nhà cung cấp" (không tính phiếu nháp và đã hủy). Backend: `GET /api/kho/purchase-orders` trả thêm `totalValue`, `totalDebt` (`PurchaseOrderService.PurchaseOrderPage`, cùng cách `IssuePage`). Bộ test 18 thêm 3 bước, đạt 19/19.
  - Ô trống gợi ý "Chọn khoảng ngày khác ở phía trên, ví dụ Tháng này".
- **Việc nhỏ:**
  - mô tả đầu trang còn một câu;
  - vạch ngăn giữa nhóm quầy và nhóm kho (`PageTabs` thêm tùy chọn `gapBefore`, các trang khác không đổi);
  - khung chờ tải đủ số cột;
  - màu đỏ khu nội bộ `--danger` `#c13b2b` → `#b33526` để nhãn "Hủy – hết hạn" đạt độ tương phản 4,87:1 (trước 4,28:1). Đổi chung cho mọi chữ, nút đỏ trong khu nội bộ.
- **Sửa kèm:** `DishesPage.tsx` thiếu dòng `import DISH_STATUS` (sót từ đợt Thực đơn). Trước khi sửa, bấm ngưng bán / mở bán sẽ lỗi lúc hiện thông báo.
- **Chưa làm (để ngỏ):** cột "Lương cơ bản" toàn "0 đ"; lọc và sắp xếp ở tab Hóa đơn; các bảng khác ngoài Hóa đơn ở 1024px vẫn cuộn ngang trong khung.

#### Trang Sơ đồ bàn của Quản lý (08/12/2026, khuya)
- **Đánh giá Impeccable:** 24/40, bản lưu `.impeccable/critique/2026-12-08T16-12-56Z__frontend-src-pages-tablespage-tsx.md`. Chủ dự án duyệt toàn bộ hướng sửa.
- **Một tên, một màu cho trạng thái bàn:**
  - Danh sách bàn dùng đúng tên và màu của chú thích sơ đồ: Trống / Đặt trước / Có khách / Ngưng sử dụng (`TABLE_STATUS` trong `lib/labels.ts`, ô màu `TableStatusTag`).
  - Khu vực: "Đang nhận khách" / "Tạm đóng" (trước cũng ghi "Đang phục vụ").
  - Chú thích sơ đồ "Ngừng phục vụ" → "Ngưng sử dụng" (dùng chung, đổi luôn ở màn thu ngân và phục vụ).
- **Chữ trên bàn** (`TableShape` trong `features/ordering/floorParts.tsx`, dùng chung): thu dưới 60% chỉ hiện mã bàn, không xuống dòng; số ghế xem khi bấm hoặc di chuột vào bàn. Nhãn giờ đẩy lên trên bàn, không che mã. Màn thu ngân khi thu nhỏ cũng chỉ hiện mã bàn.
- **Giờ ngồi:** `elapsed()` quá 24 giờ ghi "từ 17/11" thay vì "525h51"; `elapsedLong()` cho khung chi tiết ("1 giờ 20 phút", "từ 17/11 (21 ngày)"). Đơn mở quá một ngày tính là "Cần xử lý" trên sơ đồ Quản lý (`isStale`, `simpleOf`), khung chi tiết có lời nhắc thu ngân. Dữ liệu `rms_db` giữ nguyên.
- **Khung phải "Bàn cần để ý"** khi chưa chọn bàn: bàn cần xử lý, bàn ngồi từ 2 giờ, khách đặt trong 2 giờ tới; bấm để mở chi tiết bàn.
- **Bố cục:**
  - Khung phải chỉ đứng cạnh sơ đồ từ 1280px, màn nhỏ hơn thì xuống dưới.
  - Sơ đồ không thu dưới 50%; rộng hơn khung thì báo "kéo ngang để xem hết".
  - Nút "Thêm khu vực / Thêm bàn" chỉ hiện ở Sửa sơ đồ và Danh sách bàn.
- **Sửa sơ đồ:** cột trái dính khi cuộn và tự cuộn bên trong; thứ tự Công cụ → Đang chọn → Bàn, nên khung "Đang chọn" không còn bị thanh Lưu che.
- **Việc nhỏ:**
  - "Tầng 1 · 8 bàn" (thêm `countUnit` cho `Segmented`);
  - báo xóa "Đã xóa Tầng 2" / "Đã xóa khu vực …";
  - bỏ cột "Vị trí" trong danh sách bàn;
  - nút thu phóng tách thành `features/floorplan/ZoomControl.tsx`;
  - bo góc theo biến chung ở nút thu phóng, nút công cụ và nền sơ đồ.

#### Trang Thực đơn của Quản lý (08/12/2026, khuya)
- **Đánh giá Impeccable:** 26/40, bản lưu `.impeccable/critique/2026-12-08T15-22-15Z__frontend-src-features-dishes-menulayout-tsx.md`. Chủ dự án duyệt toàn bộ hướng sửa.
- **Trạng thái bán một kiểu cho mọi tab** (`SaleSwitch` trong `features/dishes/DishParts.tsx`):
  - nút gạt + chữ thường, bỏ nhãn màu lặp ý;
  - tắt (khách không thấy nữa) thì hỏi lại, bật lại thì làm ngay; áp cho món, set, danh mục;
  - trang sửa món dùng công tắc "Đang bán" giống trang sửa set; trang set đổi thành "Đang bán" + "Hiện trên thực đơn khách" (tắt "Đang bán" thì công tắc dưới khóa).
- **"Hết hôm nay":** API món trả thêm `soldOutToday` (bếp báo hết trong ngày, chỉ khi món đang bán). Bảng món hiện nhãn vàng; hộp "Ngừng bán" nhắc rằng qua ngày mới món tự bán lại; trang sửa món có dòng nhắc.
- **Danh sách món** xếp theo thứ tự danh mục rồi tên món (bảng chữ tiếng Việt), thay cho "mới sửa trước".
- **Danh mục:**
  - nút lên / xuống đổi thứ tự (API mới `PUT /api/dish-categories/order {ids}`, ghi nhật ký "Đổi thứ tự danh mục"); thứ tự này là thứ tự khách thấy;
  - chữ "Đang hiện / Đang ẩn"; hộp hỏi khi ẩn ghi số món sẽ ẩn theo;
  - có ô tìm, nút "⋯" (Ẩn / Hiện lại), ảnh vuông theo chủ đề (hết nền trắng cứng khi chế độ tối).
- **Set menu:**
  - lọc "Tất cả / Trên thực đơn / Chỉ trợ lý gợi ý / Ngừng bán" kèm số lượng;
  - set không có giá ghi "Không bán riêng"; ô "không có ảnh" màu xám;
  - nút "n món" to hơn (cao 28px, có viền khi dùng bàn phím); dòng chú thích dưới bảng giải thích "Chỉ trợ lý gợi ý".
- **Nhóm món:** ô tìm; nhóm chưa có món ghi "Chưa có món" thay cho số 0.
- **Câu chữ:**
  - hộp chi tiết món: "Đã bán chưa: Đã có trong hóa đơn nên không xóa được, chỉ ngừng bán";
  - khối "Dữ liệu cho AI tư vấn" → "Thành phần và dị ứng";
  - ví dụ đổi sang món bò, ô giá ghi "VD: …".
- **Thanh lưu dùng chung (`StickySaveBar`):** bên trái đã có câu chờ thì không lặp "Chưa có thay đổi để lưu" cạnh nút. Ảnh hưởng thêm các trang Kho, Cấu hình, Sơ đồ bàn có câu chờ. Trang thêm set ghi "Đặt tên và chọn món rồi bấm Thêm set".
- **Giao diện chung:**
  - tiêu đề "Thực đơn" nhỏ lại (22px);
  - bo góc ghi cứng thay bằng biến (`--radius-icon`, `--radius-menu` mới = 8px trong khu nội bộ, ngoài khu nội bộ giữ như cũ); áp cho ảnh món, menu "⋯" (`RowActions`) và dòng chọn món ở trang set;
  - một kiểu ô "không có ảnh" cho mọi tab.
- **Test:** bộ 08 thêm 9 bước (thứ tự danh mục, thiếu / trùng → 409 / 422, thu ngân 403, `soldOutToday` hôm nay / hôm qua), đạt 83/83 trên `rms_test` sạch. Bộ 12 hỏng vì chạy lúc 22:37, ngoài giờ phục vụ.
- **Đặc tả Word:** cần ghi thêm "Hết hôm nay" ở Quản lý, thứ tự danh mục, luật hỏi lại khi tắt / ẩn, lọc set.
- **Bổ sung 17 món mẫu còn thiếu trên `rms_db` (08/12/2026, khuya):**
  - Nguyên nhân: `V3_1` được sửa thêm MA040–MA056 ngày 19/11, sau khi `rms_db` đã chạy bản cũ 39 món (17/11). Lần sửa mã kiểm tra Flyway ngày 08/12 không thêm món. Vì vậy nhóm "Nước ngọt có ga" có 0 món và các set thiếu món.
  - Cách sửa: thêm bản dữ liệu mẫu mới `db/dev/V34_1__bo_sung_mon_mau_thieu.sql` (chỉ thêm khi còn thiếu). Đã thử trên `rms_test` tạo mới: không đổi gì. Trên `rms_db` (đã sao lưu ở `backend/backups/rms_db_truoc_V34_1_2026-12-08.sql`): 56 món, đủ ảnh, nhóm nước ngọt 6 món, các set có lại 7 / 5 / 7 món.
  - 3 set cũ "Chỉ trợ lý gợi ý" giữ nguyên theo ý chủ dự án.
  - **Còn mở:** dữ liệu mẫu Kho trên `rms_db` cũng thiếu tương tự (29 nguyên liệu, bản mẫu hiện tại hơn 100). Công thức của 17 món bổ sung chưa thêm vì nguyên liệu chưa có. Chủ dự án chốt: **để tới đợt sửa Kho** (khi đó thêm bản bổ sung tương tự cho nguyên liệu + công thức).
- **Ảnh món trên `rms_db` vẫn là bộ cũ (08/12/2026, khuya):**
  - Nguyên nhân: bộ ảnh nền đen mới (commit `1883f37`, 03/12: 48 ảnh món, 3 ảnh nhóm) đã thay trong `backend/database/seed-images`, nhưng `SeedImageLoader` chỉ gắn ảnh cho mục chưa có ảnh, nên 39 món của `rms_db` giữ bản chép ngày 17/11.
  - Sửa (chủ dự án chọn "tự cập nhật"): bộ nạp ghi nhớ dấu vân tay file mẫu + khóa ảnh đã chép (`dev.seed_image_versions`). File mẫu đổi mà mục vẫn dùng đúng ảnh đã chép thì tự thay và xóa ảnh cũ; Quản lý đã đổi ảnh thì không đụng. CSDL cũ: chép lại một lần, trừ mục có nhật ký "Cập nhật …".
  - Kết quả trên `rms_db` (đã sao lưu ảnh ở `backend/backups/uploads-truoc-thay-anh-2026-12-08/`): thay 72 ảnh (56 món, 9 danh mục, 3 nhóm, 4 set); khởi động lại lần hai không thay gì. `rms_test` tạo mới: gắn đủ ảnh; bộ 08 đạt 83/83, bộ 15 đạt 77/77.
  - README `backend/database/seed-images` đã ghi cách dùng mới.
