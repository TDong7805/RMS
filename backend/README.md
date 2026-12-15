# RMS Backend (Spring Boot)

API cho Hệ thống quản lý và vận hành nhà hàng. Java 17 · Spring Boot 3.5 · Spring JDBC · MySQL 8.0.

## Chạy lần đầu

Yêu cầu: JDK 17+, Maven 3.9+, MySQL 8.0.16+ đang chạy. Các lệnh PowerShell dưới đây chạy tại **thư mục gốc repo**.

**1. Khai báo kết nối:** sao chép `backend/.env.properties.example` thành `backend/.env.properties` rồi điền mật khẩu MySQL.
File này đã được `.gitignore` bỏ qua — không commit mật khẩu.

**2. Chạy backend** — CSDL được tạo tự động, không cần chạy file SQL nào:

```powershell
cd backend
mvn spring-boot:run          # API tại http://localhost:8080
```

Lần đầu, Flyway tạo CSDL `rms_db` (cấu trúc + dữ liệu mẫu) trong vài giây. Những lần sau chỉ chạy các file
thay đổi CSDL mới mà người khác đã thêm. Chi tiết, cách làm lại CSDL từ đầu và cách thêm bảng: [database/README.md](database/README.md).

> Đã có `rms_db` tạo bằng các file SQL cũ? Không cần làm gì: Flyway tự nhận và chỉ chạy phần mới.

Hoặc mở thư mục `backend` bằng IntelliJ IDEA và chạy lớp `com.rms.RmsApplication`
(working directory là `backend` hoặc thư mục gốc repo đều được).

**3. Chạy frontend** (cửa sổ khác): `cd frontend; npm run dev` → http://localhost:3000.
Vite tự chuyển mọi request `/api/...` sang backend cổng 8080 (đổi bằng biến `BACKEND_PORT`).

**4. Đăng nhập** bằng một trong các tài khoản mẫu, mật khẩu chung **`Rms@2026`** (chỉ có ở profile dev):

| Tài khoản | Vai trò | Vào trang |
|---|---|---|
| `tuan.nguyen` | Quản lý nhà hàng | `/quan-ly` — toàn bộ trang quản lý |
| `linh.tran` | Thu ngân | `/thu-ngan` |
| `hung.pham` | Nhân viên bếp | `/bep` |
| `thao.bui` | Quản lý kho | `/kho` |
| `nam.hoang` | Nhân viên phục vụ | `/phuc-vu` — giao diện điện thoại (từ V20); `vy.ngo`, `phuc.do`, `quynh.ly`, `binh.vu` cũng là phục vụ |

> Mạng chặn IPv6 khiến Maven báo `Connect timed out` khi tải thư viện lần đầu? Chạy
> `$env:MAVEN_OPTS="-Djava.net.preferIPv4Stack=true"` rồi chạy lại lệnh mvn.

## Kiểm thử

- **JUnit** (phép tính tiền thuần, không cần CSDL): `mvn test`. Mã ở `src/test/java`: tiền hóa đơn (`InvoiceMathTest`), giá vốn bình quân và phiếu mua (`StockCostTest`), lương (`PayrollMathTest`).
- **Test API** (gọi backend đang chạy trên CSDL `rms_test`): xem `tests/README.md`.

## Cấu trúc mã nguồn

