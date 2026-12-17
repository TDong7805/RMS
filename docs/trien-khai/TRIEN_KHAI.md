# Triển khai RMS lên máy chủ thật

Toàn bộ hệ thống (API + giao diện) đóng gói thành **một file `rms.jar`**, chạy bằng Java 17, dùng MySQL 8.
Phía trước đặt một reverse proxy (Caddy hoặc Nginx) để có HTTPS.

```
Trình duyệt ──HTTPS──▶ Caddy / Nginx (cổng 443) ──▶ rms.jar (cổng 8080, chỉ mở trong máy) ──▶ MySQL
```

Khác với khi phát triển: không có dữ liệu mẫu, không có tài khoản `Rms@2026`. Cookie đăng nhập chỉ gửi qua HTTPS.
Thiếu cấu hình CSDL thì backend dừng ngay và báo thiếu biến nào.

## 1. Đóng gói (trên máy phát triển)

```powershell
cd frontend
npm ci
npm run build                  # → frontend/dist
cd ../backend
mvn -Pbundle clean package     # → backend/target/rms.jar (đã chứa giao diện)
```

Chạy thử ngay trên máy: `java -jar target/rms.jar --spring.profiles.active=prod` rồi mở http://localhost:8080.
Chạy thử không có HTTPS mà mở bằng địa chỉ IP (vd. từ điện thoại trong cùng mạng) thì đặt thêm `COOKIE_SECURE=false`,
nếu không trình duyệt sẽ không giữ đăng nhập.

## 2. Chuẩn bị máy chủ

- Java 17 (ví dụ Eclipse Temurin 17) và MySQL **8.0.16+**.
- Tạo CSDL và tài khoản MySQL riêng cho ứng dụng (không dùng `root`):

  ```sql
  CREATE DATABASE rms_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'rms'@'localhost' IDENTIFIED BY 'mat-khau-manh-o-day';
  GRANT ALL PRIVILEGES ON rms_db.* TO 'rms'@'localhost';
  ```

- Nếu lần chạy đầu Flyway báo lỗi **1419** khi tạo trigger: MySQL đang bật binary log và tài khoản không phải
  `root` chưa được tạo trigger. Chạy `SET PERSIST log_bin_trust_function_creators = 1;` bằng `root`.
  Với MySQL thuê (AWS RDS, Azure...), đặt tham số này trong phần cấu hình của dịch vụ.

## 3. Cấu hình

Tạo file `.env.properties` **cạnh file `rms.jar`** (chỉ người chạy ứng dụng được đọc, ví dụ `chmod 600`).
Hoặc đặt các biến này làm biến môi trường. Trong file này chỉ dùng **ký tự không dấu**: Java đọc file `.properties`
theo bảng mã ISO-8859-1.

