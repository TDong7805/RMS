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
- Đặc tả Word (`DacTa_UC_DatMon_Bep_ThuNgan.docx`, `CodeUC_QLNH.docx`): **đã cập nhật** (kiểm lại 17/12/2026: có Cổng nhân viên, màn hình chung).

---

# Làm mới giao diện khu nhân viên: phong cách Steakhouse (26/12/2026, chưa commit)

Thay bộ màu chàm (mục dưới) cho mọi trang nhân viên: Quản lý, Kho, Thu ngân, Bếp, Phục vụ, Cổng nhân viên, trang đăng nhập / đổi mật khẩu.
**Không đổi** website khách (`features/public-site`, `pages/khach`) và trang gọi món QR (`goi-mon`, `qr-theme.css`).

## Đã làm
- **Một bộ màu cố định** trong `styles/tokens.css` (khối `html[data-shell='noi-bo']`): nền kem ấm, chữ than, màu chính **đỏ rượu** `#8e1b22`, nhấn phụ **cam lửa** `#e2582b` (biến mới `--ember`, `--ember-text`, `--ember-soft`). Có bản tối nền than. Đã đo tương phản: chữ thường đều ≥ 4,95:1.
- **Bỏ chức năng chọn bộ màu** (Cấu hình → Giao diện, 6 bộ màu, làm dở chưa commit): xóa `lib/palettes.ts`, `api/appearance.ts`, `features/management/AppearanceSettings.tsx`, `auth/AppearanceController.java`. **Giữ file V46** vì `rms_db` đã chạy; **V47** xóa dòng cài đặt `ui.color_theme`.
- **Thanh nền than** (biến `--bar-*`): menu trái Quản lý / Kho; thanh trên Thu ngân, Phục vụ, Cổng nhân viên, Bếp có vạch cam lửa ở đáy; tab / mục đang chọn màu cam lửa. Lớp `.rm-dark-zone` đổi mọi biến màu bên trong sang tông tối, nên Sidebar không phải viết lại.
- **Chữ tiêu đề bảng hiệu** Barlow Condensed 800 viết hoa (lớp `.rm-display`, font tự lưu, có dấu tiếng Việt): tiêu đề mọi trang (`PageHeader`, `SubPageHeader`, Tổng quan, Thông báo, Cấu hình), logo, Bếp, Phục vụ, đăng nhập. Số liệu lớn dùng `.rm-display-num`.
- **Thành phần chung:** thẻ số liệu Tổng quan / Tổng quan kho có ô chính nền than (số cam lửa); `StatTile` có vạch màu trên đầu; tiêu đề cột bảng chữ hoa nhỏ; nút chính có bóng ấm; bo góc thẻ 14px, nút 10px.
- **Trang đăng nhập:** mảng phải nền than ánh lửa, tiêu đề lớn; logo RB nền đỏ rượu.
- **Bếp** (`kds-theme.css`): thanh than, thương hiệu đỏ rượu, nền kem; giữ nguyên màu trạng thái (xanh mới gọi, cam đang làm, xanh lá xong, tím gọi lại).
- Sửa câu mô tả trang Xem số liệu (còn ghi "hủy được hóa đơn đã thu" dù chức năng đã gỡ).

## Kiểm tra
- `tsc`, `npm run lint` sạch. Chụp màn hình (Playwright) Tổng quan, Thực đơn, Thêm món, Xem số liệu, Sơ đồ bàn, Nguyên liệu (Kho), Thu ngân, Cổng nhân viên, Bếp, Phục vụ (390px), đăng nhập; chế độ tối của Quản lý.

## Cần biết
- Màu ca "Chàm" trong trang Ca làm là màu dữ liệu do Quản lý chọn cho từng ca, không phải bộ màu giao diện, nên giữ.
- Kế hoạch màu chàm cũ (`docs/ke-hoach/2026-12-08-quan-ly-mau-cham.md`) chỉ còn giá trị lịch sử.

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
- Đặc tả Word: phần màu sắc chỉ là giao diện, không cần ghi. Lịch đặt "Quá hạn" đã có trong `CodeUC_QLNH.docx` (kiểm lại 17/12/2026).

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
- **Đặc tả Word:** đã ghi luật thiếu người theo giờ, Hoàn tác, mở tuần sau vào Chủ nhật (`CodeUC_QLNH.docx`, kiểm lại 17/12/2026).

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

#### Đợt Kho — Tổng quan kho (09/12/2026, rms_test)
- `WarehouseDashboardPage.tsx`: khung "Phiếu mua chờ nhận" không còn bị cắt dòng cuối ở 1440 (cao theo nội dung, khung kiểm kê giãn lấp chỗ); 4 ô số 2 ô/hàng dưới 1280px; 2 bảng dưới xếp dọc dưới 1280px (đủ cột ở 1024). Kiểm 1440 / 1024 / tối, `tsc` + `eslint` sạch.
- Thêm (chủ dự án duyệt): bảng Nhập – xuất – tồn gọn 7 cột (mã dưới tên, đủ cột ở 1024), cột Xuất chữ cam, dấu trừ "−" thống nhất, phiếu nhận hôm nay ghi "Hôm nay", hao hụt gộp 1 dòng/nguyên liệu.
- Bố cục mới theo Tổng quan Quản lý (chủ dự án duyệt): dải số liệu liền + cột nhỏ 7 ngày, biểu đồ + "Cần xem", bảng cần nhập | phiếu mua chờ nhận (danh sách gọn) + hao hụt (thanh ngang). Dùng chung `BlockHead` / `HeadLink` / `KpiCell` của `features/dashboard/OverviewBlocks.tsx`.
- Tồn âm NL004: do dữ liệu mẫu lệch ngày, không phải lỗi app (trigger chặn tồn âm); sửa bằng migration `db/dev` mới khi bổ sung dữ liệu Kho. **Đã xong 11/12/2026** bằng bộ dữ liệu mẫu 2 tháng (Phiên 23): tồn không bao giờ âm.
- Đề xuất chưa sửa + câu hỏi tồn âm: `docs/ke-hoach/2026-12-08-quan-ly-mau-cham.md` mục "Đợt Kho — Phiên 1".

#### Đợt Kho — Impeccable chấm + dò lỗi Tổng quan kho và Nguyên liệu (09/12/2026, rms_test)
- Chấm trước khi sửa: Tổng quan kho 26/40, Nguyên liệu 27/40, dò lỗi kỹ thuật 14/20 (`.impeccable/critique/`, `.impeccable/audit/`). Chủ dự án duyệt sửa hết P1–P3.
- Tổng quan kho: bớt màu cam / đỏ (công nợ, hao hụt về màu chữ; cột Xuất sang chàm nhạt; chú giải đủ tương phản); nút trong khối "Đặt mua các món đã chọn (n)"; dải số có nhãn 2 hàng "Hiện tại" / "Trong kỳ · <kỳ>"; bộ chọn kỳ cùng hàng với tab; dưới 1280px xếp Cần xem → bảng cần nhập → phiếu mua + hao hụt → biểu đồ; ô tick dễ bấm, chữ ≥12px.
- Nguyên liệu: danh sách gọn (bỏ cột Trạng thái, tồn tối thiểu dòng phụ, Nhóm từ 1280px) đủ cột ở 1024; bỏ "Xem chi tiết" con mắt, nút Sửa mờ tới khi rê chuột; chi tiết bỏ thông tin lặp, đổi chữ khó hiểu ("Chứng từ", "Quy ra kg", "Liên kết"), thẻ kho có báo lỗi + tồn âm tô đỏ, lỗi mạng không còn báo "Không tìm thấy"; form thêm / sửa chung khung, Enter để lưu.
- Dùng chung: `Field` gắn gợi ý / lỗi vào ô nhập (`aria-describedby`), `RowActions` thêm `quiet`, `rowLink` thêm class `group`.
- Kiểm 1440 / 1024 / tối 5 màn: 0 tràn, 0 lỗi tương phản, bộ dò 0, không lỗi chạy trang; `tsc` sạch.
- Còn treo (chưa sửa, có hẹn chỗ làm): nhãn "Nhận một phần" (trang Phiếu mua); `Segmented` đọc nhầm là tab + bo 9px, chữ 10px dải số Quản lý, cột nhỏ mờ ở giao diện tối (vòng dò lỗi tổng); form Món ăn chia cột từ 1024 + nút Sửa mờ cho Món ăn (đợt sửa lại Quản lý). Chi tiết: `docs/ke-hoach/2026-12-08-quan-ly-mau-cham.md` mục "Đợt Kho — Phiên 2".
- Trang tiếp theo: Nhà cung cấp (xong, xem mục dưới).