```
src/main/java/com/rms/
├── auth/          Đăng nhập, đổi mật khẩu, phân quyền theo vai trò (Spring Security, phiên lưu trong MySQL),
│                  BootstrapManager: tạo tài khoản quản lý đầu tiên khi chạy thật
├── common/        Dùng chung: xử lý lỗi, phân trang, chuỗi tiếng Việt, thời gian, người dùng hiện tại,
│                  FrontendConfig: phục vụ giao diện đã build khi đóng gói một file jar
├── account/       Quản lý tài khoản nhân viên
├── waiter/        Nhân viên phục vụ (V20): sơ đồ bàn theo khu vực trong ca, bưng món — thao tác bàn dùng chung CashierService
├── selfservice/   "Thông tin của tôi" + chấm công khuôn mặt (V20): FaceService (đăng ký / duyệt khuôn mặt),
│                  ClockService (vào ca / tan ca: WiFi quán, khuôn mặt, ca), SelfService (hồ sơ, ca, phiếu lương)
├── dish/          Món ăn, danh mục món, dị nguyên
├── post/          Bài viết (tin tức, ưu đãi, sự kiện): xuất bản / ẩn, ảnh bìa, khóa đường dẫn sau khi xuất bản
├── shift/         Ca làm việc, phân công ca (kiểm tra trùng lịch kể cả ca qua đêm), khu vực phụ trách của phục vụ;
│                  DutyService: ca quy ra giờ thực tế — ai đang trong ca, khu nào (định tuyến yêu cầu khách, chấm công)
├── chatbot/       Chatbot AI: cấu hình trợ lý, FAQ, câu hỏi chưa giải đáp, thực đơn cho AI, combo gợi ý
├── storage/       Lưu ảnh tải lên: StorageService (thư mục máy chủ, sau này S3/R2), kiểm tra & xử lý ảnh
├── backup/        Sao lưu & phục hồi thật (file .zip: dữ liệu + ảnh), tự động theo lịch, phục hồi an toàn
├── audit/         Nhật ký hoạt động (AuditService.log được mọi service gọi sau khi lưu)
├── settings/      Thông tin nhà hàng, giờ hoạt động, lịch sao lưu
├── table/         Khu vực, bàn, sơ đồ bàn
├── reservation/   Đặt bàn, cấu hình form đặt bàn, ReservationRules (quy tắc dùng chung)
└── website/       Website khách hàng (V24): cấu hình nội dung / album / món hiện trên website (Quản lý, /api/website/**),
                   API công khai /api/public/site/** và đặt bàn POST /api/public/reservations (PublicReservationService)

src/main/resources/
├── application.properties        Cấu hình chung (đọc biến môi trường)
├── application-dev.properties    Khi phát triển (mặc định): dữ liệu mẫu, CORS cho Vite
├── application-prod.properties   Khi chạy thật: không dữ liệu mẫu, cookie chỉ qua HTTPS
└── db/migration, db/dev          File SQL của Flyway (xem database/README.md)
```

Mỗi phân hệ gồm `XxxController` (định nghĩa endpoint) và `XxxService` (nghiệp vụ + câu SQL qua `JdbcClient`).

## Môi trường dev / prod

| | `dev` (mặc định) | `prod` (`SPRING_PROFILES_ACTIVE=prod`) |
|---|---|---|
| Dữ liệu | Dữ liệu mẫu, tài khoản mật khẩu `Rms@2026` | Chỉ dữ liệu nền; quản lý đầu tiên tạo từ biến `RMS_BOOTSTRAP_*` |
| Cookie phiên | Gửi qua HTTP | Chỉ gửi qua HTTPS (`Secure`) |
| Frontend | Chạy riêng bằng `npm run dev` | Đóng gói chung trong `rms.jar` |
| Thiếu `DB_USER` / `DB_PASSWORD` | Dùng mặc định `root` / rỗng | Dừng ngay khi khởi động, báo thiếu biến |

Cách đóng gói và đưa lên máy chủ: [docs/trien-khai/TRIEN_KHAI.md](../docs/trien-khai/TRIEN_KHAI.md).

## Quy ước API (frontend phụ thuộc vào các quy ước này)

| Nội dung | Quy ước |
|---|---|
| Lỗi dữ liệu theo trường | HTTP 422 `{"message": "...", "fields": {"phone": "..."}}` → form hiện lỗi dưới từng ô |
| Lỗi nghiệp vụ | 404 / 409 / 400 `{"message": "..."}` → frontend hiện toast |
| Ảnh trong form | Gửi trong JSON dạng data URL (`data:image/jpeg;base64,...`, tối đa 2 MB); giữ nguyên địa chỉ ảnh cũ = không đổi ảnh; `null` = bỏ ảnh. API trả địa chỉ `/uploads/...`. Dùng `ImageStore.apply(...)` cho chức năng mới có ảnh |
| Id | Chuỗi số (`"12"`), dù trong CSDL là `BIGINT` |
| Thời gian | ISO-8601 UTC (`2026-11-11T12:30:00Z`); CSDL lưu giờ Việt Nam (+07:00) |
| Danh sách có phân trang | `{"items": [...], "total", "page", "pageCount"}` |
| Nhật ký | Service tự ghi trong cùng transaction — lưu lỗi thì không có dòng nhật ký |

