# Tài liệu kiểm thử API – RMS (Royal Beef)

- **Cập nhật:** 27/12/2026, mã nguồn nhánh `main` (gồm các thay đổi chưa commit ngày 27/12), migration tới V47.
- **Quy mô:** 28 bộ kiểm thử, **1222 bước**, chạy hết khoảng 3 phút. Backend có 310 API (đếm theo `@GetMapping`, `@PostMapping`, … trong mã nguồn).
- **Kết quả gần nhất (27/12/2026, `rms_test` tạo mới):**
  - Bộ API: 1222/1222 bước đạt, log backend không có `ERROR`.
  - JUnit: 14/14 đạt.
  - Bộ Postman: 81/81 kiểm tra đạt.

Tài liệu gồm hai phần:
- **Phần A** mô tả bộ kiểm thử: kiểm gì, cách kiểm và quy ước API được kiểm.
- **Phần B** là hướng dẫn từng bước để tự chạy, đọc kết quả, xử lý sự cố và viết thêm bộ mới.

Tài liệu liên quan:
- [tests/README.md](../../tests/README.md): tóm tắt ngắn cho người đã quen.
- [KICH_BAN_TEST.md](KICH_BAN_TEST.md): kịch bản kiểm thử **bằng tay** qua giao diện.
- `tests/postman/`: bộ request Postman nhập sẵn (xem mục B10).

---

# PHẦN A. MÔ TẢ BỘ KIỂM THỬ API

## A1. Mục đích và phạm vi

Bộ kiểm thử gọi thẳng API của backend đang chạy qua HTTP, giống cách frontend gọi. Sau mỗi lần gọi, bộ kiểm hai thứ:
1. **Phản hồi:** mã HTTP, nội dung JSON, lỗi hiện ở ô nào (`fields`).
2. **Dữ liệu trong MySQL**, đọc trực tiếp bằng `mysql.exe`. Ví dụ: tồn kho sau khi bán món, trạng thái bàn sau khi thu tiền, dòng nhật ký đã ghi chưa.

| Trong phạm vi | Ngoài phạm vi |
|---|---|
| Nghiệp vụ của mọi khu: Quản lý, Thu ngân, Bếp, Kho, Phục vụ, khách gọi món QR, website khách | Giao diện (bố cục, chữ, màu): xem kịch bản kiểm thử bằng tay |
| Phân quyền theo vai trò và theo khu (401 / 403) | Nhận diện khuôn mặt thật (cần camera): bộ 13 dùng mã khuôn mặt giả lập |
| Kiểm tra dữ liệu đầu vào (422 kèm ô lỗi) | Trợ lý AI Gemini thật: bộ 14 tắt Gemini để không phụ thuộc mạng và khóa API |
| Luật nghiệp vụ (409): đơn khóa khi đã lập hóa đơn, hóa đơn đã thanh toán không hủy… | Hiệu năng, tải lớn |
| Chống dò mã, giới hạn tần suất (429), gửi đồng thời | Trình duyệt, điện thoại cụ thể |
| Dữ liệu sinh ra trong CSDL (trigger kho, giá vốn, công nợ, lương) | |

Ngoài bộ API còn có **kiểm thử đơn vị JUnit** cho các phép tính thuần (14 ca, xem mục B8).

## A2. Cách bộ kiểm thử làm việc

```
tests/
├── run-all.mjs     chạy lần lượt tests/api/*.mjs theo thứ tự tên, in bảng tổng kết
├── lib/env.mjs     cấu hình chung và hàm tiện ích (sql, fakeClockIn, openAllDay…)
├── api/            28 bộ kiểm thử, đánh số theo thứ tự chạy (01 … 29)
├── fixtures/       file mẫu: Excel / CSV chấm công (make_att_files.py tạo lại)
└── postman/        bộ request Postman và script chạy thử không cần Postman (mục B10)
```

- Mỗi bộ là một script Node.js độc lập, không dùng thư viện ngoài (chỉ `fetch` có sẵn của Node 18+).
- **Đăng nhập:** mỗi bộ đăng nhập bằng tài khoản mẫu (mật khẩu `Rms@2026`) và giữ cookie `RMS_SESSION` riêng cho từng người. Nhờ vậy một bộ đóng được nhiều vai cùng lúc: khách, thu ngân, bếp, Quản lý.
- **Mỗi bước in một dòng:**
  - `PASS <tên bước>` khi đạt.
  - `FAIL <tên bước> — <phản hồi thực tế>` khi không đạt.
  - Script thoát mã 1 nếu có bước không đạt.