#### Đợt Kho — Nhà cung cấp: Impeccable chấm + dò lỗi rồi sửa (09/12/2026, rms_test)
- Chấm trước khi sửa: 25/40, dò lỗi kỹ thuật 13/20 (`.impeccable/critique/`, `.impeccable/audit/`). Chủ dự án duyệt sửa hết P1–P3, để lại 2 lỗi dùng chung toàn app.
- Danh sách theo mẫu Nguyên liệu: tên là link, bỏ "Xem chi tiết" con mắt, nút Sửa mờ; bỏ cột Trạng thái (nhãn xám "Ngừng hoạt động" cạnh tên), Người liên hệ từ 1280px, "NL đang cung cấp" → "Số nguyên liệu"; đổi lọc không tải 2 lần.
- Chi tiết: bảng nguyên liệu gọn đủ cột ở 1024 (bỏ cột Quy cách / Trạng thái, quy cách thành dòng phụ khi khác đơn vị kho, "như giá nhập" khi giá trùng, Áp dụng từ từ 1280px, "Sửa giá" mờ); 2 ô số chuyển lên cột phải trên Lịch sử trạng thái (hết thừa trắng), ghi chú ô số đúng nội dung; "Xóa nhà cung cấp (đã có phiếu mua)" hiện mờ trong menu; không tìm thấy (404) tách khỏi lỗi mạng; bỏ chữ "NL", "liên kết".
- Form thêm / sửa: 2 cột như form Nguyên liệu (Thông tin liên hệ | Thanh toán và ghi chú 300px), bảng nguyên liệu trải ngang đủ cột ở 1024; Enter để lưu; báo lỗi thì con trỏ nhảy tới ô lỗi đầu, lỗi từng dòng gắn vào ô và được đọc; các ô trong dòng thẳng hàng khi có lỗi; trang sửa id sai báo "Không tìm thấy".
- Dùng chung: `Modal` trả con trỏ về chỗ đã mở hộp, hộp có ô nhập thì con trỏ vào ô đầu; `RowActions` chạy việc trong menu "…" sau khi menu trả con trỏ về nút "…" (đóng hộp Lịch sử giá → con trỏ về đúng nút).
- Kiểm 1440 / 1024 / tối 4 màn: 0 tràn, mọi bảng vừa khung ở 1024 và 1280, 0 lỗi tương phản, bộ dò 0, không lỗi chạy trang; `tsc` + eslint sạch.
- Nút Sửa / Sửa giá trên dòng: có khung viền như các trang khác, nhạt tới khi rê chuột vào dòng (áp cho Nguyên liệu + Nhà cung cấp).
- Còn treo: viền ô nhập 1.56:1 và vòng sáng Tab của nút màu xanh mặc định (`Button.tsx` L36) — vòng sửa lỗi toàn app, làm ngay sau khi Kho xong trang Thông báo.
- Trang tiếp theo: Phiếu mua.