```properties
DB_HOST=localhost
DB_PORT=3306
DB_NAME=rms_db
DB_USER=rms
DB_PASSWORD=mat-khau-manh-o-day

# Chỉ cho lần chạy đầu — tạo tài khoản Quản lý nhà hàng đầu tiên:
RMS_BOOTSTRAP_USERNAME=quanly
RMS_BOOTSTRAP_PASSWORD=MatKhauTam2026
RMS_BOOTSTRAP_EMAIL=quanly@ten-nha-hang.vn
```

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME` | không (mặc định `localhost`, `3306`, `rms_db`) | Địa chỉ MySQL |
| `DB_USER`, `DB_PASSWORD` | **có** | Tài khoản MySQL của ứng dụng |
| `DB_SSL_MODE` | không (mặc định `DISABLED`) | Đặt `REQUIRED` khi MySQL nằm ở máy khác |
| `PORT` | không (mặc định `8080`) | Cổng của `rms.jar` |
| `COOKIE_SECURE` | không (mặc định `true`) | Chỉ đặt `false` khi chạy thử trong mạng nội bộ không có HTTPS |
| `RMS_UPLOAD_DIR` | nên đặt (mặc định thư mục `uploads` nơi chạy jar) | Thư mục lưu ảnh món ăn... Đặt đường dẫn cố định, ví dụ `/var/lib/rms/uploads`, và sao lưu cùng CSDL |
| `RMS_BACKUP_DIR` | nên đặt (mặc định thư mục `backups` nơi chạy jar) | Thư mục chứa bản sao lưu `.zip` của chức năng Sao lưu & Phục hồi, ví dụ `/var/lib/rms/backups` |
| `RMS_BOOTSTRAP_USERNAME`, `_PASSWORD`, `_EMAIL` | lần đầu | Tài khoản quản lý đầu tiên (mật khẩu 8–64 ký tự, có chữ và số) |
| `RMS_CORS_ALLOWED_ORIGINS` | không | Chỉ khi giao diện đặt ở tên miền khác API (mặc định không cần) |

Chế độ chạy thật bật bằng tham số `--spring.profiles.active=prod` khi chạy (hoặc biến môi trường
`SPRING_PROFILES_ACTIVE=prod`), **không** đặt trong `.env.properties`.

## 4. Chạy lần đầu

```bash
java -jar rms.jar --spring.profiles.active=prod
```

1. Flyway tạo toàn bộ bảng và dữ liệu nền (vai trò, quyền, cấu hình mặc định). Log có dòng
   `Đã tạo tài khoản quản lý đầu tiên 'quanly'`.
2. Mở trang web, đăng nhập bằng tài khoản đó → hệ thống bắt đổi mật khẩu ngay. Họ tên mặc định là
   "Quản lý nhà hàng" — sửa lại trong trang Tài khoản.
3. **Xóa 3 dòng `RMS_BOOTSTRAP_*`** khỏi `.env.properties` (để mật khẩu tạm không còn nằm trên máy chủ).
4. Nhập dữ liệu thật: Cấu hình hệ thống (thông tin nhà hàng, giờ mở cửa), Khu vực bàn, Tài khoản nhân viên...

Đã có quản lý rồi thì các biến `RMS_BOOTSTRAP_*` bị bỏ qua; khai báo sai (mật khẩu yếu, email sai) thì backend
dừng và báo lỗi cụ thể.

### Chạy nền, tự khởi động lại (Linux, systemd)

`/etc/systemd/system/rms.service`:

```ini
[Unit]
Description=RMS - quan ly nha hang
After=network.target mysql.service