- **`run-all.mjs`:**
  - Đếm số dòng `PASS` / `FAIL` của từng bộ.
  - Bộ bị dừng giữa chừng (lỗi chương trình) mà chưa in `FAIL` nào vẫn tính là 1 bước không đạt.
  - Cuối cùng in bảng tổng kết; có bước không đạt thì thoát mã 1.
- **Chuẩn bị dữ liệu:**
  - Phần lớn dữ liệu được tạo qua API.
  - Những việc API không làm được, bộ làm bằng SQL qua hàm `sql()`, ví dụ giả lập nhân viên đã chấm công vào ca, đổi giờ mở cửa.
  - Bộ nào đổi cấu hình hệ thống thì tự trả lại như cũ khi xong.

### Tài khoản dùng trong kiểm thử (dữ liệu mẫu, mật khẩu `Rms@2026`)

| Tài khoản | Vai trò | Ghi chú |
|---|---|---|
| `tuan.nguyen` | Quản lý | Mã duyệt giảm giá mẫu `246810` |
| `linh.tran`, `khoa.le` | Thu ngân (tài khoản riêng) | PIN mẫu `1357`, `2468` |
| `khu.thu.ngan` | Màn quầy thu ngân dùng chung | Thu tiền phải chọn người thu |
| `hung.pham`, `khu.bep` | Bếp (riêng / màn chung) | |
| `thao.bui` | Kho | |
| `nam.hoang`, `phuc.do` | Phục vụ | Phải vào ca mới được ghi |
| (không đăng nhập) | Khách | Trang QR `/api/public/qr/{token}/…`, website `/api/public/site/…` |

Từ 27/12/2026, tài khoản cá nhân chỉ giữ một nơi đăng nhập: đăng nhập ở trình duyệt mới thì phiên cũ nhận 401. Tài khoản màn dùng chung (`khu.thu.ngan`, `khu.bep`) vẫn đăng nhập cùng lúc trên nhiều máy. Vì vậy mỗi bộ giữ một phiên cho mỗi tài khoản cá nhân và không đăng nhập lại tài khoản đó ở phiên khác giữa chừng.

### Hàm dùng chung trong `tests/lib/env.mjs`

| Hàm / hằng | Việc làm |
|---|---|
| `BASE` | Địa chỉ backend (`RMS_API`) |
| `sql(câu)` | Chạy câu SQL trên CSDL test, trả về giá trị của dòng cuối. Câu chỉ đọc mà nhận về rỗng thì tự hỏi lại một lần, vì `mysql.exe` trên Windows thỉnh thoảng trả rỗng |
| `fakeClockIn(['cashier','kitchen',…])` | Giả lập nhân viên các vai trò đã vào ca (lượt chấm công ghi chú `Vào ca (kiểm thử)`). Chỉ phục vụ bắt buộc vào ca mới được ghi (`WaiterGuard`, trả 409). Màn quầy và màn bếp dùng chung không bị chặn; với thu ngân, lượt vào ca dùng cho các bước về người đang trong ca, ví dụ danh sách người đứng máy |
| `fakeClockOut()` | Xóa các lượt vào ca giả lập |
| `topUpKitchen(dishIds, phần)` | Bảo đảm kho Bếp & quầy đủ nguyên liệu cho số phần của các món, vì các bộ chạy trước gọi món làm bếp cạn dần. Ghi qua `stock_transactions` (nhập kho chính nếu thiếu, rồi chuyển lên bếp), không sửa tồn trực tiếp |
| `openAllDay('tên')` | Mở cửa 00:00–23:59 cả 7 ngày để gửi món QR được vào ban đêm; tự trả giờ cũ khi bộ kết thúc |
| `localDate(n)` | Ngày `yyyy-mm-dd` theo giờ máy, lệch n ngày |
| `FIXTURES`, `UPLOADS`, `OUT` | Thư mục file mẫu, thư mục ảnh của backend test, thư mục tạm |

## A3. Quy ước API được kiểm

Mọi bộ đều kiểm theo các quy ước sau. Frontend dựa vào đúng các quy ước này.