## Đăng nhập & phân quyền

- **Không có đăng ký.** Quản lý cấp tài khoản; tài khoản mới (hoặc vừa được đặt lại mật khẩu) có
  `must_change_password = 1` → sau khi đăng nhập chỉ gọi được `/api/auth/**` cho tới khi đổi mật khẩu.
- **Phiên đăng nhập** là cookie `RMS_SESSION` (HttpOnly, SameSite=Lax), trình duyệt tự gửi kèm.
  Hết sau 2 giờ không thao tác; chọn "Ghi nhớ đăng nhập" thì giữ tới khi 7 ngày liền không thao tác.
  Phiên lưu trong MySQL (Spring Session JDBC): khởi động lại / cập nhật backend không đẩy ai ra ngoài.
- **API:** `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/logout`.
- **Mã lỗi:** 401 = chưa đăng nhập / hết phiên / sai mật khẩu; 403 = không đủ quyền (hoặc phải đổi mật khẩu);
  429 = sai mật khẩu 5 lần liên tiếp, bị chặn 5 phút.
- **Khóa tài khoản có hiệu lực ngay:** mỗi request kiểm tra lại trạng thái trong CSDL (`ActiveUserFilter`).
- **Vai trò nào vào được đâu** khai báo ở `auth/StaffAreas.java` (backend) và `src/routes.tsx` (frontend).
- **Đường dẫn:** trang quản lý nằm dưới `/quan-ly/...` (`src/lib/paths.ts`); `/`, `/thuc-don`, `/tin-tuc`, `/dat-ban`
  để dành cho website khách hàng. Đường dẫn cũ (`/mon-an`, `/cai-dat`…) tự chuyển sang `/quan-ly/...`.
- **Người đang thao tác** lấy bằng `CurrentUserService.get()` — `AuditService` dùng hàm này để ghi nhật ký đúng người.

**Thêm API cho phân hệ mới** (vd. Thu ngân): đặt đường dẫn `/api/cashier/...` và thêm
`.requestMatchers("/api/cashier/**").hasRole("CASHIER")` vào `SecurityConfig` **trước** dòng `/api/**`.
Hiện mọi API khác dưới `/api/**` chỉ dành cho Quản lý nhà hàng.

## Tiến độ nối backend (actor Quản lý nhà hàng)

