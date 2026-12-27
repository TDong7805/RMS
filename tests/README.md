# Kiểm thử API tự động

Bộ kiểm thử gọi thẳng API của backend đang chạy (giống frontend gọi) và đối chiếu kết quả, kể cả dữ liệu trong MySQL.
Mỗi bước in `PASS` / `FAIL`. Hiện có **28 bộ, 1222 bước** (27/12/2026), chạy hết khoảng 3 phút.

Đây là kiểm thử **mức API** (gọi qua HTTP). Ngoài ra có 14 ca JUnit cho các phép tính (`cd backend; mvn test`).

**Tài liệu đầy đủ** (danh mục từng bộ, quy ước API được kiểm, hướng dẫn từng bước, xử lý sự cố, cách viết bộ mới): [docs/kiem-thu/KIEM_THU_API.md](../docs/kiem-thu/KIEM_THU_API.md).

Kiểm thử bằng **Postman**: bộ request nhập sẵn ở `tests/postman/` (49 request, 81 kiểm tra), xem mục B10 của tài liệu trên.

## Cách chạy

Kiểm thử **tạo / sửa / xóa dữ liệu**, nên luôn chạy trên CSDL test riêng `rms_test`, không bao giờ trên `rms_db` (bộ kiểm thử tự từ chối nếu thấy `rms_db`).

1. Tạo lại `rms_test` và chạy backend test ở cổng riêng (PowerShell, thư mục gốc). Backend chính ở 8080 vẫn chạy bình thường:

   ```powershell
   mysql -u root -p -e "DROP DATABASE IF EXISTS rms_test"
   Remove-Item -Recurse -Force backend\uploads-test, backend\backups-test -ErrorAction SilentlyContinue
   cd backend; $env:DB_NAME='rms_test'; $env:PORT='8081'; $env:RMS_UPLOAD_DIR='uploads-test'; $env:RMS_BACKUP_DIR='backups-test'; mvn spring-boot:run
   ```

2. Chờ dòng `Started RmsApplication`, mở cửa sổ khác và chạy kiểm thử:

   ```bash
   RMS_API=http://localhost:8081 node tests/run-all.mjs           # chạy tất cả
   RMS_API=http://localhost:8081 node tests/run-all.mjs kho       # chỉ các bộ có tên chứa "kho"
   RMS_API=http://localhost:8081 node tests/api/03-thu-ngan.mjs   # một bộ, xem chi tiết từng bước
   ```

   Cuối cùng in bảng tổng kết; có bước không đạt thì mã thoát là 1.

**Không bao giờ** trỏ `RMS_API` vào backend đang dùng `rms_db`: các bước chỉ gọi API (không đụng mysql) vẫn sửa dữ liệu của backend đó dù đã đặt `RMS_TEST_DB`.

**Muốn chạy lại thì làm lại bước 1.** Các bộ dựa vào dữ liệu mẫu ban đầu (số món, mã món kế tiếp, bàn trống…), nên chạy lần hai trên dữ liệu đã bị sửa sẽ báo sai. Khởi động lại backend cũng xóa các bộ đếm chống dò mã và giới hạn đặt bàn công khai, vốn giữ trong bộ nhớ.

Yêu cầu: Node.js 18+, MySQL client (`mysql.exe` của MySQL 8.0; bộ kiểm thử dùng nó để chuẩn bị / đối chiếu dữ liệu). Mật khẩu MySQL đọc từ `backend/.env.properties`, không in ra.

### Biến môi trường (không bắt buộc)

| Biến | Mặc định | Dùng khi |
|---|---|---|
| `RMS_API` | `http://localhost:8080` | backend chạy ở cổng khác (thường là 8081) |
| `RMS_TEST_DB` | `rms_test` | backend dùng CSDL test tên khác |
| `RMS_UPLOADS` | `backend/uploads-test` | backend lưu ảnh ở thư mục khác (để kiểm file ảnh được tạo / xóa) |
| `MYSQL_BIN` | MySQL 8.0 trên Windows, hoặc `mysql` trong PATH | mysql.exe nằm chỗ khác |
| `MYSQL_USER`, `MYSQL_PWD` | đọc trong `backend/.env.properties` | không có file đó |

## Các bộ kiểm thử

28 bộ, đánh số 01–29 (không có 19). Danh mục đầy đủ kèm số bước và thời gian chạy ở mục A4 của [docs/kiem-thu/KIEM_THU_API.md](../docs/kiem-thu/KIEM_THU_API.md). Dòng đầu mỗi file ghi mã kịch bản liên quan trong [docs/kiem-thu/KICH_BAN_TEST.md](../docs/kiem-thu/KICH_BAN_TEST.md) (kịch bản thử bằng tay qua giao diện).

| Nhóm | Bộ |
|---|---|
| Đăng nhập, phân quyền | 01 |
| Gọi món QR, bếp, thu ngân | 02, 03, 05, 12, 14, 23, 24, 26, 29 |
| Hóa đơn, tiền | 21, 25, 27, 28 |
| Kho | 04 (công thức), 06, 20, 22 |
| Quản lý nhà hàng | 07, 08, 09, 10, 11, 16, 18 |
| Phục vụ, chấm công, lương | 04, 13 |
| Đặt bàn, website khách | 15, 17 |

## Cấu trúc

```
tests/
├── run-all.mjs        chạy lần lượt tests/api/*.mjs, in tổng kết
├── lib/env.mjs        cấu hình chung: địa chỉ API, CSDL test, sql(), fakeClockIn(), openAllDay(), topUpKitchen()
├── api/               các bộ kiểm thử (đánh số theo thứ tự chạy)
├── fixtures/          file mẫu dùng khi kiểm thử (Excel / CSV chấm công; make_att_files.py tạo lại chúng)
└── postman/           bộ request Postman và chay-thu.mjs (chạy collection không cần Postman)
```

## Khi sửa / thêm chức năng

- Đổi hành vi một API → sửa bước tương ứng trong bộ kiểm thử, chạy lại cho hết `FAIL`. Luật nghiệp vụ đổi thì ghi ngày đổi trong chú thích.
- Đổi dữ liệu mẫu (`backend/src/main/resources/db/dev`) → các bước đếm số lượng / mã món có thể phải sửa theo.
- Thêm chức năng mới → thêm file `tests/api/NN-ten.mjs` (số kế tiếp hiện là 30), dòng đầu ghi `// [NN-ten.mjs] mã kịch bản: nội dung`, import từ `../lib/env.mjs`, in mỗi bước `PASS tên` hoặc `FAIL tên — chi tiết`. Cập nhật mục A4 của tài liệu kiểm thử và file này.

> Bộ 05 có một bước cần phiếu đặt bàn mẫu trong 2 giờ tới. Chạy sau khoảng 21 giờ (khi dữ liệu mẫu không còn phiếu đặt trong ngày) thì bước này báo FAIL "không có"; đó là do giờ chạy, không phải lỗi.