| Tình huống | Mã HTTP | Nội dung phản hồi |
|---|---|---|
| Thành công | 200 (204 khi xóa) | JSON. Id dạng chuỗi, thời gian ISO-8601 UTC. Danh sách phân trang có dạng `{items, total, page, pageCount}` |
| Dữ liệu nhập sai | 422 | `{"message", "fields": {"tên ô": "lỗi"}}`. Bộ kiểm cả **ô nào** báo lỗi, ví dụ `items.0.qty` |
| Trái luật nghiệp vụ | 409 | `{"message"}`, ví dụ "Hóa đơn đã thanh toán, không thể hủy" |
| Sai định dạng khác | 400 | `{"message"}` |
| Không tìm thấy (kể cả API đã gỡ) | 404 | `{"message"}` |
| Chưa đăng nhập | 401 | |
| Không đủ quyền | 403 | Theo tiền tố URL (`/api/thu-ngan/**`, `/api/bep/**`, `/api/kho/**`, `/api/phuc-vu/**`, `/api/toi/**`; còn lại chỉ Quản lý) |
| Thử quá nhiều lần | 429 | Đăng nhập, mã bàn, đặt bàn công khai, chatbot |
| Lỗi máy chủ | 500 | **Không được xảy ra.** Bất kỳ 500 nào cũng là lỗi |

## A4. Danh mục 28 bộ kiểm thử

"Bước" là số bước đạt ở lần chạy 27/12/2026. "Giây" là thời gian chạy của bộ đó trong lần chạy ấy.