| Chức năng | Trạng thái |
|---|---|
| Cấu hình hệ thống: thông tin nhà hàng, giờ hoạt động, lịch sao lưu | ✅ |
| Sao lưu & phục hồi thật: sao lưu ngay / tự động theo lịch, tải về, phục hồi an toàn, xóa | ✅ |
| Khu vực & sơ đồ bàn | ✅ |
| Quản lý đặt bàn, cấu hình form đặt bàn | ✅ |
| Nhật ký hoạt động | ✅ |
| Đăng nhập, đổi mật khẩu, phân quyền 4 vai trò nhân viên | ✅ |
| Quản lý tài khoản: tạo, sửa, khóa/mở khóa, đặt lại mật khẩu, xóa (mềm) | ✅ |
| Quản lý món ăn: danh sách, tìm/lọc, thêm, sửa (kèm ảnh), đổi trạng thái bán, xóa; danh mục | ✅ |
| Chatbot AI — thực đơn cho AI (thẻ, bật gợi ý, đồng bộ) và combo gợi ý | ✅ |
| Chatbot AI — cấu hình trợ lý, FAQ, câu hỏi chưa giải đáp | ✅ |
| Chatbot AI — lịch sử hội thoại, thống kê | ⏳ còn dữ liệu giả, chờ phân hệ Khách hàng (xem [DU_LIEU_GIA.md](../docs/du-lieu/DU_LIEU_GIA.md)) |
| Quản lý ca làm việc: thêm, sửa, xóa ca; phân công / hủy phân công, chặn trùng lịch | ✅ |
| Quản lý bài viết: thêm, sửa (ảnh bìa), xuất bản / ẩn, xóa, tìm kiếm | ✅ |
| Thông báo, Dashboard | ⏳ còn dữ liệu giả (xem [DU_LIEU_GIA.md](../docs/du-lieu/DU_LIEU_GIA.md)) |
| Sẵn sàng triển khai: Flyway, phiên lưu trong MySQL, profile dev/prod, đóng gói một file jar, tài khoản quản lý đầu tiên | ✅ (xem [docs/trien-khai/TRIEN_KHAI.md](../docs/trien-khai/TRIEN_KHAI.md)) |
| Nhân viên phục vụ (V20): khu vực theo ca, yêu cầu hỗ trợ theo khu, ghép bàn, gọi món hộ, bưng món | ✅ |
| Chấm công khuôn mặt (V20): đăng ký / duyệt khuôn mặt, WiFi quán, vào ca / tan ca, ảnh tự xóa; "Thông tin của tôi" | ✅ (xem [docs/tien-do/TIEN_DO_PHUC_VU_CHAM_CONG.md](../docs/tien-do/TIEN_DO_PHUC_VU_CHAM_CONG.md)) |

## Website khách hàng (V24)

| Chức năng | API | Ghi chú |
|---|---|---|
| Thông tin nhà hàng | `GET /api/public/site` | Tên, logo, liên hệ lấy từ `restaurant_info`; giờ mở cửa; slogan, danh hiệu, giới thiệu, mạng xã hội từ `website_content`; phần cấu hình form đặt bàn khách cần; khu vực cho chọn. Không trả mã số thuế / tên pháp nhân |
| Thực đơn | `GET /api/public/site/menu?keyword=&categoryId=` | Dùng lại `QrOrderingService.menu()` rồi lọc `show_on_website`; nhóm món gộp thành một mục "từ … đ"; `categoryId=set` chỉ lấy set menu |
| Album | `GET /api/public/site/gallery` | Chỉ ảnh đang hiện |
| Đặt bàn | `POST /api/public/reservations` → 201 | `ReservationRules.validate` + giới hạn của khách (đặt trước tối thiểu / tối đa bao nhiêu ngày, email theo cấu hình). Không chọn khu → tự xếp khu còn bàn. Lịch `source='website'`, `created_by NULL`, chưa xếp bàn, "Chờ xác nhận" (hoặc tự xác nhận). Thông báo cho Quản lý. 409 trùng lịch / SĐT đã có 3 lịch sắp tới; 429 quá 5 lượt hợp lệ / IP / 10 phút (`PublicRateLimiter`, lưu trong bộ nhớ) |
| Cấu hình (Quản lý) | `/api/website/content`, `/api/website/gallery[/{id}[/move]]`, `/api/website/menu/{categories,dishes}/{id}` | Cấu hình hệ thống → tab Website khách hàng. Ảnh theo quy ước `ImageStore` |

Khách không đăng nhập nên **không ghi nhật ký hoạt động** khi đặt bàn (nhật ký gắn với tài khoản); thay bằng thông báo "Đặt bàn".
Từ V24, **logo** ở Thông tin nhà hàng cũng lưu qua `ImageStore` (trước đây lưu thẳng chuỗi form gửi lên).

## Nhân viên phục vụ & chấm công khuôn mặt (V20, V21)