#### Dò lại toàn bộ Quản lý + Kho (10/12/2026, rms_test)
- **Chữ dưới logo:** khu Quản lý ghi "Quản lý nhà hàng" (trước là "Restaurant Manager"); trang đăng nhập ghi "Hệ thống quản lý nhà hàng".
- **Trang "không tìm thấy"** (gõ sai đường dẫn ở Quản lý / Kho / Thu ngân): báo "Đường dẫn có thể đã đổi hoặc bị gõ sai", nút "Về Tổng quan" (Thu ngân: "Về sơ đồ bàn"). Trước đây ghi nhầm "Chức năng đang được xây dựng… breadcrumb… Về Dashboard".
- **Vùng thông báo nổi:** nhãn cho máy đọc màn hình là "Thông báo" (trước là "Notifications").
- **Tương phản:** dòng nhãn ô Thanh toán ở Tổng quan dùng chữ phụ (trước 4,1:1), chữ cuối dính với % nên không rớt xuống dòng một mình; màu "Đặt trước" trên sơ đồ bàn đậm hơn (#7c3aed, chữ trắng 5,7:1) — dùng chung với Thu ngân.
- **Chatbot:** nút × xóa gợi ý 24×24; bỏ chữ "FAQ / avatar / key / fallback" (thành "câu hỏi thường gặp", "hình đại diện", "khóa"), kể cả câu báo lỗi và tên việc trong Nhật ký; tab "Cấu hình", "Thống kê". Menu Website: "Form đặt bàn" → "Mẫu đặt bàn".
- **Thực đơn:** tiêu đề cùng cỡ các trang khác + dòng mô tả; dòng Món ăn bấm mở xem món, dòng Set menu bấm mở trang sửa; nút "Sửa" ở Món ăn, Set menu, Danh mục, Nhóm món, Sơ đồ bàn (danh sách), Bài viết, Cấu hình mờ tới khi rê chuột vào dòng (như Kho).
- **Bảng ở màn 1024 không còn cuộn ngang:** cột phụ thành dòng phụ dưới cột chính, từ 1280 tách cột riêng — Kiểm kê (danh sách Kho, chi tiết xem / duyệt), Tài khoản, Thực đơn, Set menu, Nhật ký, Lịch đặt bàn, Nguyên liệu, Thẻ kho, cả 7 tab Xem số liệu; thanh tab dùng chung ẩn biểu tượng dưới 1280. Riêng phiếu kiểm kê **đang đếm** vẫn cuộn ngang để ô nhập đủ rộng.
- **Để đợt sau (chưa làm):**
  - Đợt khu nhân viên: màu trạng thái sơ đồ bàn còn dưới 4,5:1 với chữ trắng — Khách gọi #f97316, Món chờ mang ra #16a34a, Ngưng sử dụng #9ca3af (`features/ordering/floorParts.tsx`, dùng chung Thu ngân / Phục vụ / Quản lý); trang QR tô đỏ dòng "Chỉ còn n phần"; thu ngân đăng nhập vào thẳng Cổng nhân viên (xem lại khi làm cổng).
  - Phiếu kiểm kê đang đếm: ở 1024 vẫn cuộn ngang (ô nhập số lượng + lý do cần đủ rộng); nếu cần vừa khung thì làm lại bố cục dòng (lý do xuống hàng dưới).
  - Đặc tả `CodeUC_QLNH.docx` § Chatbot vẫn gọi luồng là "Quản lý FAQ" — đổi nếu chủ dự án muốn cho khớp chữ trên màn hình.
  - Đợt dọn code thừa: `useUnreadCountQuery` (#23), menu trái còn đọc từ `src/mocks/menu.ts` (chưa có API menu).
  - Còn chờ chủ dự án: #3, #4, #8.
- Kiểm: `tsc` + eslint sạch; đo lại từng bảng ở 1024 (vừa khung); test API **962/962** trên `rms_test` sạch (`tests/api/11-chatbot.mjs` đổi theo câu chữ mới). Kịch bản dò: `docs/ke-hoach/cong-cu-kho/toan-bo-audit.cjs`.

#### Vòng sửa lỗi toàn app (10/12/2026, rms_test)
- **Phần dùng chung:**
  - Tailwind 3 không áp độ mờ cho màu `var(...)` (`ring-[var(--accent)]/45` không sinh CSS → vòng Tab của nút ra màu xanh mặc định). 22 lớp ở 15 file đổi sang `color-mix(...)`.
  - Viền ô nhập đậm lên khoảng 3:1, đang gõ thì viền chàm + quầng nhạt.
  - `Segmented` thành nhóm nút bấm (`aria-pressed`), bo 4px.
  - Khung cuộn bảng nhận phím khi bảng tràn ngang.
  - Câu "Còn n chỗ chưa đúng" được đọc to.
  - `Pagination` nhận `summary`: tổng giá trị nằm chung hàng với phân trang (Nhập kho, Xuất kho, Tổng quan kho).
  - Số trên nút menu ở màn hẹp đổi chàm. Nút "Xóa lọc" cao 28px.
  - Ô trống dùng chung cho "Chưa có phiếu / thanh toán".
- **Kho:**
  - Ô tiền tự thêm dấu chấm ở mọi form (`formatMoneyInput` dời sang `lib/format.ts`; thêm Phiếu mua, Nguyên liệu, Nhà cung cấp, giá nhập, Thanh toán, Kiểm kê, giá món, giá set).
  - `focusFirstError` → `lib/focusFirstError.ts`; `RowError` → `components/common/Form.tsx`, bỏ 5 bản viết riêng.
  - Khung "Đã hủy" dùng chung `CancelledNote` (phiếu nhập + phiếu xuất; giá trị phiếu nhập đã hủy bị gạch).
  - Lịch sử thanh toán ở chi tiết Phiếu mua giống Công nợ.
  - Menu trái sáng đúng "Nhập kho" ở trang Nhận hàng (`PageMeta.navPath`).
  - Khung chờ tải chi tiết Nhập kho / Xuất kho.
- **Quản lý:**
  - Nhãn thứ dưới cột nhỏ 12px; cột nhỏ nền tối `--chart-bar` #56639a (3:1).
- **Website (V36):**
  - Bỏ bảng `gallery_photos`, `website_features` và 11 cột của `website_content` (mạng xã hội, bản đồ, bếp trưởng, ảnh đặt bàn).
  - Bỏ API `/api/website/gallery`, `/api/website/features`, `/api/public/site/gallery`.
  - Trang Cấu hình → Website còn: Tiêu đề & bìa sách thực đơn · Giới thiệu quán · Thực đơn trên website.
  - Sửa điểm nhấn VIP "8–20 khách". `danh-sach.csv` ảnh website chỉ còn hero + about.
- **Đặt bàn:**
  - Website tối đa 12 khách (báo "gọi hotline").
  - Nhân viên tạo lịch tối đa 50 khách (`ReservationRules.STAFF_MAX_GUESTS`).
- **#21:** Kho trả nhà cung cấp bằng chuyển khoản phải có mã giao dịch (`DebtService` + hộp thanh toán).
- **Nhóm E:**
  - Enter trong hộp thanh toán = Ghi nhận (danh sách công nợ vốn đã xếp theo Còn nợ).
  - Ô Ghi chú chỉ đếm ký tự từ 80% (`charHint`).
  - Kiểm kê:
    - Phiếu bị từ chối mở sẵn lọc "Có chênh lệch".
    - Dòng không chênh lệch ghi "—".
    - Cột Quản lý "Tồn hiện tại (nơi kiểm)".
    - Danh sách Duyệt kiểm kê vừa 1024.
  - Thông báo:
    - Gom theo ngày, lọc theo loại, bấm cả dòng.
    - Nút "Tạo phiếu mua" / "Chuyển vào bếp" (form phiếu xuất nhận `?nl=`).
  - Xuất kho 1024: tên nơi hủy xuống dòng.
- **Đặc tả Word:**
  - `CodeUC_QLNH.docx`: luồng Website, Thông báo (#24, không phân trang), quy tắc số khách.
  - `DacTa_UC_QuanLyKho.docx`: UC thanh toán (mã giao dịch bắt buộc khi chuyển khoản, ngoại lệ 5d).
- **Test API:**
  - 15 (bỏ bước album/món đặc trưng, thêm kiểm V36, số khách 12), 17 (+2 bước nhân viên 15 / 51 khách), 06 (+1 bước #21).
  - **Toàn bộ 962/962 đạt** trên rms_test vừa reset. Số bước giảm vì bỏ các bước album / món đặc trưng.
- **Kiểm tra khác:**
  - `tsc` + eslint sạch (chỉ cảnh báo cũ).
  - Chụp 1440 / 1024 / tối: 14 trang, không còn bảng cuộn ngang. Kịch bản `docs/ke-hoach/cong-cu-kho/toan-app-shot.cjs`.
- **Để đợt khu nhân viên:** tô đỏ đúng dòng "Chỉ còn n phần" trong giỏ QR.

#### Đợt Kho — Kiểm kê: Impeccable chấm + dò lỗi rồi sửa (10/12/2026, rms_test)
- Chấm trước khi sửa: 26/40 (`.impeccable/critique/2026-12-10T08-58-06Z__frontend-src-pages-kho-stocktakespage-tsx.md`); bộ dò tự động 0 lỗi (2 file + 14 lượt quét trang), không lỗi tương phản. Chủ dự án chọn sửa cả 6 mục.
- **Bảng đếm:** vừa màn 1440 (trước rộng 1260px, cắt cột Ghi chú) — gộp "Lý do · ghi chú" một cột (ô ghi chú nằm dưới ô lý do; bản xem thì ghi chú là dòng phụ); phiếu nháp / bị từ chối đưa bảng đếm lên ngay dưới 4 ô số, "Thông tin phiếu" + "Lịch sử" xuống dưới; bỏ dòng "Nhóm" lặp.
- **Nút trên từng dòng** ghi rõ "= sổ sách" (trước là dấu ✓ dễ hiểu nhầm "đã lưu"), phím Tab bỏ qua nút để nhập số liền tay; **Enter** lưu rồi nhảy xuống ô số dòng sau; ô nhập hiện số bằng dấu phẩy (6,4) như cột Sổ sách.
- **Khớp sổ sách các dòng chưa đếm:** hỏi lại trước khi điền ("N nguyên liệu chưa đếm… chỉ dùng khi đã đếm và thấy khớp"), ẩn khi không còn dòng chưa đếm.
- **Danh sách Kho + Quản lý:** bấm cả dòng mở phiếu (`rowLink`, như Xuất/Nhập kho); ngày lập / ngày gửi thành dòng phụ dưới mã; Kho gộp "Người lập / duyệt"; Quản lý thêm cột **Nơi kiểm**; tên cột thống nhất; 1440 thấy đủ cột (Quản lý ở 1024 vẫn cuộn ngang 2 cột cuối).
- **Chi tiết nhỏ:** giá trị chỉ ghi phần khác 0 (bỏ "+0 ₫"); ô "Giá trị tăng" 0 ₫ không tô màu; lý do từ chối trong danh sách cắt 1 dòng (rê chuột xem đủ); chip nguyên liệu trong hộp Lập phiếu có nút ✕ to hơn, có tên đọc được; mô tả đầu trang không để một chữ rớt dòng (`PageHeader`, áp chung).
- Dữ liệu test: thêm phiếu nháp KK2612-003 (Bếp & quầy, nhóm Thịt) trên rms_test để chụp màn đếm. Script chụp: `docs/ke-hoach/cong-cu-kho/kk-audit.cjs`.
- `tsc` + `eslint` sạch (chỉ cảnh báo cũ). Trang tiếp theo: vòng sửa lỗi toàn app.

#### Đợt Kho — Bán món tự trừ kho, cách B (10/12/2026, rms_test)
- **Nghiệp vụ:** hàng nằm ở 2 nơi, **Kho chính** và **Bếp & quầy**. Món có công thức trừ nguyên liệu ở Bếp & quầy khi món xuống bếp (phục vụ xác nhận; món nhân viên gọi hộ / tắt bước xác nhận thì trừ lúc gửi). Món chờ xác nhận được giữ chỗ. Gọi quá → "Chỉ còn n phần …". Bếp không đủ 1 phần → món tự hiện Hết. Hủy món chưa làm → cộng lại. Món chưa có công thức không giới hạn. Thiết kế: `docs/ke-hoach/2026-12-10-ban-mon-tru-kho.md`.
- **Kho:**
  - Phiếu xuất có lý do mới **Chuyển vào bếp** (mặc định) và **Bếp trả về kho** (tổng tồn không đổi); phiếu hủy chọn **Hủy hàng ở** Kho chính / Bếp & quầy; "Xuất cho bếp" cũ chỉ còn để xem.
  - Nguyên liệu có thêm ô **Tối thiểu tại bếp** (trống = không báo); xuống mức này → thông báo "sắp hết / đã hết tại bếp" cho Kho và Bếp.
  - Danh sách, chi tiết nguyên liệu ghi tồn theo 2 nơi; thẻ kho có dòng phụ "bếp ±", loại Bán món / Hủy món đã bán / Chuyển, lọc "Chuyển".
  - Kiểm kê chọn **nơi kiểm**; duyệt chỉ điều chỉnh nơi đó; mỗi nơi khóa nguyên liệu riêng.
- **Bếp:** trang Kiểm tra nguyên liệu tính số phần theo tồn tại bếp.
- **CSDL:** `V35__ban_mon_tru_kho.sql` (+ dữ liệu mẫu `db/dev/V35_1` — 1 phiếu chuyển đầu ca).
- **Kiểm thử:** bộ mới `22-ban-mon-tru-kho.mjs`; toàn bộ `run-all.mjs` **982/982** trên rms_test sạch.
- **Đặc tả Word:** `DacTa_UC_QuanLyKho.docx`, `CodeUC_QLNH.docx`.

#### Đợt Kho — Thông báo + chuông thanh trên: Impeccable chấm + dò lỗi rồi sửa (10/12/2026, rms_test)
- Chấm trước khi sửa: 24/40, dò lỗi kỹ thuật 15/20 (`.impeccable/critique/2026-12-10T04-35-21Z…notificationspage-tsx.md`, `.impeccable/audit/2026-12-10T04-35-21Z…notificationspage-tsx.md`). Chủ dự án chọn theo đề xuất hết: chuông tự làm mới, thông báo không có trang ghi "Chỉ để xem", bỏ vạch trái + nhấn nhẹ dòng chưa đọc; làm thêm câu mô tả đúng khu, tab "Mới" → "Gần đây", nút ở chuông ghi giống trang, số trên chuông màu chàm.
- Chuông (dùng ở mọi trang Quản lý / Kho và khung Thu ngân, Phục vụ, Cổng nhân viên): tự làm mới mỗi 60 giây khi tab đang mở và khi quay lại cửa sổ app (trước đây chỉ khi chuyển trang); số đỏ → chàm (khớp số ở menu trái); hai tab "Chưa đọc" (kèm số) / "Gần đây" (bỏ số 4 vô nghĩa); quá 4 dòng chưa đọc thì ghi "Còn N thông báo chưa đọc khác"; nút "Đánh dấu tất cả đã đọc"; mở bằng phím thì con trỏ vào tab đang chọn (trước rơi vào nút đánh dấu tất cả), bỏ lần dừng Tab thừa ở khung nội dung; mô tả dài cắt 1 dòng bằng "…" (trước tràn 3 dòng vì `line-clamp` bị `block` đè).
- Dòng thông báo (trang + chuông): bỏ vạch màu bên trái (trên trang lại chỉ hiện ở dòng đầu); chưa đọc = nền nhạt + chữ đậm + chấm / chữ "Chưa đọc"; ô biểu tượng một kiểu, chữ thời gian xám; cột giờ thẳng hàng giữa dòng chưa đọc và đã đọc (ô nút "Đã đọc" cố định rộng); mô tả trên trang tối đa 2 dòng; thông báo không có trang để mở (Quản lý: Tồn kho) ghi "Chỉ để xem", tiêu đề không còn đổi màu như liên kết.
- Trang: "5 thông báo chưa đọc." (bỏ "từ Đặt bàn và Kho" sai cả hai khu), hết thì "Bạn đã đọc hết thông báo."; ô trống "Thông báo mới sẽ hiện ở đây.".
- File: `features/notifications/NotificationItem.tsx`, `hooks.ts`, `components/layout/NotificationMenu.tsx`, `pages/NotificationsPage.tsx`. Không đổi API. Kịch bản: `docs/ke-hoach/cong-cu-kho/tb-audit.cjs` (chỉ xem).
- Đặc tả Word: `CodeUC_QLNH.docx` (§ Thông báo của Quản lý: chuông hai thẻ, "Chỉ để xem", con trỏ khi mở bằng phím, làm mới khi quay lại cửa sổ) và `DacTa_UC_QuanLyKho.docx` (UC Thông báo kho: chuông hai thẻ, cột trang, làm mới mỗi phút).
- Kiểm: thao.bui + tuan.nguyen ở 1440 sáng / tối; cột giờ một mép phải; dòng chuông cao đều 77px; không có vạch trái; bộ dò 0; `tsc -b` sạch, eslint 0 lỗi. Không ghi gì vào rms_test.
- Trang tiếp theo: đợt riêng bán món trừ kho (cách B) → Kiểm kê.

#### Đợt Kho — Công nợ nhà cung cấp: Impeccable chấm + dò lỗi rồi sửa (10/12/2026, rms_test)
- Chấm trước khi sửa: 25/40, dò lỗi kỹ thuật 14/20 (`.impeccable/critique/2026-12-10T04-11-22Z…debtspage-tsx.md`, `.impeccable/audit/2026-12-10T04-11-22Z…debtspage-tsx.md`). Chủ dự án chọn theo đề xuất: gộp cột như Xuất kho, đổi tên nút cho rõ, giữ điền sẵn số tiền nhưng luôn hiện số có dấu chấm; làm thêm rút gọn chữ, "Đã hủy" màu đỏ, hộp hủy ghi trước "ít nhất 5 ký tự", bỏ "Công nợ ·" ở tiêu đề.
- Danh sách: bảng 920 → vừa khung ở 1024 (mã dưới tên, "n phiếu còn nợ" dưới Còn nợ; từ 1280 đủ 7 cột); bấm dòng theo `rowLink` (hết mở trang 2 lần khi bấm tên); đổi lọc về trang 1 ngay khi vẽ; danh sách mờ khi đang tải lại; mô tả đầu trang viết lại dễ hiểu.
- Chi tiết: hai bảng (960 / 1040, tràn cả 1280) → vừa khung ở 1024 / 1280 / 1440 (ngày đặt dưới mã phiếu, tình trạng trả dưới trạng thái nhận, đã trả dưới phải trả; phiếu mua dưới mã lần trả, người ghi dưới ngày, mã giao dịch luôn dưới phương thức); tiêu đề chỉ còn tên nhà cung cấp; nút đầu trang "Ghi nhận thanh toán", nút trong dòng "Ghi trả"; "Phiếu mua cần trả tiền", "Mã lần trả", "Ngày trả"; nhãn "Đã ghi" / "Đã hủy" (đỏ); không tìm thấy (404) hiện "Không tìm thấy nhà cung cấp" + "Về danh sách công nợ", lỗi mạng mới có Tải lại; khung chờ tải đúng dáng trang.
- Hộp ghi nhận: dưới ô số tiền luôn hiện "= 2.880.000 đ" kể cả khi đang báo lỗi; ô chọn phiếu / phương thức có viền đỏ khi lỗi; sửa ô thì lỗi ô đó tắt; lỗi → con trỏ tới ô lỗi đầu; "Mã tham chiếu" → "Mã giao dịch / số phiếu chi". Hộp hủy: gợi ý "Ít nhất 5 ký tự · x/300", câu "Lần trả này vẫn hiện trong lịch sử, ghi là đã hủy", lỗi → con trỏ về ô lý do.
- Dùng chung: `focusFirstError(scope)` nhận thêm vùng tìm (mặc định `main`, hộp thoại dùng `[data-modal-body]`). Khu Quản lý (`/quan-ly/cong-no`) dùng cùng trang nên đổi theo (chưa chụp riêng).
- Sửa kèm: 2 lỗi `tsc -b` còn sót từ phiên Phiếu mua ở `PurchaseOrdersPage.tsx` (tham số không dùng, `className` trùng với `rowLink`).
- Đặc tả Word UC-KHO-25 / 26 cập nhật theo (tên nút, cột, nhãn, 4c không tìm thấy, A3a lý do ngắn, con trỏ tới ô lỗi).
- Kiểm: mọi bảng vừa khung ở 1024 / 1280 / 1440; bộ dò 0; `tsc -b` sạch, eslint 0 lỗi; bấm tên NCC rồi Quay lại 1 lần về đúng danh sách. **Có ghi vào rms_test:** ghi rồi hủy lần trả TT2612-001 (1.000 đ, phiếu PM2612-001) để xem nhãn "Đã hủy".
- Trang tiếp theo: Thông báo → đợt riêng bán món trừ kho (cách B) → Kiểm kê.

#### Đợt Kho — Xuất kho: Impeccable chấm + dò lỗi rồi sửa (10/12/2026, rms_test)
- Chấm trước khi sửa: 26/40, dò lỗi kỹ thuật 15/20 (`.impeccable/critique/2026-12-10T03-48-33Z…issuespage-tsx.md`, `.impeccable/audit/2026-12-10T03-48-45Z…issuespage-tsx.md`). Chủ dự án chọn theo đề xuất: lưu xong mở phiếu vừa lập, cột Trạng thái như Nhập kho, hộp xác nhận tóm tắt + danh sách; làm thêm khung "Đã hủy" rõ hơn, tổng không cộng dòng sai, rút gọn chữ, hộp hủy ghi trước "ít nhất 5 ký tự".
- Danh sách: bảng 7 cột rộng 980 → vừa khung ở 1024 và 1280 (lý do thành nhãn dưới mã, người xuất dưới thời điểm, người nhận dưới tên nguyên liệu khi < 1280); thêm cột Trạng thái (Đã xuất kho / Đã hủy), phiếu đã hủy chỉ gạch số tiền, không làm mờ cả dòng; "Mã PX" → "Phiếu xuất"; mô tả đầu trang ngắn lại; đổi lọc về trang 1 ngay khi vẽ; trang trống khi đổi khoảng ngày có nút xóa lọc.
- Chi tiết: bảng nguyên liệu vừa khung ở 1024 (giá vốn dưới số lượng); không tìm thấy (404) hiện "Không tìm thấy phiếu xuất" + nút về danh sách, lỗi mạng mới có Tải lại; phiếu đã hủy có khung đỏ nhạt + biểu tượng "Phiếu xuất đã hủy · tồn đã được cộng trả lại kho" (lý do, người hủy, giờ), giá trị gạch ngang; hết lặp "Không thể hủy:". Khung "Đã hủy" dùng chung với Xem số liệu của Quản lý nên bên đó đổi theo.
- Tạo phiếu: bảng vừa khung ở 1024 (giá vốn dưới tồn, giá trị dưới ô số lượng; các ô chữ thẳng hàng với ô nhập); lỗi → con trỏ tới ô lỗi đầu, lỗi được đọc; xóa dòng không làm lỗi nhảy dòng; tổng không cộng dòng sai / vượt tồn; hộp "Xác nhận xuất kho?" ghi lý do + người nhận + tối đa 6 dòng + tổng; lưu xong mở phiếu vừa lập.
- Hộp hủy phiếu: gợi ý "Ít nhất 5 ký tự · x/300".
- Dùng chung: `focusFirstError`, `RowError` đặt trong `features/warehouse/parts.tsx` (Xuất kho dùng bản này; các trang khác gom ở vòng toàn app #16/#17); `ReceiptSummary` nhận thêm câu cuối `footer`.
- Đặc tả Word UC-KHO-20 / 21 cập nhật theo, thêm luồng hủy phiếu xuất (4a) và mở phiếu không tồn tại (4b) — trước đó đặc tả còn ghi "không hủy".
- Kiểm: mọi bảng vừa khung ở 1024 / 1280 / 1440; bộ dò 0; `tsc` sạch, eslint 0 lỗi. **Có ghi vào rms_test** để xem trang phiếu đã hủy: tạo rồi hủy phiếu PX2612-014 (0,1 cái bánh burger) — reset rms_test khi cần dữ liệu sạch.
- Trang tiếp theo: Công nợ, rồi Thông báo → đợt riêng bán món trừ kho (cách B) → Kiểm kê (đổi thứ tự 10/12, xem `docs/ke-hoach/2026-12-08-quan-ly-mau-cham.md` Phiên 6).

#### Đợt Kho — Nhập kho: Impeccable chấm + dò lỗi rồi sửa (10/12/2026, rms_test)
- Chấm trước khi sửa: 25/40, dò lỗi kỹ thuật 12/20 (`.impeccable/critique/2026-12-10T03-09-40Z…`, `.impeccable/audit/2026-12-10T03-09-40Z…`). Chủ dự án duyệt sửa P0–P2, để lại lỗi dùng chung toàn app; hộp xác nhận có tóm tắt + danh sách; lưu xong mở phiếu nhập vừa lập; dải cam thành dòng gợi ý nhẹ, làm mờ dòng đã nhận đủ, ô giá có dấu chấm.
- Danh sách: bảng 9 cột → 5 cột vừa khung ở 1024 (loại + mã phiếu mua dưới mã phiếu nhập, người nhập dưới thời điểm; từ 1280 thêm Số nguyên liệu), hết mất cột Trạng thái; đổi lọc về trang 1 ngay khi vẽ (bỏ `useEffect`); trang trống khi đổi khoảng ngày có nút xóa lọc (về 30 ngày gần nhất); "tồn đầu kỳ" → "tồn ban đầu".
- Chi tiết: bảng nguyên liệu vừa khung ở 1024 (số lượng / giá theo đơn vị kho thành dòng phụ, từ 1280 tách cột; tiêu đề "Tính theo đơn vị kho", "Giá theo đơn vị kho"); không tìm thấy (404) hiện "Không tìm thấy phiếu nhập" + nút về danh sách, lỗi mạng mới có Tải lại; hết lặp "Không thể hủy:".
- Chọn phiếu chờ nhận: bấm cả dòng mở trang nhận hàng, mã phiếu là link, nút "Nhận hàng" luôn thấy ở 1024 (nhà cung cấp dưới mã, ngày dự kiến dưới trạng thái).
- Nhận hàng: cột "Còn phải nhận" (số đậm, dưới ghi "Đặt … · đã nhận …"); dòng đã nhận đủ nền mờ + nhãn "Đã nhận đủ" (vẫn sửa được); ghi chú dòng nằm dưới tên nguyên liệu khi < 1280 (hết bị khuất); dải cam luôn bật → câu gợi ý trong đầu bảng, cảnh báo cam chỉ hiện khi có dòng nhận dư / giá khác; ô giá có dấu chấm hàng nghìn; gõ chữ vào số lượng → báo "Số lượng không hợp lệ" tại ô; lỗi → con trỏ tới ô lỗi đầu, lỗi được đọc; 404 / phiếu không còn chờ nhận → trang trống có nút đi tiếp.
- Nhập không phiếu: bảng vừa khung ở 1024 (thành tiền dưới ô đơn giá); đổi nơi mua khi đã có dòng → hỏi "Đổi nơi mua?"; xóa dòng không làm lỗi nhảy sang dòng khác; ô giá có dấu chấm; lỗi → con trỏ tới ô lỗi đầu, lỗi được đọc.
- Cả hai cách nhập: hộp "Xác nhận nhập kho?" ghi nơi mua / mã phiếu mua + tối đa 6 dòng "nguyên liệu — số lượng — thành tiền" (dòng nhận dư / giá khác ghi rõ) + tổng; lưu xong mở chi tiết phiếu nhập vừa lập.
- Giữ chữ "giá vốn" cho khớp các trang Nguyên liệu đã duyệt.
- Đặc tả Word `DacTa_UC_QuanLyKho.docx` UC-KHO-17 / 18 / 19 cập nhật theo (hộp xác nhận, mở phiếu vừa lập, hỏi khi đổi nơi mua, cột danh sách).
- Kiểm 1440 / 1024 / tối: mọi bảng vừa khung ở 1024, 1280, 1440; bộ dò 0; không ghi dữ liệu khi kiểm; `tsc` sạch, eslint 0 lỗi.
- Còn treo (vòng toàn app): xem `docs/ke-hoach/2026-12-08-quan-ly-mau-cham.md` mục "Đợt Kho — Phiên 5".
- Trang tiếp theo: Xuất kho.

#### Đợt Kho — Phiếu mua: Impeccable chấm + dò lỗi rồi sửa (09/12/2026, rms_test)
- Chấm trước khi sửa: 27/40, dò lỗi kỹ thuật 13/20 (`.impeccable/critique/`, `.impeccable/audit/`). Chủ dự án duyệt sửa hết P1–P3, để lại lỗi dùng chung toàn app; luôn hỏi lại khi đặt hàng; bỏ nút "Xem" ở phiếu đã xong; làm luôn việc treo #1 và #7.
- Danh sách: bảng gọn đủ cột ở 1024 (NCC thành dòng phụ dưới mã, ngày dự kiến dưới trạng thái; từ 1280 tách cột NCC + Dự kiến nhận, từ 1400 thêm Ngày đặt); nhãn thanh toán dưới Tổng cộng (bỏ cột Thanh toán); nhãn "Trễ hạn" cạnh trạng thái; bỏ "Xem chi tiết" con mắt, nút Sửa / Nhận hàng mờ, phiếu đã xong chỉ bấm dòng; đổi lọc không tải 2 lần.
- Bộ lọc mới "Dự kiến về hôm nay" và "Trễ hạn" (backend `PurchaseOrderService.statusMatches`: `due_today`, `late`); Tổng quan kho: "Phiếu mua trễ hạn" → `?status=late`, "Hàng dự kiến về hôm nay" (từ 2 phiếu) → `?status=due_today` (việc treo #7, giữ cả hai khối). Bộ test 06 thêm 2 bước.
- Nhãn "Nhận một phần" đổi sang xanh như "Chưa nhận" (việc treo #1); màu cam chỉ còn cho tiền (Thanh toán một phần, Còn nợ).
- Chi tiết: bảng nguyên liệu đủ cột ở 1024 (đã nhận dưới số đặt, đơn giá dưới thành tiền; quy cách từ 1400px hoặc dòng phụ); Thông tin phiếu + Lịch sử trạng thái chia 2 cột từ 1280 (hết gãy số điện thoại ở 1024); không tìm thấy (404) tách khỏi lỗi mạng; thanh toán "Hiệu lực" → "Đã trả".
- Form tạo / sửa nháp: 2 cột từ 1280 (Thông tin phiếu | Tổng tiền 300px gồm giảm giá, thuế, chi phí khác), bảng nguyên liệu trải ngang đủ cột ở 1024 (bỏ cột Tồn hiện tại + Quy cách → dòng phụ dưới ô chọn); "Không thấy nguyên liệu cần mua?" chuyển xuống chân bảng; bấm Đặt hàng luôn hỏi lại (NCC, số nguyên liệu, tổng cộng, cảnh báo nếu có); Enter trong ô = Lưu nháp; báo lỗi thì con trỏ tới ô lỗi đầu và cuộn ra giữa (không bị thanh lưu che), lỗi từng dòng gắn vào ô và được đọc; hộp đổi NCC nói số dòng sẽ bị xóa; hết "-0 đ"; mở sửa phiếu đã đặt hiện "Phiếu này đã đặt hàng" + nút xem phiếu.
- Đặc tả Word `DacTa_UC_QuanLyKho.docx` UC-KHO-12 / 13 cập nhật theo (cột, bộ lọc, lối tắt Dashboard, xác nhận đặt hàng, Enter lưu nháp).
- Kiểm 1440 / 1024 / tối: 0 tràn, mọi bảng vừa khung ở 1024 và 1280, 0 lỗi tương phản, bộ dò 0, không ghi dữ liệu khi kiểm; `tsc` + eslint sạch; test API kho 132/132.
- Còn treo (vòng toàn app): khung cuộn bảng không nhận phím (`PageParts` L50), "Còn N chỗ chưa đúng" không được đọc (`StickySaveBar` L41), `Segmented`.
- Trang tiếp theo: Nhập kho.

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
- **Đặc tả Word:** đã ghi "Hết hôm nay" ở Quản lý, thứ tự danh mục, luật hỏi lại khi tắt / ẩn, lọc set vào `CodeUC_QLNH.docx` (UC quản lý thực đơn: 2, 3a, 3a-1, 3c, 3f và quy tắc nghiệp vụ; 17/12/2026).
- **Bổ sung 17 món mẫu còn thiếu trên `rms_db` (08/12/2026, khuya):**
  - Nguyên nhân: `V3_1` được sửa thêm MA040–MA056 ngày 19/11, sau khi `rms_db` đã chạy bản cũ 39 món (17/11). Lần sửa mã kiểm tra Flyway ngày 08/12 không thêm món. Vì vậy nhóm "Nước ngọt có ga" có 0 món và các set thiếu món.
  - Cách sửa: thêm bản dữ liệu mẫu mới `db/dev/V34_1__bo_sung_mon_mau_thieu.sql` (chỉ thêm khi còn thiếu). Đã thử trên `rms_test` tạo mới: không đổi gì. Trên `rms_db` (đã sao lưu ở `backend/backups/rms_db_truoc_V34_1_2026-12-08.sql`): 56 món, đủ ảnh, nhóm nước ngọt 6 món, các set có lại 7 / 5 / 7 món.
  - 3 set cũ "Chỉ trợ lý gợi ý" giữ nguyên theo ý chủ dự án.
  - **Còn mở (đã xử lý 11/12/2026: lệnh nạp mẫu 2 tháng tự bổ sung nguyên liệu, giá nhà cung cấp, công thức còn thiếu):** dữ liệu mẫu Kho trên `rms_db` cũng thiếu tương tự (29 nguyên liệu, bản mẫu hiện tại hơn 100). Công thức của 17 món bổ sung chưa thêm vì nguyên liệu chưa có. Chủ dự án chốt: **để tới đợt sửa Kho** (khi đó thêm bản bổ sung tương tự cho nguyên liệu + công thức).
- **Ảnh món trên `rms_db` vẫn là bộ cũ (08/12/2026, khuya):**
  - Nguyên nhân: bộ ảnh nền đen mới (commit `1883f37`, 03/12: 48 ảnh món, 3 ảnh nhóm) đã thay trong `backend/database/seed-images`, nhưng `SeedImageLoader` chỉ gắn ảnh cho mục chưa có ảnh, nên 39 món của `rms_db` giữ bản chép ngày 17/11.
  - Sửa (chủ dự án chọn "tự cập nhật"): bộ nạp ghi nhớ dấu vân tay file mẫu + khóa ảnh đã chép (`dev.seed_image_versions`). File mẫu đổi mà mục vẫn dùng đúng ảnh đã chép thì tự thay và xóa ảnh cũ; Quản lý đã đổi ảnh thì không đụng. CSDL cũ: chép lại một lần, trừ mục có nhật ký "Cập nhật …".
  - Kết quả trên `rms_db` (đã sao lưu ảnh ở `backend/backups/uploads-truoc-thay-anh-2026-12-08/`): thay 72 ảnh (56 món, 9 danh mục, 3 nhóm, 4 set); khởi động lại lần hai không thay gì. `rms_test` tạo mới: gắn đủ ảnh; bộ 08 đạt 83/83, bộ 15 đạt 77/77.
  - README `backend/database/seed-images` đã ghi cách dùng mới.

#### Việc nhỏ còn sót — Kho, Quản lý (11/12/2026, Phiên 22, rms_test)
- **Tổng quan kho ở 390px:** hết tràn ngang (trước rộng 540px): hàng nút đầu trang tự xuống dòng (`PageHeader` thêm `max-w-full`, dùng chung mọi trang); bảng "Nguyên liệu cần nhập" bỏ cột Tình trạng ở màn hẹp, nhãn nằm dưới tên.
- **Cột nhỏ theo ngày** (dải số Tổng quan Kho + Quản lý, biểu đồ Chatbot): token `--chart-bar` khu nội bộ sáng `#d5daee` → `#858fc0` (1,39:1 → 3,1:1). Cột hôm nay của "Tổng giá trị xuất" đổi sang chàm đậm như "Tổng tiền nhập" (màu cũ lẫn với cột ngày cũ).
- **Phiếu kiểm kê đang đếm / bị từ chối ở 1024:** hết cuộn ngang (trước bảng 880px trong khung 694px). Dưới 1400px ô Lý do · ghi chú xuống một hàng riêng ngay dưới dòng có chênh lệch; từ 1400px vẫn là cột riêng.
- **#3 form Thêm / Sửa món:** chia 2 cột từ 1280 (trước từ 1024, chật). Dưới 1280 khối Ảnh + Đang bán nằm dưới form, 2 ô cạnh nhau.
- **#4 nút Sửa mờ ở Món ăn:** đã có từ 10/12; cập nhật quy tắc B8 + thêm dòng "Nút Sửa trên dòng" vào bảng mẫu dùng chung (`docs/thiet-ke/QUY_TAC_GIAO_DIEN.md`).
- **#8 Nguyên liệu:** mặc định xếp theo mức gấp (Hết hàng → Sắp hết → Đủ, ngừng sử dụng cuối; cùng mức thì tồn / tối thiểu thấp hơn lên trước) — máy chủ thêm `sort=level`; cột Tình trạng tồn bấm để đổi chiều. Ô tick ở từng dòng (nguyên liệu đang dùng, giữ khi chuyển trang) + nút "Tạo phiếu mua (n)" mở form Phiếu mua điền sẵn (`?nl=`), "Bỏ chọn".
- Test API: `06-kho.mjs` thêm bước xếp theo mức gấp. Đặc tả `DacTa_UC_QuanLyKho.docx` UC-KHO-02: cách xếp mặc định + luồng 6e tick chọn → Tạo phiếu mua.
- **Chấm lại Nguyên liệu** (critique A+B cùng báo cáo với Chấm công): 28/40, bộ dò 0. Đã sửa P1 + P2: tick giữ khi mở chi tiết rồi quay lại (lưu trong thẻ trình duyệt; bấm Tạo phiếu mua thì xóa), bấm cả ô đầu dòng là tick (không lỡ mở chi tiết); dưới 1280 mã thành dòng phụ dưới tên (tên không còn 3 dòng); lời nhắc bằng chữ "Tick nguyên liệu để gộp vào một phiếu mua" / "Đã chọn n · m món ở trang khác hoặc đang bị lọc" (đọc to khi đổi); dòng đã tick vẫn đổi nền khi rê chuột; lời nhắc + Bỏ chọn + Tạo phiếu mua thành một nhóm canh phải. Để sau (P3): ô chọn tất cả trạng thái một phần, gợi ý cho dòng ngừng dùng, chú thích chiều xếp "Gấp nhất trước", vùng bấm 32px.

#### Dữ liệu mẫu 2 tháng (11/12/2026, Phiên 23, rms_test)
- **Lệnh mới** `node backend/database/mau-2-thang/nap-mau.mjs [--db rms_db]`: xóa dữ liệu phát sinh rồi mô phỏng 2 tháng tới ngày chạy lệnh (cùng ngày thì cùng bộ số). `.\dev.ps1 -ResetTest` tự chạy sau khi backend lên. Với `rms_db`: sao lưu vào `backend/backups/` rồi hỏi lại; không xóa CSDL. Thiếu nguyên liệu / công thức mẫu thì tự bổ sung (xử lý chỗ thiếu Kho của `rms_db`).
- **Vì sao chạy lúc nạp, không sinh sẵn file:** hệ số thứ 6–7 phải rơi đúng thứ của ngày nạp; file cố định nạp vào ngày khác sẽ lệch ngày đông khách.
- **Tham số đo từ `data-raw/`** (`mau-2-thang/tham-so.json`): giờ đông khách theo Pizza (đỉnh 12–13h, 18–19h, dồn sang tối vì quán bò), hệ số thứ theo Recruit nhóm Yakiniku (T2 0,80 … T6 1,24, T7 1,21), cỡ nhóm, đặt trước mấy ngày (36% trong ngày, 16% trước 1 ngày), mưa theo ngày 2025 của Open-Meteo (≥ 5 mm bớt 10%, ≥ 20 mm bớt 15%), vài ngày lễ.
- **Kết quả một lần nạp (11/12):** ~1.350 đơn, ~21,9 bàn/ngày, 3,4 khách/bàn, ~1,24 triệu/hóa đơn, ~1,64 tỷ / 61 ngày; ~330 lịch đặt (hủy, không đến, 7 ngày tới); 109 phiếu mua (thịt 2 lần/tuần, rau gần như mỗi ngày, đồ uống / gia vị 1 lần/tuần), ~118 phiếu nhập, ~137 phiếu xuất / chuyển, 9 kiểm kê, ~98 lần trả nợ, ~59.000 dòng sổ kho; ~1.000 ca, ~800 lượt chấm công, 1 kỳ lương đã chốt. Món nổi bật trên website: Ribeye, Phở bò, Striploin, Bít tết chảo gang…
- **Tự kiểm trong lệnh:** hóa đơn = tổng món, thanh toán = hóa đơn, set = giá set, mã không trùng, sổ kho cộng lại = tồn từng nguyên liệu, không tồn âm (cả Kho chính lẫn Bếp & quầy). Kiểm thêm trên CSDL: 0 nguyên liệu lệch sổ.
- **Test API trên `rms_test` làm mới:** 986/986. Hai bước từng hỏng do dữ liệu, đã sửa ở bộ sinh: người đã khóa (Phan Thu Trang) vẫn có ca tuần trước; bếp luôn được chuyển đủ ít nhất 2 phần món dùng nhiều nguyên liệu nhất (trước đó Tomahawk không bao giờ đủ 1,1 kg nên Set Tomahawk bị ẩn). Lịch đặt còn lại của hôm nay xếp ngoài Sảnh chính.
- **Chụp kiểm (không bấm nút đổi dữ liệu):** Tổng quan + Xem số liệu Quản lý, Tổng quan kho, Nguyên liệu, Sơ đồ + Hóa đơn Thu ngân, Chấm công, website; Giờ đông khách / Số khách đã có số.
- **Dọn chữ "dự báo"** (đã chốt 09/12): mục JUnit ở `TIEN_DO_THU_NGAN_BEP.md`, 1 câu ở `CodeUC_QLNH.docx` và `DacTa_UC_DatMon_Bep_ThuNgan.docx` (nhóm món: "để kho trừ đúng từng loại"), kế hoạch / quy tắc giao diện (không đưa lên git).
- **Đã nạp vào `rms_db`** (chủ dự án đồng ý, 11/12/2026 15:23):
  - chạy backend một lần để `rms_db` lên bản 37 (V35, V35_1, V36, V37 đều chạy thành công);
  - sao lưu `backend/backups/rms_db_truoc_nap_mau_2026-12-11_1523.sql`;
  - bổ sung 77 nguyên liệu còn thiếu, kèm giá nhà cung cấp và công thức: giờ có 106 nguyên liệu, 319 dòng công thức, mọi món đang bán đều có công thức;
  - nạp 1.329 đơn, 1,56 tỷ; sổ kho khớp tồn, không tồn âm.


#### Việc nhỏ theo bàn giao 4.4 (13/12/2026)
- **4.4a Nguyên liệu:** ô "chọn tất cả" có trạng thái một phần (dấu gạch ngang, gán `indeterminate` qua `ref`); dòng ngừng sử dụng có ô tick khóa kèm lời giải thích; dòng chữ xám "Đang xếp theo tình trạng tồn: gấp nhất trước (Hết hàng → Sắp hết → Đủ hàng)" khi đang xếp theo cột này; vùng bấm ô tick 44px (`h-11 w-11`, lề âm `-m-3.5` để dòng không cao thêm).
- **4.4b Chấm công:** nút "Chỉ thiếu giờ ra" (lọc trên trình duyệt, số 3 ô thống kê tính theo phần đang lọc); bấm tiêu đề cột Nhân viên / Ngày / Giờ ra / Số giờ để xếp (`SortTh`); "Tổng giờ theo nhân viên" xếp người thiếu giờ ra lên đầu, sau đó theo tên; thao tác dòng theo quy tắc B8 (`RowActions quiet`: nút Sửa mờ, Xóa trong menu ⋯) — hết nút đỏ ở mọi dòng.
- **4.4c Sơ đồ bàn** (`floorParts.tsx`, dùng chung Thu ngân / Phục vụ / Quản lý): Món chờ mang ra `#16a34a` → `#15803d` (cả chấm đếm), Khách nhắn `#f97316` → `#c2410c`, Ngưng sử dụng `#9ca3af` → `#6b7280`; chữ trắng đạt ≥ 4,5:1.
- **4.4e Tài liệu:** `DU_LIEU_GIA.md` mục C bỏ 2 dòng đã cũ (cấu hình AI, trang tin tức đã có); `CodeUC_QLNH.docx` đổi "Quản lý FAQ" → "Câu hỏi thường gặp" (4 chỗ, gồm chú thích 2 sơ đồ — chữ bên trong ảnh sơ đồ chưa đổi); ghi chú đầu `ChatbotFaqTab.tsx` đổi theo.
- **4.2 (một phần):** bỏ link "Đăng nhập nhân viên" ở chân trang website (`SiteFooter.tsx`) — đúng quy tắc trang đăng nhập và website không dẫn sang nhau. Giới hạn số lần thử sai + thông báo lỗi chung khi đăng nhập đã có sẵn (`LoginAttemptService`).
- Chưa chụp kiểm 1440 / 1024 trên trình duyệt (máy làm không có công cụ chụp); không đổi API nên không thêm bước test API.

#### Tự nạp dữ liệu mẫu 2 tháng khi tạo CSDL mới (bàn giao mục 3, 14/12/2026)
- `backend/.../storage/SampleDataAutoLoader.java` (chỉ profile `dev`): Flyway gặp CSDL **không có bảng nào** thì sau khi tạo xong,
  backend tự chạy `node backend/database/mau-2-thang/nap-mau.mjs --db <tên> --yes` một lần (khoảng 1 phút, log `[mẫu 2 tháng]`).
- Không nạp khi:
  - CSDL đã có bảng, kể cả `rms_db` cũ tạo từ file SQL. Lớp này đếm bảng chứ không chỉ xem lịch sử Flyway, nên không xóa nhầm đơn trên CSDL đang dùng.
  - Tên CSDL bắt đầu bằng `rms_test` (bộ test API dựa vào dữ liệu mẫu cũ).
  - Đặt `RMS_MAU_2_THANG=false` (khóa `rms.mau-2-thang.tu-nap` trong `application-dev.properties`).
- Không có Node hoặc nạp lỗi: chỉ ghi cảnh báo kèm lệnh chạy tay, backend vẫn chạy với dữ liệu mẫu cũ. Bản chạy thật (`prod`) không có lớp này.
- Đã thử 3 trường hợp:
  - CSDL mới `rms_mau_kt9`: nạp 1.311 đơn từ 15/10 tới 14/12 trong khoảng 64 giây, không có lỗi trong log.
  - Khởi động lại trên CSDL đó: không nạp lại.
  - CSDL mới `rms_test_kt10`: bỏ qua; bộ `02-dat-mon-bep.mjs` đạt 31/31.

---

# Tăng tốc tải trang (17/12/2026, chưa commit)

Đo trên CSDL `rms_perf` có dữ liệu mẫu 2 tháng (1330 đơn, khoảng 60 nghìn giao dịch kho), bản build production qua `vite preview`, giả lập điện thoại (CPU chậm 4 lần, mạng 10 Mbps / 60 ms).

## Nguyên nhân chậm tìm được
- **Gói JS đầu tiên 1,8 MB** (khoảng 650 KB nén): `routes.tsx` nạp sẵn cả khoảng 70 trang của mọi khu. Mở website khách hay trang gọi món cũng phải tải mã của Quản lý, Kho, chấm công khuôn mặt.
- **Ảnh món tải bản gốc** 1152×864 (130–185 KB/ảnh) để hiện trong khung 44–300px. Trang gọi món trên điện thoại tải 2,2–6 MB ảnh, `/thuc-don` 1,4 MB, trang Quản lý → Website 1,4 MB.
- **Bản `rms.jar` chạy thật không nén** JS / JSON (chỉ `vite dev` nén).
- **Kho → Nhập - xuất - tồn** (`GET /api/kho/stock-summary`) mất 1,3–1,9 giây: cộng dồn toàn bộ lịch sử `stock_transactions` và phải đọc lại từng dòng của bảng. Các API khác đều dưới khoảng 300 ms.

## Đã làm
- **Tách mã theo trang** (`routes.tsx`): mọi trang nạp `lazy`, bọc `<Suspense fallback={<PageLoader />}>`; hàm `named()` cho trang xuất theo tên. Gói đầu còn 103 KB (thư viện khuôn mặt 1,3 MB và biểu đồ Tổng quan chỉ tải khi vào đúng trang).
- **Ảnh thu nhỏ** `GET /anh-nho/{rộng}/{thư mục}/{file}` (`storage/ThumbnailController`):
  - Rộng 160, 480, 960. Chỉ các thư mục công khai: dishes, categories, groups, sets, website, restaurant, posts (ảnh khuôn mặt, chấm công → 404).
  - Tạo lần đầu, lưu ở `<uploads>/.anh-nho/`, trả kèm `Cache-Control: immutable` 1 năm (tên file ảnh là UUID, đổi ảnh là đổi tên).
  - JPEG chất lượng 0,75 (ảnh gốc 0,85); ảnh có nền trong suốt giữ PNG.
  - Lúc khởi động, một luồng nền tạo sẵn cỡ 160 và 480 cho ảnh món, danh mục, nhóm, set.
  - Giao diện dùng `lib/thumb.ts` → `thumb(url, rộng)`: thẻ món, danh mục, set ở trang gọi món, website khách, Phục vụ → Thực đơn, Quản lý → Món ăn / Website / Bài viết, ô xem trước ảnh trong form. Giá trị gửi về server vẫn là URL gốc.
  - Vite dev chuyển tiếp thêm `/anh-nho` sang backend.
- **Nén gzip** ở Spring (`server.compression.*` trong `application.properties`): HTML, CSS, JS, JSON, SVG; không nén luồng SSE.
- **Chỉ mục phủ** `V44__chi_muc_nhap_xuat_ton.sql`: `ix_st_summary (ingredient_id, created_at, move_type, quantity_change)` → Nhập - xuất - tồn còn khoảng 270 ms.

## Kết quả (thời gian tới khi trang yên, trước → sau)
| Trang | Trước | Sau | Ghi chú |
|---|---|---|---|
| `/quan-ly` (lần đầu) | 5,3 s | 0,8–2,2 s | JS 647 → 353 KB (có biểu đồ) |
| `/thu-ngan`, `/bep`, `/kho` (lần đầu) | 2,7–4,1 s | 0,8–1,1 s | |
| `/phuc-vu` (điện thoại) | 4,8 s | 2,3 s | |
| Website `/` (điện thoại) | 11,6 s | 3,1 s | |
| `/thuc-don` (điện thoại) | 5,4 s | 1,9 s | ảnh 1370 → 276 KB |
| Trang gọi món, bàn trống (điện thoại) | 7,9 s | 3,1 s | ảnh 5,8 MB → 0,9 MB |
| Kho → Nhập - xuất - tồn (API) | 1,3 s | 0,27 s | |

## Kiểm tra
- `tsc`, `eslint` sạch; `npm run build` đạt.
- Bộ kiểm thử API trên CSDL mới `rms_test_kt32`: **1205/1205 đạt** (bộ 15 thêm 4 bước: ảnh thu nhỏ 200 + immutable + nhẹ hơn ảnh gốc, gọi lại ra cùng file, cỡ lạ / thư mục khuôn mặt / file không có → 404, API trả gzip). Log backend không có ERROR.

## Cần biết
- Thư mục `.anh-nho` chỉ là bản sao tạo lại được: xóa đi thì tự tạo lại khi có người xem. Không cần sao lưu.
- Ảnh tải lên trước ngày này vẫn dùng được: ảnh thu nhỏ tạo từ file gốc lúc cần.
- Tồn đầu kỳ vẫn cộng từ đầu lịch sử kho. Dữ liệu nhiều năm thì nên làm bảng chốt tồn theo tháng (chưa làm).
- Đặc tả Word không cần đổi theo phần này (chỉ là tốc độ, không đổi nghiệp vụ); báo cáo tổng hợp (chương 6) có ghi lại.

### Thông báo và trạng thái cập nhật trực tiếp (27/12/2026, chưa commit)
Trước đây phải tải lại trang mới thấy thông báo hoặc trạng thái mới: chuông chỉ hỏi lại máy chủ mỗi 60 giây, còn các khu Quản lý, Kho và Cổng nhân viên không nghe kênh sự kiện nào.

**Đã làm**
- Backend `LiveEvents`: mỗi người dùng có thêm kênh `user:{id}`; thêm kênh `manager` (nhận tín hiệu từ thu ngân và bếp) và `warehouse` (nhận tín hiệu từ bếp).
- `NotificationService.sendToRoles` và `sendToUser`: sau khi lưu, phát sự kiện `notification` tới từng người nhận.
- Endpoint mới `GET /api/notifications/stream` cho Quản lý, Kho và Cổng nhân viên. Thu ngân và Phục vụ nhận kênh `user:{id}` qua stream sẵn có, nên mỗi tab vẫn chỉ giữ một kết nối.
- Đặt bàn (thu ngân tạo, sửa, đổi trạng thái; khách đặt trên website) phát tín hiệu `cashier`. Sơ đồ thu ngân, việc của phục vụ và trang Lịch đặt bàn của quản lý cập nhật ngay.
- Frontend: hook `useStaffLive()` gắn ở `AppShell` và `StaffPortalShell`. Có thông báo mới thì chuông và trang đang xem tải lại ngay; nhiều tín hiệu gần nhau được gộp thành một lần (0,7 giây). `CashierShell` và `WaiterShell` nghe thêm sự kiện `notification`.

**Kiểm tra:** `mvn compile`, `npm run lint`, `npm run build` đạt. Thử trên `rms_test`: khách đặt bàn trên website → Quản lý và Thu ngân nhận ngay `notification` và `change`, Kho không nhận.

**Cần biết:** phải khởi động lại backend thì mới có endpoint mới. Màn hình bếp không có chuông nên không thay đổi. Việc hỏi lại máy chủ định kỳ vẫn giữ làm dự phòng khi mất kết nối.

## Tài khoản cá nhân chỉ giữ một nơi đăng nhập (27/12/2026, chưa commit)

Ca kiểm thử "Mở 2 thẻ cùng tài khoản Quản lý" yêu cầu: đăng nhập ở trình duyệt mới thì trình duyệt cũ tự đăng xuất. Trước đây không có (đăng nhập chỉ hủy phiên cũ của chính trình duyệt đó). Người dùng chốt phạm vi: **chỉ tài khoản cá nhân**; tài khoản máy dùng chung vẫn đăng nhập cùng lúc trên nhiều máy.
- **Máy chủ:** `AuthController.login` — tài khoản không phải máy chung (`account.sharedScreen() == false`: Quản lý, Kho, tài khoản riêng của thu ngân / bếp / phục vụ) thì tìm các phiên khác cùng tên đăng nhập (`FindByIndexNameSessionRepository.findByPrincipalName`, cột `SPRING_SESSION.PRINCIPAL_NAME`) và gắn thuộc tính `rms.replacedAt`. Không xóa ngay để phiên cũ còn biết lý do. `ActiveUserFilter` gặp thuộc tính này → hủy phiên, trả 401 "Tài khoản của bạn vừa đăng nhập ở trình duyệt hoặc máy khác nên ở đây đã tự đăng xuất. Nếu không phải bạn, hãy đăng nhập lại và đổi mật khẩu ngay." Không cần migration.
- **Giao diện:** trình duyệt cũ bị đưa về trang đăng nhập ở thao tác kế tiếp (hoặc trong vòng 1 phút nhờ các truy vấn tự làm mới) kèm lời báo. Mở lại / tải lại trang thì `getMe` (`api/auth.ts`) cũng báo lời đó (mọi lời 401 khác "chưa đăng nhập" — vd. bị khóa); lời báo dùng chung mã `phien-401` với `SessionWatcher` để không hiện trùng.
- Các thẻ trong **cùng một trình duyệt** dùng chung phiên nên không đẩy nhau; tự đăng xuất khi để yên 15 phút vẫn dùng chung mốc thao tác giữa các thẻ.
- Kiểm tra: Playwright 13/13 (Quản lý 2 thẻ + trình duyệt mới, Kho tải lại trang, đăng nhập lại đẩy ngược, `khu.thu.ngan` / `khu.bep` hai máy cùng dùng, `linh.tran` tài khoản riêng bị đẩy). Bộ `01-dang-nhap-phan-quyen.mjs` thêm 4 bước. Đã rà các bộ test khác: không bộ nào còn dùng phiên cũ sau khi đăng nhập lại cùng tài khoản cá nhân.