| Bộ | Chức năng được kiểm | Bước | Giây |
|---|---|---:|---:|
| `01-dang-nhap-phan-quyen` | Đăng nhập, phân quyền theo khu, đổi mật khẩu, phiên. Sai mật khẩu báo số lần thử còn lại (4, 3, 2, 1), lần thứ 5 tạm chặn 5 phút theo cặp tên + IP. Tài khoản cá nhân chỉ một nơi đăng nhập, màn dùng chung thì không giới hạn | 36 | 4 |
| `02-dat-mon-bep` | Khách gọi món QR; bếp bắt đầu / xong / đã lấy / hủy món / báo món tạm hết; luồng SSE `/api/bep/stream` | 33 | 4 |
| `03-thu-ngan` | Nhắn nhà hàng (Nhờ mở bàn, giới hạn tin, nhắn dồn → 429), yêu cầu thanh toán, hủy món / đơn, chuyển bàn, lập hóa đơn, thanh toán, số liệu Dashboard | 93 | 8 |
| `04-cham-cong-luong-cong-thuc` | Nhập chấm công từ Excel / CSV, kỳ lương, công thức định lượng, kiểm tra nguyên liệu | 61 | 3 |
| `05-mo-ban` | Mở bàn, đóng bàn, tự đóng bàn trống, khách đặt trước đến | 20 | 63 |
| `06-kho` | Nguyên liệu, nhà cung cấp, phiếu mua, nhập / xuất, kiểm kê, công nợ, ngày sai định dạng → 422 | 59 | 2 |
| `07-tai-khoan` | Tài khoản nhân viên: thêm, sửa, khóa, xóa | 41 | 2 |
| `08-mon-an` | Món ăn, danh mục, ảnh món (thêm / đổi / xóa file), thực đơn AI | 83 | 5 |
| `09-bai-viet` | Bài viết | 40 | 3 |
| `10-ca-lam` | Ca làm việc, phân công | 42 | 3 |
| `11-chatbot` | Cấu hình chatbot, FAQ, câu hỏi chưa giải đáp | 26 | 1 |
| `12-nhom-mon-set` | Nhóm món, set menu: gửi set, chia giá, hủy set, bếp, hóa đơn, ẩn set ngoài giờ / khi món con hết | 42 | 11 |
| `13-phuc-vu-cham-cong` | Phục vụ (khu vực theo ca, gọi món hộ, xác nhận món, ghép bàn, SSE `/api/phuc-vu/stream`), "Nhờ mở bàn" chỉ báo chuông màn quầy thu ngân, chấm công khuôn mặt (đăng ký, duyệt, WiFi quán, ảnh riêng tư), phiếu lương cá nhân | 116 | 9 |
| `14-tro-ly-goi-mon` | Trợ lý gọi món trên trang QR (theo luật): ngân sách, số người, cay / chay / dị ứng, set | 42 | 2 |
| `15-website-khach` | Website khách: thông tin, thực đơn, album, nội dung trang chủ, đặt bàn trực tuyến, giới hạn 5 lượt / IP / 10 phút, chatbot website | 65 | 3 |
| `16-so-do-tang` | Sơ đồ bàn theo tầng: tầng, vùng khu, tường, lưu sơ đồ | 27 | 2 |
| `17-dat-ban-thu-ngan` | Đặt bàn ở quầy thu ngân: thêm, sửa, hủy, không đến, khách đến → mở bàn. Thông báo đặt bàn qua website có đường dẫn `/thu-ngan?lich=<id>`, xem một lịch theo id (`GET /api/thu-ngan/reservations/{id}`, 404 khi không có, phục vụ gọi → 403) | 28 | 2 |
| `18-quan-ly-xem-so-lieu` | Quản lý chỉ xem hóa đơn, món hủy, chấm công, lương, tồn kho (ghi → 403) | 21 | 1 |
| `20-kho-huy-xuat-nhan-du` | Nhận hàng giá thực tế / nhận dư, hủy phiếu xuất | 43 | 2 |
| `21-sua-loi-kiem-thu` | Lỗi đợt kiểm thử 07/12 (KT-01…16). KT-03 đổi ngày 19/12: hóa đơn đã thanh toán không hủy, không giảm giá, kể cả Quản lý (API hủy của Quản lý đã gỡ → 404) | 40 | 4 |
| `22-ban-mon-tru-kho` | Bán món tự trừ kho (Kho chính / Bếp & quầy), "Chỉ còn n phần", hủy món cộng lại kho | 43 | 2 |
| `23-nhan-nha-hang` | Nhắn nhà hàng: giới hạn tin, tự trả lời, lượt khách mới | 13 | 1 |
| `24-ma-ban` | Mã bàn 4 số theo lượt khách (header `X-Table-Code`), sai mã báo số lần còn lại, sai 5 lần → 429 trong 10 phút | 30 | 1 |
| `25-ket-ca` | Mở ca / kết ca két, tiền phải có, lệch két phải có lý do; hóa đơn đã thu không hủy được nên tiền đã thu trong ca luôn được tính | 42 | 4 |
| `26-huy-mon-dang-lam` | Hủy món bếp đang làm / đã xong, hao hụt nguyên liệu | 24 | 2 |
| `27-ma-duyet-giam-gia` | Giảm giá vượt mức thu ngân cần mã duyệt của Quản lý, chống dò mã, hóa đơn 0 đ | 45 | 6 |
| `28-ma-pin-thu-ngan` | Mã PIN người đứng máy quầy chung, chặn khi sai 5 lần | 50 | 6 |
| `29-chong-gui-mon-trung` | Chống gửi món trùng (`submitId`, V45): gửi lại, gửi đồng thời, mã sai dạng | 17 | 3 |
| **Tổng** | | **1222** | **≈ 160** |

Ghi chú:
- Không có bộ số 19; số này đã bỏ.
- Dòng đầu mỗi file ghi tên bộ và mã kịch bản liên quan trong [KICH_BAN_TEST.md](KICH_BAN_TEST.md).
- Thời gian bộ 05 thay đổi nhiều giữa các lần chạy (khoảng 12–65 giây), vì bộ chờ backend tự đóng bàn trống.

### Thay đổi so với lần cập nhật 21/12/2026 (1212 bước)

| Bộ | Thay đổi | Bước |
|---|---|---:|
| `01` | Thêm 2 bước kiểm lời báo số lần thử còn lại và 4 bước "một nơi đăng nhập" cho tài khoản cá nhân và màn dùng chung | 30 → 36 |
| `17` | Thêm 4 bước: đường dẫn trong thông báo đặt bàn, API xem một lịch | 24 → 28 |
| `13` | Bước "Nhờ mở bàn" đổi theo luật mới: màn quầy thu ngân nhận thông báo ở chuông, phục vụ và tài khoản thu ngân riêng không nhận | 116 |
| `03` | Chờ 3,7 giây thay vì 3,1 giây trước bước "gõ tự do": giờ tin nhắn lưu làm tròn tới giây nên chờ sát 3 giây có lúc bị 429 | 93 |
| `05`, `12` | Gọi `topUpKitchen` trước khi gọi món, để không trượt khi bếp đã cạn do các bộ chạy trước | không đổi |
| `21`, `25` | Bỏ các bước Quản lý hủy hóa đơn đã thanh toán, thay bằng bước kiểm là không hủy được | không đổi |
| `24` | Kiểm lời báo số lần còn lại và lời báo khi bị chặn | không đổi |