[Service]
User=rms
WorkingDirectory=/opt/rms
ExecStart=/usr/bin/java -Xms256m -Xmx512m -jar /opt/rms/rms.jar --spring.profiles.active=prod
# Tắt bằng SIGTERM: chờ các request đang chạy xong rồi mới dừng; Java thoát với mã 143.
SuccessExitStatus=143
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now rms
journalctl -u rms -f        # xem log
```

Máy chủ Windows: dùng [NSSM](https://nssm.cc) hoặc WinSW để chạy `java -jar ...` thành Windows Service.

## 5. HTTPS bằng reverse proxy

**Caddy** (tự xin và gia hạn chứng chỉ Let's Encrypt). `Caddyfile`:

```
quanly.ten-nha-hang.vn {
    reverse_proxy localhost:8080
}
```

**Nginx** (chứng chỉ lấy bằng certbot):

```nginx
server {
    listen 443 ssl;
    server_name quanly.ten-nha-hang.vn;
    # ssl_certificate ... ; ssl_certificate_key ... ;  (certbot tự điền)
    client_max_body_size 10m;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

- **Chặn cổng 8080 từ Internet** (tường lửa chỉ mở 80, 443). Backend chỉ tin header `X-Forwarded-*` từ proxy
  **chạy cùng máy** (127.0.0.1 / ::1), nhờ đó nhật ký hoạt động ghi đúng IP người dùng.
- Proxy đặt ở **máy khác** (vd. Nginx trên một máy trong LAN): đặt biến môi trường `RMS_TRUSTED_PROXIES` bằng regex
  IP của đúng máy proxy, vd. `RMS_TRUSTED_PROXIES=192\.168\.1\.10`. Không đặt cả dải (`192\.168\..*`): máy nào trong
  dải cũng tự gửi `X-Forwarded-For` giả được, chấm công từ ngoài quán mà vẫn được tính "đang dùng WiFi quán".
- MySQL cũng chỉ nghe trong máy (`bind-address = 127.0.0.1`) nếu chạy cùng máy chủ.
- Backend đã tự nén gzip (JS, CSS, JSON). Không cần bật thêm nén ở proxy; nếu proxy có bật thì cũng không sao.
- Ảnh thu nhỏ (`/anh-nho/...`) được trả kèm `Cache-Control: immutable` 1 năm. Proxy có bộ đệm thì để nguyên header này.

### Chấm công khuôn mặt trên điện thoại (phục vụ, thu ngân, bếp)

Trình duyệt **chỉ cho mở camera khi trang chạy HTTPS** (hoặc `http://localhost` trên chính máy đó). Mở bằng
`http://192.168.x.x` từ điện thoại thì camera bị chặn — trang "Thông tin của tôi" sẽ báo ngay. Ba cách có HTTPS:

| Cách | Khi nào dùng | Lưu ý |
|---|---|---|
| **VPS + tên miền + Caddy** (mục 5 ở trên) | Chạy thật — khuyên dùng | Chứng chỉ miễn phí, tự gia hạn. Khoảng 100–200k/tháng VPS + ~200k/năm tên miền |
| Máy ở quán + **Cloudflare Tunnel** (`cloudflared`) | Không muốn thuê VPS | Miễn phí, không mở cổng modem; máy ở quán phải bật. `cloudflared` chạy cùng máy nên backend tin `X-Forwarded-For` |
| **ngrok** | Thử nhanh trên điện thoại khi phát triển | Bản miễn phí đổi đường dẫn mỗi lần chạy; không dùng chạy thật |

**Kiểm tra "đang dùng WiFi quán"** (Cấu hình hệ thống → Chấm công → *WiFi của quán*):

- Web chạy trên **máy chủ internet** (VPS, Cloudflare, ngrok): máy chủ chỉ thấy **IP công cộng** của mạng quán, không
  thấy `192.168.x.x`. Đứng ở quán, kết nối WiFi quán, mở trang cấu hình → bấm **Thêm IP hiện tại** → Lưu.
- IP công cộng của mạng gia đình / quán thường **đổi khi khởi động lại modem**: nhân viên báo "cần kết nối WiFi quán"
  dù đang ở quán → quản lý làm lại bước trên. Muốn cố định thì xin nhà mạng IP tĩnh.
- Web chạy **trên máy ở quán** và nhân viên vào bằng địa chỉ trong mạng nội bộ: dùng dải nội bộ, vd. `192.168.1.0/24`.
- Để trống = không kiểm tra WiFi (chỉ kiểm tra khuôn mặt và ca).
- Backend lấy IP thật của máy khách qua `X-Forwarded-For` **chỉ khi** yêu cầu đến từ proxy cùng máy, hoặc từ IP
  khai trong `RMS_TRUSTED_PROXIES` (Tomcat `RemoteIpValve`, `server.tomcat.remoteip.internal-proxies`). Máy khác trong
  LAN gửi kèm header này thì bị bỏ qua, backend dùng IP thật của kết nối. Vẫn **phải chặn cổng 8080 từ internet** —
  nếu không, người ngoài gọi thẳng cổng 8080 không đi qua proxy (IP vẫn đúng, nhưng mất HTTPS).

**Dữ liệu khuôn mặt** là dữ liệu cá nhân nhạy cảm (Nghị định 13/2023/NĐ-CP): nhân viên phải tick đồng ý khi đăng ký;
ảnh chấm công tự xóa sau số ngày cấu hình (mặc định 90); khuôn mặt bị xóa khi xóa tài khoản. Ảnh nằm trong
`RMS_UPLOAD_DIR/khuon-mat` và `RMS_UPLOAD_DIR/cham-cong`, không phục vụ công khai qua `/uploads`, và có trong bản sao lưu —
cất giữ bản sao lưu cẩn thận.

## 6. Cập nhật phiên bản mới

1. Bấm **Sao lưu ngay** trong trang Cấu hình hệ thống (hoặc sao lưu bằng cron, mục 7).
2. Đóng gói `rms.jar` mới (mục 1), chép đè lên máy chủ.
3. `sudo systemctl restart rms`. Flyway tự chạy các file thay đổi CSDL mới (`V3__...`, `V4__...`).
   Phiên đăng nhập lưu trong MySQL nên người đang dùng không bị đăng xuất.

## 7. Sao lưu và phục hồi

### Trong hệ thống (trang Cấu hình hệ thống → Sao lưu & Phục hồi)

> Thư mục `uploads/.anh-nho/` chứa ảnh thu nhỏ tự tạo lại được: không cần sao lưu, xóa đi cũng không mất gì.

- **Tự động theo lịch** (hằng ngày / hằng tuần, giờ chạy, số bản giữ lại) và **Sao lưu ngay**. Mỗi bản là một file
  `.zip` trong `RMS_BACKUP_DIR`, gồm toàn bộ dữ liệu + ảnh tải lên. Chỉ tự xóa bản *tự động* cũ; bản tạo tay giữ nguyên.
- **Phục hồi** chạy an toàn: kiểm tra file trước; tự tạo bản `…-truoc-phuc-hoi.zip` của dữ liệu hiện tại; ghi lại dữ liệu
  trong một giao dịch (lỗi → dữ liệu giữ nguyên); không ghi đè nhật ký hoạt động. Phục hồi nhầm thì phục hồi lại bản
  `truoc-phuc-hoi`.
- Không phục hồi được bản tạo từ phiên bản CSDL **mới hơn** hệ thống đang chạy (cập nhật hệ thống trước).
- File sao lưu chứa dữ liệu khách hàng và mật khẩu đã băm của nhân viên: chỉ quản lý tải được; cất giữ cẩn thận.

Bản sao lưu trong hệ thống nằm **cùng máy chủ** — hỏng ổ đĩa là mất cả hai. Vì vậy vẫn cần **chép ra máy khác**
(chép thư mục `RMS_BACKUP_DIR` hằng ngày, hoặc dùng thêm cron dưới đây).

### Thêm một lớp bằng công cụ của MySQL (khuyên dùng khi chạy thật)

Sao lưu hằng ngày (cron, giữ 30 bản), mật khẩu đặt trong `~/.my.cnf` của người chạy cron:

```bash
# /etc/cron.d/rms-backup  — 2 giờ sáng mỗi ngày
0 2 * * * rms mysqldump --single-transaction --routines --triggers rms_db | gzip > /var/backups/rms/rms_$(date +\%F).sql.gz && find /var/backups/rms -name '*.sql.gz' -mtime +30 -delete
```

Sao lưu cả **thư mục ảnh** (`RMS_UPLOAD_DIR`) — CSDL chỉ lưu tên file ảnh:

```bash
# /etc/cron.d/rms-backup-uploads — 2 giờ 30 mỗi ngày
30 2 * * * rms tar -czf /var/backups/rms/uploads_$(date +\%F).tar.gz -C /var/lib/rms uploads && find /var/backups/rms -name 'uploads_*.tar.gz' -mtime +30 -delete
```

Chép bản sao lưu ra **máy khác** (ổ cứng ngoài, dịch vụ lưu trữ) — hỏng máy chủ thì vẫn còn dữ liệu.
Thỉnh thoảng thử phục hồi vào một CSDL trống để chắc bản sao lưu dùng được:

```bash
mysql -e "CREATE DATABASE rms_restore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
gunzip < /var/backups/rms/rms_2026-11-12.sql.gz | mysql rms_restore_test
```

## 8. Theo dõi

- `https://quanly.ten-nha-hang.vn/actuator/health` trả `{"status":"UP"}` khi ứng dụng và kết nối CSDL bình thường.
  Gắn địa chỉ này vào dịch vụ theo dõi (UptimeRobot, Better Stack...) để được báo khi hệ thống ngừng.
- Log: `journalctl -u rms` (systemd). Lỗi khởi động (thiếu biến, sai mật khẩu MySQL, lỗi Flyway) đều ghi rõ ở đây.

## 9. Kiểm tra trước khi giao cho nhà hàng

- [ ] Mở bằng `https://`, trình duyệt không cảnh báo chứng chỉ.
- [ ] Cổng 8080 và 3306 không truy cập được từ bên ngoài.
- [ ] Tài khoản MySQL của ứng dụng không phải `root`.
- [ ] Đã đổi mật khẩu quản lý đầu tiên và xóa `RMS_BOOTSTRAP_*` khỏi `.env.properties`.
- [ ] Sao lưu tự động đang chạy, đã thử phục hồi được.
- [ ] Mở trang bằng điện thoại qua `https://`, vào "Thông tin của tôi" → Chấm công mở được camera.
- [ ] Cấu hình hệ thống → Chấm công: đã thêm IP WiFi quán (bấm *Thêm IP hiện tại* khi đang ở quán).
- [ ] Nhân viên đã đăng ký khuôn mặt và được duyệt (Quản lý nhân viên → Khuôn mặt chấm công).

## Quên mật khẩu của quản lý duy nhất

Có quản lý khác: người đó vào Tài khoản → Đặt lại mật khẩu. Không còn ai:

1. Khóa tài khoản quản lý cũ bằng SQL: `UPDATE users SET status = 'locked' WHERE username = 'quanly';`
2. Đặt lại `RMS_BOOTSTRAP_*` với **tên đăng nhập và email khác**, khởi động lại → có quản lý mới.
3. Đăng nhập quản lý mới, đặt lại mật khẩu và mở khóa tài khoản cũ (hoặc xóa đi).

## Khi thuê tên miền và máy chủ (danh sách cần làm)

Code **không gắn cứng địa chỉ web** (`localhost` chỉ có trong cấu hình chế độ phát triển), nên khi có tên miền chủ yếu
là cấu hình và thao tác trên trang quản lý, gần như không sửa code. Cần **thuê máy chủ chạy 24/7** (VPS / Cloud Server
Ubuntu 22.04–24.04, từ 2 GB RAM, SSD 20 GB, có quyền root). Gói "Web hosting / cPanel" chỉ chạy PHP, **không** chạy được dự án này.

| # | Việc | Ở đâu |
|---|---|---|
| 1 | Trỏ tên miền về IP máy chủ, cài Caddy để có **HTTPS** (bắt buộc: camera chấm công trên điện thoại chỉ mở qua HTTPS) | Mục 5 |
| 2 | Chạy `SPRING_PROFILES_ACTIVE=prod` (không nạp dữ liệu mẫu có mật khẩu `Rms@2026`), tạo quản lý đầu tiên bằng `RMS_BOOTSTRAP_*`, user MySQL riêng | Mục 3, 4 |
| 3 | `RMS_CORS_ALLOWED_ORIGINS=https://<tên-miền>` — chỉ khi giao diện và API nằm ở hai địa chỉ khác nhau | `.env.properties` |
| 4 | **In lại toàn bộ mã QR trên bàn** từ trang quản lý mở bằng tên miền thật (mã in khi chạy ở máy cá nhân trỏ về `localhost`) | Quản lý → Khu vực bàn |
| 5 | Nhập địa chỉ website, tài khoản ngân hàng thật (mã VietQR trên hóa đơn) | Cấu hình hệ thống |
| 6 | Chấm công: đứng ở quán bấm **Thêm IP hiện tại** (IP công cộng của WiFi quán), nhân viên đăng ký lại khuôn mặt trên điện thoại | Cấu hình → Chấm công |
| 7 | Dán key Gemini vào `backend/.env.properties` **trên máy chủ** (`GEMINI_API_KEY=...`), nên dùng key / gói trả phí của nhà hàng | README |
| 8 | Đặt lịch sao lưu MySQL + thư mục ảnh `uploads` | Mục 7 |

## Chưa sẵn sàng cho chạy thật

Danh sách đầy đủ, kèm cách thay: [DU_LIEU_GIA.md](../du-lieu/DU_LIEU_GIA.md).

- Các phân hệ Quản lý nhà hàng, Thu ngân, Bếp, Kho, Nhân viên phục vụ, trang gọi món QR (kèm chatbot Gemini) và website khách
  đã chạy bằng dữ liệu thật. Còn dùng dữ liệu cố định trong giao diện: menu thanh bên và mục "truy cập gần đây" của ô tìm kiếm.
- Không gửi email / SMS (quên mật khẩu, xác nhận đặt bàn) — cần dịch vụ gửi thư / SMS.
- Chấm công khuôn mặt: bước "quay đầu chứng minh người thật" chạy trên điện thoại nên có thể bị giả bằng video; còn hai lớp
  bảo vệ là WiFi quán và ảnh chụp mỗi lần chấm công. Ảnh khuôn mặt là dữ liệu sinh trắc học (Nghị định 13/2023) — nên có
  văn bản đồng ý của nhân viên.
- Chatbot Gemini: gói miễn phí giới hạn lượt gọi và Google có thể dùng nội dung chat; Google hay ngừng model cũ (đổi tên
  model ở Quản lý Chatbot → Cấu hình). Giới hạn 8 câu / phút / bàn đếm trong bộ nhớ của một máy chủ.
- Tự động sao lưu chạy trong tiến trình backend: chạy nhiều máy chủ cùng lúc thì mỗi máy đều sao lưu (nên bật lịch
  trên một máy hoặc dùng cron).
- Chặn dò mật khẩu (sai 5 lần → chặn 5 phút) đếm trong bộ nhớ: đủ cho một máy chủ; chạy nhiều máy chủ thì mỗi máy đếm riêng.
- Ảnh lưu trên ổ đĩa máy chủ: chạy nhiều máy chủ cùng lúc thì cần chuyển sang S3/R2 (viết thêm một lớp
  `StorageService`, xem `com.rms.storage`).
- Chưa có Docker. Thêm `Dockerfile` khi đã chọn nơi triển khai (máy chủ riêng hay dịch vụ cloud).