| Chức năng | API | Ghi chú |
|---|---|---|
| Khu Phục vụ | `/api/phuc-vu/**` (ROLE_WAITER) | Sơ đồ (không có doanh thu), mở / đóng / chuyển / **ghép** bàn, gọi món hộ (`added_via = staff`), bưng món, yêu cầu hỗ trợ, SSE `/api/phuc-vu/stream` |
| Yêu cầu hỗ trợ theo khu | `ServiceRequestService` | Bàn thuộc khu nào → chỉ phục vụ được gán khu đó **trong ca** thấy và nhận thông báo; khu không ai gán → mọi phục vụ trong ca. Thu ngân chỉ còn **yêu cầu thanh toán** |
| Sơ đồ đổi | `LiveEvents.publishLayout` | Quản lý sửa khu / bàn → sự kiện `layout` {areaId, areaName} tới thu ngân + phục vụ |
| Thông tin của tôi | `/api/toi/**` (phục vụ, thu ngân, bếp) | Hồ sơ, ca, chấm công của mình, phiếu lương kỳ đã chốt, đăng ký khuôn mặt, vào ca / tan ca |
| Xác nhận đơn (V22) | `GET /api/phuc-vu/confirmations`, `POST /api/phuc-vu/orders/{id}/confirm` | Món khách gửi qua QR ở `unconfirmed` (bếp chưa thấy) → phục vụ đã vào ca của khu xác nhận (`confirmed_by`) hoặc bỏ món kèm lý do; quá `order.confirm_remind_minutes` phút → nhắc mọi phục vụ đã vào ca. Tắt bằng `order.require_confirm` |
| Phải vào ca (V22) | `WaiterGuard` | Phục vụ chưa chấm công vào ca: mọi POST ở `/api/phuc-vu/**` trả 409; không nhận thông báo. "Đang làm việc" = lượt chấm công mở (`DutyService.waitersOnDuty`) |
| Quản lý | `/api/faces/**`, `/api/settings/attendance`, `PUT /api/shift-assignments/{id}/area` | Duyệt / từ chối / yêu cầu đăng ký lại khuôn mặt; WiFi quán, vào sớm, ngưỡng khớp, số ngày giữ ảnh; khu phụ trách theo ca |

**Chấm công khuôn mặt.** Trình duyệt (face-api) tính mã khuôn mặt 128 số và kiểm tra người thật (quay đầu); máy chủ
so mã với khuôn mặt đã duyệt (khoảng cách Euclid ≤ ngưỡng, mặc định 0,5), kiểm tra IP thuộc WiFi quán
(`attendance.allowed_networks`, trống = không kiểm tra) và đang có ca (vào sớm tối đa `attendance.early_minutes`).
Lưu giờ, ảnh, IP, độ lệch, phút trễ / về sớm vào `attendances` (`source = camera`); lương vẫn tính theo giờ thực tế.
Quên tan ca → "Thiếu giờ ra", thu ngân sửa tay. Ảnh tự xóa sau `attendance.photo_retention_days` (3:20 sáng).

- **Ảnh khuôn mặt không công khai:** thư mục `uploads/khuon-mat`, `uploads/cham-cong` bị chặn ở `SecurityConfig`;
  chỉ xem qua API có kiểm quyền (chính nhân viên, quản lý, thu ngân).
- **IP máy khách** lấy từ `request.getRemoteAddr()` với `server.forward-headers-strategy=native` (Tomcat chỉ tin
  `X-Forwarded-For` từ proxy trong máy / mạng nội bộ). Khi phát triển, Vite proxy gửi kèm header này (`xfwd: true`).
- **Giới hạn:** mã khuôn mặt và bước "người thật" do trình duyệt tính — người rành kỹ thuật có thể gửi mã giả;
  ảnh được lưu để đối chiếu. Muốn chặt hơn: tính mã ở máy chủ (vd. ONNX) — tốn tài nguyên hơn.

## Dữ liệu của actor khác

Mọi actor dùng chung CSDL `rms_db`. Chức năng của Quản lý nhà hàng đọc dữ liệu do actor khác tạo ra
(ví dụ lịch đặt bàn do Khách hàng đặt). Khi phân hệ đó chưa có, dữ liệu mẫu nằm trong
`src/main/resources/db/dev/` (chỉ nạp ở profile dev). Khi viết phân hệ mới, hãy **dùng lại quy tắc có sẵn** thay vì viết lại —
ví dụ Khách hàng đặt bàn gọi `ReservationRules.validate(...)` để có đúng các kiểm tra trùng lịch,
sức chứa, giờ hoạt động như phía quản lý.