### Chức năng chưa có bước kiểm tự động

Các phần sau có trong mã nguồn nhưng bộ API chưa kiểm. Hiện chỉ thử bằng tay qua giao diện:
- Luồng SSE thông báo `GET /api/notifications/stream` (Quản lý, Kho, cổng nhân viên) và sự kiện `notification` trên luồng thu ngân / phục vụ.
- Tín hiệu "change" gửi tới Quản lý và Kho, và tín hiệu gửi tới thu ngân khi lịch đặt bàn được thêm, sửa hoặc đổi trạng thái.

## A5. Ví dụ một bước kiểm thử

Trích từ bộ 29: khách gửi lại cùng giỏ món sau lỗi mạng thì món không bị thêm lần hai.

```js
r = await pub(token + '/orders', { items: line, submitId: A });           // lần đầu
ok('gửi giỏ lần đầu (có submitId) → 200', r.status === 200 && r.body.items.length === 1, r);
const after1 = itemCount();                                              // đếm món trong MySQL
r = await pub(token + '/orders', { items: line, submitId: A });           // gửi lại cùng mã
ok('gửi lại cùng mã → không thêm món, vẫn 1 lượt', itemCount() === after1 && batches() === 1, { n: itemCount(), b: batches() });
```

Mỗi bước gồm **tên bước** (đọc là hiểu kết quả mong đợi), **điều kiện đạt** (mã HTTP + nội dung + dữ liệu trong CSDL) và **giá trị in ra khi không đạt** (để tìm lỗi nhanh).

---

# PHẦN B. HƯỚNG DẪN THỰC HIỆN KIỂM THỬ API

## B1. Nguyên tắc an toàn (bắt buộc đọc)

> [!WARNING]
> Bộ kiểm thử **tạo, sửa và xóa dữ liệu**. Chỉ chạy trên CSDL test riêng `rms_test`, **không bao giờ** chạy trên `rms_db` hay CSDL thật.

- `env.mjs` tự dừng nếu `RMS_TEST_DB=rms_db`. Nhưng các bước chỉ gọi API vẫn sửa dữ liệu của backend mà `RMS_API` trỏ tới. Vì vậy **không bao giờ** đặt `RMS_API` vào backend đang dùng `rms_db` hay máy chủ thật.
- Chạy backend test ở **cổng riêng (8081)**, thư mục ảnh riêng (`uploads-test`) và thư mục sao lưu riêng (`backups-test`). Backend chính ở cổng 8080 vẫn chạy bình thường.
- Không chép mật khẩu MySQL vào lệnh hay tài liệu. Bộ kiểm thử tự đọc mật khẩu từ `backend/.env.properties` và không in ra.

## B2. Chuẩn bị (làm một lần)

| Cần có | Kiểm tra bằng lệnh |
|---|---|
| Node.js 18 trở lên | `node -v` |
| JDK 17 trở lên, Maven 3.9 trở lên | `java -version`, `mvn -v` |
| MySQL 8.0.16 trở lên, có `mysql.exe` | `mysql --version`. Nếu không nằm trong PATH thì bộ tự tìm `C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe` |
| File `backend/.env.properties` | Chép từ `.env.properties.example`, điền `DB_USER`, `DB_PASSWORD` |

Không cần `npm install` cho bộ kiểm thử, vì bộ không dùng thư viện ngoài.

## B3. Các bước chạy kiểm thử

### Bước 1. Tạo CSDL test mới

Bộ kiểm thử dựa vào **dữ liệu mẫu ban đầu**: số món, mã kế tiếp, bàn trống, tài khoản mẫu. Vì vậy **trước mỗi lần chạy phải xóa `rms_test` và thư mục ảnh test**. Flyway sẽ tạo lại từ đầu khi backend khởi động.

PowerShell, chạy ở thư mục gốc dự án:

