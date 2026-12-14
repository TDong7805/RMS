# Cơ sở dữ liệu RMS (MySQL 8.0)

CSDL **không còn tạo bằng tay**. Backend dùng [Flyway](https://documentation.red-gate.com/flyway): mỗi lần khởi động,
Flyway xem bảng `flyway_schema_history` và tự chạy những file SQL chưa chạy. Chỉ cần MySQL đang chạy và
`backend/.env.properties` có mật khẩu đúng; CSDL `rms_db` chưa có thì backend tự tạo.

## Các file

| File | Nội dung | Chạy khi |
|---|---|---|
| `src/main/resources/db/migration/V1__khoi_tao.sql` | 54 bảng, 5 trigger, 7 view + **dữ liệu nền** (vai trò, quyền, cấu hình mặc định, dị nguyên, loại thông báo). Không có tài khoản | Mọi môi trường |
| `src/main/resources/db/migration/V2__phien_dang_nhap.sql` | Bảng `SPRING_SESSION` lưu phiên đăng nhập | Mọi môi trường |
| `src/main/resources/db/migration/V3__mon_an.sql` | Dữ liệu nền cho Món ăn (thẻ AI "Theo mùa"); ghi chú cột ảnh lưu khóa ảnh | Mọi môi trường |
| `src/main/resources/db/migration/V4__chatbot.sql` | Danh mục FAQ thành dữ liệu nền | Mọi môi trường |
| `src/main/resources/db/migration/V5__trigger_kho_cho_phuc_hoi.sql` | Trigger sổ kho bỏ qua khi đang phục hồi bản sao lưu (`@rms_restore = 1`) | Mọi môi trường |
| `src/main/resources/db/migration/V6__duong_dan_quan_ly.sql` | Đường dẫn trang mở từ thông báo chuyển sang `/quan-ly/...` | Mọi môi trường |
| `src/main/resources/db/dev/V1_1__du_lieu_mau.sql` | **Dữ liệu mẫu**: tài khoản (mật khẩu `Rms@2026`), khu vực & bàn, món, kho, ca, FAQ, lịch đặt bàn | Chỉ profile `dev` |
| `src/main/resources/db/dev/V4_1__chatbot_mau.sql` | Thêm FAQ + câu hỏi khách hay hỏi mà bot chưa trả lời được (mô phỏng phân hệ Khách hàng) | Chỉ profile `dev` |
| `src/main/resources/db/dev/V3_3__bai_viet_mau.sql` | 7 bài viết mẫu (có nháp, đã ẩn), chưa có ảnh bìa | Chỉ profile `dev` |
| `src/main/resources/db/dev/V3_2__phan_ca_mau.sql` | Lịch phân ca mẫu từ thứ Hai tuần trước đến hết 2 tuần tới (tính theo ngày tạo CSDL) | Chỉ profile `dev` |
| `src/main/resources/db/dev/V3_1__mon_an_mau.sql` | Thêm món (đủ 25 món), danh mục đang tắt, combo, vài đơn hàng đã hoàn tất (để thử "món đã bán không xóa được") | Chỉ profile `dev` |
| `src/main/resources/db/migration/V20__nhan_vien_phuc_vu_cham_cong_khuon_mat.sql` | Phục vụ đăng nhập được (quyền), khu vực phụ trách theo ca (`shift_assignments.area_id`), bảng `face_profiles`, cột ảnh / IP / độ lệch / phút trễ – sớm của `attendances` (`source = camera`), cấu hình `attendance.*` | Mọi môi trường |
| `src/main/resources/db/migration/V21__thong_bao_cham_cong.sql` | Loại thông báo "Chấm công" | Mọi môi trường |
| `src/main/resources/db/migration/V22__xac_nhan_don_vao_ca.sql` | Món chờ phục vụ xác nhận (`order_items.status = 'unconfirmed'`, `confirmed_by / confirmed_at`, bỏ món `cancel_source = 'waiter'`), cấu hình `order.require_confirm`, `order.confirm_remind_minutes` | Mọi môi trường |
| `src/main/resources/db/migration/V24__website_khach_hang.sql` | Website khách hàng: `website_content` (1 dòng: slogan, danh hiệu, ảnh banner, giới thiệu, mạng xã hội, bản đồ), `gallery_photos` (album), cột `show_on_website` của `dishes` / `dish_categories`, bộ đếm mã đặt bàn `doc_sequences` 'DB' | Mọi môi trường |
| `src/main/resources/db/migration/V27__chatbot_website_khach.sql` | Chatbot trên website khách hàng: `chatbot_config.website_enabled`, `chat_conversations.channel` ('qr' / 'website'; hội thoại website không gắn bàn) | Mọi môi trường |
| `src/main/resources/db/migration/V28__so_do_tang.sql` | Sơ đồ bàn theo tầng: `floors`, `floor_walls`, `areas.floor_id` + vùng khu, vị trí bàn tính trên tầng (đặt V26 lúc làm; đổi V28 khi gộp vì trùng số với migration chatbot) | Mọi môi trường |
| `src/main/resources/db/migration/V29__website_trang_chu_dai.sql` | Trang chủ website dài một trang: lời bếp trưởng + ảnh cạnh form trong `website_content`, bảng `website_features` (món đặc trưng / trải nghiệm) (đặt V27 lúc làm; đổi V29 khi gộp) | Mọi môi trường |
| `src/main/resources/db/dev/V28_1__so_do_tang_mau.sql` | Sơ đồ mẫu 2 tầng, đổi tên khu mẫu (Sảnh chính, Khu gia đình) | Chỉ profile `dev` |
| `src/main/resources/db/dev/V29_1__website_trang_chu_mau.sql` | Bếp trưởng + lá thư (giả), 4 món đặc trưng, 4 trải nghiệm mẫu | Chỉ profile `dev` |
| `src/main/resources/db/dev/V24_1__website_mau.sql` | Nội dung website mẫu của Royal Beef (danh hiệu, link mạng xã hội là giả), album trống | Chỉ profile `dev` |
| `src/main/resources/db/dev/V20_1__phuc_vu_khu_vuc_mau.sql` | Gán khu cho các ca mẫu của phục vụ (nam.hoang, vy.ngo → Tầng 1; phuc.do → Tầng 2; quynh.ly → Sân vườn; binh.vu → Phòng VIP) | Chỉ profile `dev` |
| `backend/database/rms_verify.sql` | 11 phép kiểm tra ràng buộc, tự ROLLBACK | Chạy tay khi cần, trên CSDL phát triển |

## Dữ liệu mẫu 2 tháng (nạp lại được, tính tới hôm nay)

Các file `db/dev` tính ngày theo **lúc tạo CSDL**, nên vài tuần sau số liệu cũ đi. Lệnh dưới **xóa dữ liệu phát sinh**
(đơn, hóa đơn, đặt bàn, ca làm, chấm công, lương, phiếu kho, công nợ, thông báo) rồi **mô phỏng lại 2 tháng tới hôm nay**.
Món, công thức, nguyên liệu, nhà cung cấp, tài khoản, bàn, website giữ nguyên.

```powershell
node backend/database/mau-2-thang/nap-mau.mjs                 # rms_test (mặc định)
node backend/database/mau-2-thang/nap-mau.mjs --db rms_db     # sao lưu rms_db vào backend/backups/ rồi hỏi lại trước khi nạp
node backend/database/mau-2-thang/nap-mau.mjs --chi-ghi x.sql # chỉ ghi câu lệnh ra file
```

- **Tự nạp khi tạo CSDL mới** (từ 14/12/2026, `com.rms.storage.SampleDataAutoLoader`): chạy backend profile `dev` trên một
  CSDL **trống** thì sau khi Flyway tạo xong, backend tự gọi lệnh này một lần (cần Node.js 18+, mất khoảng 1 phút, log có
  dòng `[mẫu 2 tháng]`). Không nạp khi: CSDL đã có bảng (kể cả `rms_db` cũ), tên CSDL bắt đầu bằng `rms_test` (bộ test API
  dùng dữ liệu mẫu cũ), hoặc đặt `RMS_MAU_2_THANG=false`. Không có Node hay nạp lỗi thì backend vẫn chạy với dữ liệu mẫu cũ
  và log ghi lệnh để chạy tay. Muốn số liệu tới hôm nay ở các ngày sau thì vẫn chạy tay lệnh trên.
- CSDL phải ở bản 37 trở lên (chạy backend một lần trước). Thiếu nguyên liệu / công thức mẫu thì lệnh tự bổ sung ("chỉ thêm khi còn thiếu").
- `.\dev.ps1 -ResetTest` tự chạy lệnh này sau khi backend lên.
- Tham số (giờ đông khách, hệ số thứ, cỡ nhóm, đặt trước mấy ngày, mưa) ở `mau-2-thang/tham-so.json`, đo từ dữ liệu nhà hàng thật
  trong `data-raw/` (không đưa lên git, nguồn ở `data-raw/NGUON.txt`). Dữ liệu gốc dùng để bổ sung: `mau-2-thang/ref.json`.
- Cùng một ngày chạy thì ra cùng bộ số. Không dùng cho môi trường thật.

Phần nào của dữ liệu mẫu đang mô phỏng actor chưa làm: xem [docs/du-lieu/DU_LIEU_GIA.md](../../docs/du-lieu/DU_LIEU_GIA.md).

Profile `dev` là mặc định khi chạy `mvn spring-boot:run`, IntelliJ hoặc `dev.bat`. Khi chạy thật (`prod`), thư mục
`db/dev` không được nạp → CSDL chỉ có dữ liệu nền, không ai biết trước mật khẩu nào (xem `docs/trien-khai/TRIEN_KHAI.md`).

## 17/11/2026 — Dữ liệu mẫu đổi sang nhà hàng Royal Beef: PHẢI xóa `rms_db` và chạy lại

Các file dữ liệu mẫu trong `db/dev` (V1_1, V3_1, V3_3, V7_1, V8_1, V9_1, V10_1, V11_1) được **viết lại** cho nhà hàng
bò Úc Royal Beef (38 món, nguyên liệu bò, đơn / hóa đơn lịch sử theo món mới). Vì sửa file đã chạy, backend của CSDL cũ
sẽ báo `Migration checksum mismatch`. Mỗi người trong nhóm làm một lần:

```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "DROP DATABASE IF EXISTS rms_db"
cd backend; mvn spring-boot:run      # Flyway tạo lại toàn bộ (V1 … V16) trong vài giây
```

Ảnh món mẫu: đặt vào `backend/database/seed-images/mon/` theo `danh-sach.csv` (xem README ở đó) rồi chạy backend.

## Sau khi pull bản có Flyway về

- **CSDL `rms_db` đang có (tạo bằng các file SQL cũ, đã chạy `001_dang_nhap.sql`):** không cần làm gì. Lần chạy
  backend đầu tiên Flyway tự nhận CSDL này là đã có V1 + dữ liệu mẫu, chỉ chạy thêm V2.
- **Không chắc CSDL của mình đủ mới / muốn làm lại từ đầu:** xóa CSDL rồi chạy backend:

  ```powershell
  & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "DROP DATABASE IF EXISTS rms_db"
  cd backend; mvn spring-boot:run      # Flyway tạo lại toàn bộ trong vài giây
  ```

Dữ liệu mẫu tính ngày giờ tương đối theo **lúc được tạo**. Muốn có lại lịch đặt bàn "hôm nay", "ngày mai": xóa
`rms_db` và chạy lại backend như trên.

## Muốn thay đổi CSDL (thêm bảng, cột, trạng thái...)

1. **Không sửa file V đã có.** Flyway lưu checksum từng file; sửa file đã chạy thì backend của cả nhóm báo lỗi
   `Migration checksum mismatch` và không khởi động.
2. Tạo file mới trong `db/migration`, số phiên bản lớn hơn file cuối cùng, tên mô tả không dấu:
   `V3__them_bang_hoa_don.sql`, `V4__them_cot_anh_mon.sql`...
3. Dữ liệu **cần cho cả môi trường thật** (quyền mới, loại thông báo mới, cấu hình mặc định) để ngay trong file V đó.
   Dữ liệu **chỉ để demo** cho bảng mới thì để ở `db/dev`, đánh số ngay sau: `V3_1__mau_hoa_don.sql`.
   Trong chú thích `/* … */` **không viết dấu sao đôi ngay sau dấu gạch chéo** (vd. đường dẫn kiểu `/api/x/` + `**`):
   Flyway hiểu là mở chú thích lồng, bỏ qua cả file mà vẫn ghi "thành công" (bảng không được tạo).
4. Chạy backend: Flyway áp dụng file mới. Commit file SQL cùng với code dùng nó.
5. Hai người cùng tạo `V3` trên hai nhánh → người merge sau đổi tên file của mình thành số kế tiếp.

> Lỡ sửa file đã chạy trên máy mình? Hoàn tác thay đổi đó (`git checkout -- <file>`), hoặc xóa `rms_db` để tạo lại.

## Các nhóm bảng

| Nhóm | Bảng chính | Actor |
|---|---|---|
| Phân quyền | `roles`, `permissions`, `role_permissions`, `users`, `customers` | Quản lý |
| Cấu hình | `restaurant_info`, `opening_hours`, `reservation_form_config`, `system_settings`, `backup_*`, `audit_logs` | Quản lý |
| Bàn & đặt bàn | `areas`, `dining_tables`, `reservations` | Khách hàng, Quản lý |
| Thực đơn | `dish_categories`, `dishes`, `allergens`, `ai_tags`, `dish_ingredients` | Quản lý, Khách hàng |
| Kho | `ingredients`, `suppliers`, `purchase_orders`, `stock_transactions`, `supplier_payments` | Quản lý kho, Bếp, Quản lý |
| Gọi món & bếp | `orders`, `order_items`, `service_requests` | Khách hàng, Bếp, Thu ngân |
| Thu ngân | `invoices`, `payments`, `payroll_periods`, `payrolls` | Thu ngân |
| Nhân sự | `shifts`, `shift_assignments`, `attendances` | Quản lý, Thu ngân |
| Nội dung | `posts` | Quản lý |
| Chatbot AI | `ai_model_config`, `chatbot_config`, `faqs`, `combos`, `chat_*`, `unanswered_questions` | Quản lý, Khách hàng |
| Thông báo | `notification_types`, `notifications`, `notification_recipients` | Tất cả |
| Hệ thống | `flyway_schema_history` (Flyway), `SPRING_SESSION*` (phiên đăng nhập) | — không sửa tay |

## Quy ước khi chỉnh sửa (để cả nhóm không lỗi khi ghép)

- Khóa chính và khóa ngoại luôn là `BIGINT UNSIGNED`.
- Tên bảng/cột dùng `snake_case`, tên ràng buộc theo mẫu `fk_…`, `uq_…`, `chk_…`, `ix_…`.
- Thêm actor/quyền: chỉ `INSERT` vào `roles`, `permissions`, `role_permissions` (trong một file V mới).
- Thêm trạng thái: `DROP CHECK chk_…` rồi `ADD CONSTRAINT chk_… CHECK (...)` với danh sách mới.
- Không sửa trực tiếp `ingredients.stock_qty` — luôn ghi qua `stock_transactions`.
- Câu `INSERT INTO stock_transactions` **không được** đọc bảng `ingredients` trong cùng câu lệnh
  (kể cả subquery), nếu không MySQL báo lỗi 1442 do trigger đang ghi vào `ingredients`.
  Hãy `SELECT` lấy `ingredient_id` trước, rồi `INSERT ... VALUES (...)` ở câu riêng.
- Mật khẩu luôn lưu dạng băm bcrypt (backend băm); file SQL không bao giờ chứa mật khẩu thô.
- Hướng dẫn mở rộng chi tiết nằm ở cuối `V1__khoi_tao.sql`.