```powershell
mysql -u root -p -e "DROP DATABASE IF EXISTS rms_test"
Remove-Item -Recurse -Force backend\uploads-test, backend\backups-test -ErrorAction SilentlyContinue
```

### Bước 2. Chạy backend test (cổng 8081, CSDL `rms_test`)

PowerShell, cửa sổ thứ nhất. Cửa sổ này giữ nguyên trong lúc chạy kiểm thử:

```powershell
cd backend
$env:DB_NAME='rms_test'; $env:PORT='8081'; $env:RMS_UPLOAD_DIR='uploads-test'; $env:RMS_BACKUP_DIR='backups-test'
mvn spring-boot:run
```

Chờ tới dòng `Started RmsApplication in … seconds` (khoảng 30–45 giây lần đầu). Phía trên dòng đó, log có `Migrating schema rms_test to version "47 - bo mau giao dien"`.

### Bước 3. Chạy kiểm thử

Mở cửa sổ thứ hai, ở thư mục gốc dự án.

**PowerShell:**

```powershell
$env:RMS_API='http://localhost:8081'; $env:RMS_TEST_DB='rms_test'
node tests/run-all.mjs                         # chạy cả 28 bộ (khoảng 3 phút)
node tests/run-all.mjs kho                     # chỉ các bộ có tên chứa "kho"
node tests/api/03-thu-ngan.mjs                 # một bộ, in từng bước PASS / FAIL
```

**Git Bash:**

```bash
RMS_API=http://localhost:8081 RMS_TEST_DB=rms_test node tests/run-all.mjs
```

Có thể ghi kết quả ra file để lưu: `node tests/run-all.mjs > ket-qua-api.txt 2>&1`.

### Bước 4. Đọc kết quả

Trong lúc chạy, mỗi bộ in một dòng tóm tắt. Bước nào không đạt thì in kèm ngay bên dưới:

```
=== 03-thu-ngan.mjs: 93 đạt, 0 không đạt — 9.1s
```

Cuối cùng là bảng tổng kết:

```
──────── Tổng kết ────────
✓ 01-dang-nhap-phan-quyen.mjs              30 đạt    0 không đạt
…
✓ 29-chong-gui-mon-trung.mjs               17 đạt    0 không đạt

1222 bước đạt, 0 bước không đạt (28 bộ).
```

- `✓`: cả bộ đạt. `✗`: bộ có bước không đạt.
- Dòng `FAIL` có dạng `FAIL <tên bước> — <phản hồi thực tế>`. Phần sau dấu `—` là mã HTTP và nội dung máy chủ trả, dùng để tìm nguyên nhân.
- **Xem thêm log backend** ở cửa sổ thứ nhất: lần chạy đạt không được có dòng `ERROR`. Có `ERROR` là có lỗi máy chủ, kể cả khi mọi bước đều đạt.

### Bước 5. Dọn dẹp

- Dừng backend test bằng `Ctrl + C` ở cửa sổ thứ nhất.
- `rms_test` lúc này đã bị sửa. **Muốn chạy lại thì quay về Bước 1.**

## B4. Biến môi trường

| Biến | Mặc định | Đặt khi |
|---|---|---|
| `RMS_API` | `http://localhost:8080` | Backend test chạy ở cổng khác. Thường đặt `http://localhost:8081` |
| `RMS_TEST_DB` | `rms_test` | Backend test dùng CSDL tên khác. Lưu ý tên biến là `RMS_TEST_DB`, **không phải** `RMS_DB` |
| `RMS_UPLOADS` | `backend/uploads-test` | Backend lưu ảnh ở thư mục khác (các bộ 08, 09, 13, 15 kiểm file ảnh được tạo và xóa) |
| `MYSQL_BIN` | MySQL 8.0 trên Windows hoặc `mysql` trong PATH | `mysql.exe` nằm chỗ khác |
| `MYSQL_USER`, `MYSQL_PWD` | Đọc trong `backend/.env.properties` | Không có file đó |

## B5. Xử lý sự cố thường gặp

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Hàng loạt bộ `FAIL` ngay bước đăng nhập, `fetch failed` | Backend test chưa chạy xong, hoặc sai cổng `RMS_API` | Chờ dòng `Started RmsApplication`, kiểm lại `RMS_API` |
| Nhiều bước đếm số lượng / mã kế tiếp sai lệch | Chạy lần hai trên `rms_test` đã bị sửa | Làm lại Bước 1 và Bước 2 |
| Bộ 15 báo 429 ở bước đặt bàn | Giới hạn 5 lượt đặt bàn / IP / 10 phút tính trong bộ nhớ backend; lần chạy trước đã dùng hết | Khởi động lại backend test, hoặc chờ 10 phút |
| Bước gọi API nhận 401 "đăng nhập ở máy khác" | Có người đăng nhập cùng tài khoản cá nhân vào backend test giữa lúc chạy (ví dụ mở giao diện trỏ vào backend test) | Không dùng tài khoản mẫu trên backend test trong lúc chạy; chạy lại trên CSDL mới |
| Bộ 01 / 24 / 27 / 28 bị chặn ngay từ đầu (429) | Bộ đếm chống dò mã còn giữ từ lần chạy trước | Khởi động lại backend test |
| Lỗi `Không chạy kiểm thử trên rms_db` | `RMS_TEST_DB=rms_db` | Dùng `rms_test` |
| `mysql: command not found` hoặc bộ dừng ở `sql()` | Không tìm thấy `mysql.exe` | Đặt `MYSQL_BIN` tới đường dẫn đầy đủ |
| Bước kiểm file ảnh không đạt | `RMS_UPLOADS` không khớp thư mục ảnh của backend test | Đặt `RMS_UPLOADS` đúng thư mục (mặc định `backend/uploads-test`) |
| Bộ 05 có một bước "không có phiếu đặt bàn" khi chạy khuya | Bước cần phiếu đặt bàn mẫu trong 2 giờ tới | Do giờ chạy, không phải lỗi ứng dụng. Chạy lại vào ban ngày |
| Thỉnh thoảng một bước đọc CSDL trả rỗng | `mysql.exe` trên Windows hiếm khi trả rỗng | `sql()` đã tự hỏi lại một lần. Vẫn gặp thì chạy lại bộ đó trên CSDL mới |
| Backend không khởi động: `Port 8081 already in use` | Backend test cũ chưa tắt | Tắt tiến trình đang giữ cổng: `netstat -ano \| findstr :8081` rồi `taskkill /PID <số> /F` |
| Flyway báo `checksum mismatch` | Một file `V*.sql` cũ đã bị sửa | Không sửa file V cũ; trả file về như cũ, thay đổi mới đặt ở file V mới |

## B6. Khi sửa hoặc thêm chức năng

- **Đổi hành vi một API:** sửa bước tương ứng trong bộ kiểm thử, chạy lại tới khi hết `FAIL`. Không xóa bước chỉ để cho đạt. Nếu luật nghiệp vụ đổi, viết lại bước theo luật mới và ghi ngày đổi trong chú thích (xem KT-03 trong bộ 21).
- **Đổi dữ liệu mẫu** (`backend/src/main/resources/db/dev`): các bước đếm số lượng hoặc mã kế tiếp có thể phải sửa theo.
- **Thêm chức năng:** thêm bộ mới (mục B7). Cập nhật bảng A4 trong tài liệu này và `tests/README.md`.
- **Trước khi commit:** chạy cả 28 bộ trên `rms_test` tạo mới. Kết quả phải là 0 bước không đạt và log backend không có `ERROR`.

## B7. Viết một bộ kiểm thử mới

1. Đặt tên `tests/api/NN-ten-chuc-nang.mjs`, với NN là số kế tiếp (hiện tại là 30).
2. Dòng đầu ghi `// [NN-ten.mjs] mô tả, mã kịch bản, ngày`. Vài dòng sau đó ghi các ý chính mà bộ kiểm.
3. Bộ phải **tự dọn dữ liệu** của mình (hủy đơn, xóa bản ghi thử) và **trả lại cấu hình** đã đổi.

Khung mẫu:

```js
// [30-vi-du.mjs] Mô tả chức năng (Vxx, dd/mm/yyyy).
import { BASE, sql, fakeClockIn, openAllDay } from '../lib/env.mjs';

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT'), patch: call('PATCH'), del: call('DELETE') };
}

fakeClockIn(['cashier', 'kitchen']);           // nếu bộ có thao tác của thu ngân / bếp
const ql = await login('tuan.nguyen');

let r = await ql.get('/api/dishes?page=1');
ok('Quản lý xem danh sách món → 200', r.status === 200 && Array.isArray(r.body.items), r);
r = await ql.post('/api/dishes', { name: '' });
ok('thiếu tên món → 422 tại ô name', r.status === 422 && r.body?.fields?.name, r);
ok('không tạo bản ghi nào', sql("SELECT COUNT(*) FROM dishes WHERE name=''") === '0');

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
```

Mỗi chức năng nên có các loại bước sau:
- **Luồng đúng:** 200, phản hồi đúng, dữ liệu trong CSDL đúng.
- **Dữ liệu sai:** 422, kiểm đúng tên ô lỗi, và **không ghi gì** vào CSDL.
- **Trái luật nghiệp vụ:** 409 kèm câu báo lỗi (kiểm bằng biểu thức chính quy, ví dụ `/đã thanh toán/`).
- **Phân quyền:** vai trò khác gọi vào thì 403; chưa đăng nhập thì 401.
- **Đồng thời:** với chức năng có giới hạn hoặc chống trùng, gửi nhiều yêu cầu cùng lúc bằng `Promise.all`.
- **Tác dụng phụ:** nhật ký (`audit_logs`), thông báo (`notifications`), tồn kho (`stock_transactions`).

## B8. Kiểm thử đơn vị JUnit (phép tính)

Ngoài bộ API, backend có 14 ca JUnit cho các phép tính thuần, không cần CSDL:

| Lớp kiểm thử | Nội dung | Số ca |
|---|---|---:|
| `ordering/InvoiceMathTest` | Tiền hóa đơn: mức thu ngân tự giảm, tổng cộng, % giảm, VAT đã gồm trong giá; độ dễ đoán của mã duyệt / PIN | 5 |
| `payroll/PayrollMathTest` | Thực lãnh = giờ × lương giờ + cơ bản + phụ cấp − khấu trừ, không âm; làm tròn số giờ | 3 |
| `warehouse/StockCostTest` | Giá vốn bình quân gia quyền khi nhập kho, tiền phiếu mua (giảm giá, thuế, chi phí khác), đơn giá theo hệ số đổi | 6 |

Chạy:

```powershell
cd backend; mvn test
```

Kết quả mong đợi: `Tests run: 14, Failures: 0, Errors: 0`.

## B9. Mẫu ghi kết quả một lần kiểm thử

| Mục | Nội dung |
|---|---|
| Ngày, người chạy | |
| Mã nguồn (commit) | `git log --oneline -1` |
| Môi trường | Backend 8081, CSDL `rms_test` tạo mới, migration tới V… |
| JUnit | …/14 đạt |
| Bộ API | … bước đạt, … không đạt (28 bộ) |
| Bộ Postman | …/81 kiểm tra đạt |
| Log backend | Có / không có `ERROR` |
| Bước không đạt | Tên bộ, tên bước, phản hồi thực tế, nhận định (lỗi ứng dụng / lỗi bộ kiểm thử / do môi trường) |

## B10. Bộ Postman

`tests/postman/` có bộ request để gọi thử từng API bằng tay trong Postman:

| File | Nội dung |
|---|---|
| `RMS.postman_collection.json` | 49 request, 81 kiểm tra (`pm.test`), chia thành các thư mục đánh số (00. Chuẩn bị, 01. Đăng nhập và phân quyền, 02. Quản lý nhà hàng, …) |
| `RMS-test.postman_environment.json` | Biến môi trường. `baseUrl` mặc định trỏ tới backend test |
| `tao-collection.mjs` | Script sinh lại file collection |
| `chay-thu.mjs` | Chạy cả collection không cần Postman hay Newman, in `PASS` / `FAIL` như bộ `tests/api` |

Dùng trong Postman: Import hai file `.json`, chọn môi trường `RMS-test`, rồi chạy từng request hoặc cả collection bằng Runner. Postman tự giữ cookie `RMS_SESSION` sau request đăng nhập.

Chạy không cần Postman, cũng chỉ trên backend test:

```bash
RMS_API=http://localhost:8081 node tests/postman/chay-thu.mjs
```

Kết quả 27/12/2026: `81 PASS, 0 FAIL`. Bộ Postman chạy được sau bộ `tests/api` trên cùng CSDL, nhưng vẫn phải là `rms_test`.
