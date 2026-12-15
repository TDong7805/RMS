# Dữ liệu giả còn lại trong hệ thống

File này ghi lại **mọi chỗ chưa dùng dữ liệu thật**: chỗ nào, vì sao, và cần gì để thay.
Khi làm xong một phần ở đây, **xóa dòng tương ứng**. Khi thêm dữ liệu giả mới, **ghi vào đây**.

Có hai loại, khác nhau hoàn toàn:

| Loại | Nằm ở đâu | Mất khi tải lại trang? | Có khi chạy thật? |
|---|---|---|---|
| **A. Dữ liệu giả ở giao diện** | Một phần `frontend/src/api` (thư mục `src/mocks` đã bỏ 14/12/2026) | Có — thao tác không lưu đi đâu | Có (đây là phần cần làm tiếp) |
| **B. Dữ liệu mẫu trong CSDL** | `backend/src/main/resources/db/dev` | Không — lưu thật trong MySQL | **Không** — chỉ nạp ở profile `dev` |

Tìm nhanh trong code:

```bash
grep -rn "BACKEND-TODO\|FAKE-DATA" frontend/src      # loại A
ls backend/src/main/resources/db/dev                  # loại B
```

---

## A. Dữ liệu giả ở giao diện (chưa có backend)

| Trang / chức năng | File | Vì sao còn giả | Cần gì để thay |
|---|---|---|---|
| **Ô tìm kiếm — "Trang truy cập gần đây"** | `lib/page-index.ts` (`*RecentPaths`), `api/search.ts` | Chỉ là tiện ích giao diện | Có thể lưu vào `localStorage` của trình duyệt; không cần backend |

**Không phải dữ liệu giả** (cấu hình giao diện, giữ nguyên được): cấu trúc menu bên trái (`lib/nav-menu.ts`), danh sách
trang cho ô tìm kiếm (`*PageSuggestions` trong `lib/page-index.ts`). Hai file này trước nằm ở `src/mocks/menu.ts` và
`src/mocks/notifications.ts`; `lib/mock.ts` (lớp lỗi, ngày giờ, kiểm tra SĐT / ảnh) đổi tên thành `lib/common.ts`.

## B. Dữ liệu mẫu trong CSDL (chỉ khi phát triển)

Các file trong `db/dev` chỉ chạy ở profile `dev`. Khi chạy thật (`prod`) CSDL **không** có dữ liệu này.
Một phần là dữ liệu demo bình thường, một phần **mô phỏng dữ liệu mà actor chưa làm sẽ tạo ra** — phần này cần chú ý
khi làm actor đó.

| File | Nội dung | Mô phỏng actor nào | Lưu ý khi làm actor đó |
|---|---|---|---|
| **`backend/database/mau-2-thang/nap-mau.mjs`** (lệnh nạp lại, `-ResetTest` tự chạy) | **Dữ liệu mẫu 2 tháng tính tới hôm nay** — THAY phần phát sinh của các dòng V3_1 (8 đơn), V3_2, V10_1, V11_1, V12_1, V8_1, V9_1, V35_1 và tồn đầu kỳ / thông báo của V7_1 bên dưới: ~22 bàn/ngày (thứ 6–7 ~28, ngày mưa bớt), 2–4 khách, ~1,2 triệu/hóa đơn, mọi đơn có số khách; ~20% bàn đặt trước + lịch hủy / không đến + lịch 7 ngày tới; bán món trừ kho theo công thức; Kho chuyển vào bếp mỗi ca, lập phiếu mua theo lịch giao của từng nhà cung cấp, nhận đủ / thiếu / trễ, trả nợ hằng tuần (còn nợ tuần gần nhất), kiểm kê hằng tuần (1 bị từ chối, 1 chờ duyệt), Lá lốt mua ở chợ, T-bone hết vì Phương Nam ngừng; ca làm + chấm công khớp ca (phục vụ chấm khuôn mặt, khu khác Excel), 2 dòng quên chấm ra, kỳ lương tháng trước đã chốt; hôm nay T03 / VIP01 / SV01 đang có khách như V10_1. Tham số đo từ `data-raw/` (Pizza, Recruit, Open-Meteo) ở `tham-so.json` | **Khách hàng**, **Thu ngân**, **Bếp**, **Kho**, **Phục vụ** | Chạy lại trước demo / khi đưa lên mạng để số liệu tới hôm nay. Với `rms_db`: tự sao lưu rồi hỏi lại |
| `V1_1__du_lieu_mau.sql` | Tài khoản mẫu (mật khẩu `Rms@2026`, email @royalbeef.vn), khu vực & bàn, 8 danh mục món, 6 nguyên liệu bò đầu tiên + tồn đầu kỳ, 2 nhà cung cấp, ca làm, 3 FAQ | — (demo) | — |
| `V1_1__du_lieu_mau.sql` | **26 lịch đặt bàn** quanh ngày tạo CSDL | **Khách hàng** (đặt qua website), **Thu ngân** (nhập tại quầy) | Từ V24: website khách hàng (`/dat-ban`) **tạo lịch thật** qua `POST /api/public/reservations` (dùng chung `ReservationRules.validate`, mã `DB-…` nối tiếp lịch mẫu). Lịch mẫu chỉ còn để có số liệu demo |
| `V28_1__so_do_tang_mau.sql` | Sơ đồ theo tầng: **đổi tên khu mẫu** "Tầng 1" → **Sảnh chính**, "Tầng 2" → **Khu gia đình**; Tầng 1 (12 × 7 ô: Sảnh chính, Sân vườn có hàng rào, góc quầy thu ngân), Tầng 2 (10 × 6 ô: Khu gia đình, Phòng VIP có vách ngăn); vị trí 12 bàn mẫu, vùng khu, tường | — (demo) | Dùng thật: Quản lý → Sơ đồ bàn → Thêm tầng / khu, Sửa sơ đồ (vẽ lại tường, vùng, kéo bàn) |
| `V29_1__website_trang_chu_mau.sql` | Trang chủ website (E1): **bếp trưởng "Trần Minh Khôi" + lá thư (giả)**, 4 **món đặc trưng** (Wagyu A5 sốt vang, Tomahawk bò Úc, Lẩu shabu Wagyu, Set steak cho 2 người), 4 **trải nghiệm** (Tiệc sinh nhật, Tiếp khách & tiệc công ty, Bữa tối hẹn hò, Rượu vang & bò). Ảnh gắn từ `seed-images/website/` (ảnh AI, chưa có thì nền tối); 5 ảnh `khong-gian-*` vào album | — (demo) | Dùng thật: Cấu hình → Website (Lời từ bếp trưởng, Món đặc trưng, Trải nghiệm, album) |
| `V24_1__website_mau.sql` | Nội dung website khách hàng: slogan, **danh hiệu "Michelin Selected 2026" (giả)**, đoạn giới thiệu, 4 điểm nhấn, link mạng xã hội `…/royalbeef.demo` (không có thật), Zalo, link Google Maps. **Album ảnh để trống** (repo chưa có ảnh không gian quán) | — (demo) | Dùng thật: sửa ở Cấu hình hệ thống → Website khách hàng; tải ảnh album ở đó (website hiện "Album đang được cập nhật" khi trống) |
| `V1_1__du_lieu_mau.sql` | 11 nhân viên thêm (có người bị khóa, chưa đổi mật khẩu) | — (demo trang Tài khoản) | — |
| `V3_1__mon_an_mau.sql` | **Thực đơn Royal Beef: 55 món đang bán** (bò Úc hiện đại + món Việt, 9 danh mục: 8 danh mục ở V1_1 + **"Gọi thêm"** đặt cuối — khoai nghiền, salad, bánh mì bơ tỏi, 3 sốt, bò nhúng, rau nấm, bún; đồ uống có thêm nước suối, vang chai, 6 loại nước ngọt), danh mục "Món theo mùa" đang tắt + 1 món ngừng bán (Wagyu A5). Ảnh món gắn từ `backend/database/seed-images` (xem dòng dưới) | — (demo) | Đổi thực đơn mẫu thì cả nhóm xóa `rms_db` (Flyway báo sai checksum) |
| `backend/database/seed-images/` (chỉ dev, `SeedImageLoader`) | Ảnh mẫu: ảnh món (`mon/danh-sach.csv`, 56 ảnh, tạo bằng AI theo phong cách bàn gỗ óc chó; nước ngọt dùng logo hãng), **ảnh danh mục** (`danh-muc/`), **ảnh nhóm món** (`nhom/`), **ảnh set** (`set/`), ảnh bìa `anh-bia.jpg` (biển hiệu nhung đỏ "ROYAL BEEF") — nguồn ghi ở `NGUON_ANH.md`, prompt ở `PROMPT_ANH_AI.md` | — (demo) | Ảnh chỉ gắn khi CSDL chưa có ảnh (Quản lý đổi ảnh thì không bị gắn đè) |
| `V3_1__mon_an_mau.sql` | **8 đơn hàng đã hoàn tất** (`orders`, `order_items`) trong 7 ngày qua | **Khách hàng** (gọi món qua QR), **Thu ngân** | Hóa đơn / thanh toán của 8 đơn này được thêm ở `V11_1` |
| `V3_2__phan_ca_mau.sql` | Lịch phân ca 21 ngày quanh ngày tạo CSDL | — (demo) | **Chưa có chấm công** (`attendances`) — Thu ngân tính lương sẽ cần |
| `V3_3__bai_viet_mau.sql` | 7 bài viết của Royal Beef (có nháp, đã ẩn), chưa có ảnh bìa | — (demo) | — |
| `V4_1__chatbot_mau.sql` | Thêm 4 FAQ | — (demo) | — |
| `V19_1__nhom_mon_set_mau.sql` | **3 nhóm món** (Vang đỏ Úc: ly / chai; Bia: thủ công / tươi; Nước ngọt có ga: 6 loại) và **4 set menu** bán trên thực đơn (Steak cho 2 người 1.390k, Tomahawk chia sẻ 2.390k, Lẩu nhóm 4 người 1.090k, Bữa trưa văn phòng 199k bán 10:30–14:00) — thay 3 combo gợi ý cũ, Chatbot dùng chính các set này | — (demo) | Quản lý sửa ở Món ăn → Nhóm món / Set menu |
| `V34_1__bo_sung_mon_mau_thieu.sql` | **Bổ sung 17 món MA040–MA056** (vang chai, nước suối, 6 loại nước ngọt, danh mục "Gọi thêm" đứng trước "Món theo mùa"), gắn nhóm và thêm món còn thiếu vào 3 set. Chỉ thêm khi còn thiếu: CSDL tạo mới (đã đủ từ V3_1 / V19_1) không đổi gì | — (demo) | Dành cho CSDL dev đã chạy V3_1 bản cũ 39 món (vd. `rms_db`). Không bổ sung công thức món và dữ liệu Kho |
| `V10_1__dat_mon_mau.sql` | 3 bàn đang có khách (T03, VIP01, SV01) với món ở đủ trạng thái (chờ / đang làm / đã xong / đã mang ra / bếp hủy "Hết nguyên liệu"), T-bone tạm hết hôm nay (khớp kho hết T-bone) | **Khách hàng** (gọi món qua QR), **Bếp** | Chưa có hóa đơn — thu ngân lập hóa đơn và thu tiền được cho các đơn này |
| `V11_1__hoa_don_mau.sql` | ~63 ngày lịch sử bán hàng (khoảng 690 đơn, hóa đơn đã thanh toán, tiền mặt / thẻ / chuyển khoản), yêu cầu của khách đã xử lý, 2 yêu cầu đang chờ hôm nay (T03, VIP01), món bán chạy (phở bò, bò lúc lắc, ribeye, striploin, lẩu giấm, bún bò, cơm lúc lắc, burger), món từ 300.000đ mỗi dòng 1 phần, **tài khoản nhận tiền giả** Vietcombank 1234567890 – NHA HANG ROYAL BEEF | **Khách hàng**, **Thu ngân** (để Dashboard Doanh thu / Món ăn và danh sách hóa đơn có số liệu demo) | Chỉ chạy ở môi trường dev. Dùng thật: sửa tài khoản ở Cấu hình hệ thống → Thanh toán |
| `V12_1__cham_cong_mau.sql` | Chấm công từ ngày 1 tháng trước đến hôm qua cho mọi nhân viên đang hoạt động trừ Quản lý (nghỉ khoảng 1 ngày / tuần, ca sáng / tối, nguồn Excel), 2 dòng "Thiếu giờ ra" trong tháng này, **kỳ lương tháng trước đã chốt** (phụ cấp mẫu cho linh.tran) | **Thu ngân** (nhập chấm công, chốt lương) | Kỳ tháng trước đã chốt nên chấm công tháng trước không sửa được. Muốn thử chốt lương: sửa 2 dòng thiếu giờ ra trước |
| `V35_1__ban_mon_tru_kho_mau.sql` | **1 phiếu chuyển vào bếp "Chuyển đầu ca (dữ liệu mẫu)"**: một nửa tồn (làm tròn xuống 3 số lẻ) của mọi nguyên liệu đang dùng có trong công thức món chuyển từ Kho chính sang Bếp & quầy, để món có công thức gọi được ngay. Nguyên liệu tồn 0 (Lá lốt, T-bone, Wagyu A5) không có ở bếp → Bò cuốn lá lốt, T-bone, Wagyu tự hiện Hết, Set Lẩu nhóm 4 người bị ẩn | **Kho** (lập phiếu chuyển đầu ca) | Dùng thật: lúc bật tính năng toàn bộ tồn ở Kho chính, Kho tự lập phiếu chuyển. Bộ dữ liệu mẫu 2 tháng thay phiếu này bằng phiếu chuyển mỗi ca; Lá lốt mua ở chợ nên có hàng |
| `V9_1__kho_xuat_kiem_ke_mau.sql` | 9 phiếu xuất 10 ngày gần đây (cho bếp, hủy hư hỏng / hết hạn, khác), 3 phiếu kiểm kê (đã duyệt, bị từ chối, chờ duyệt) kèm thông báo, 4 lần thanh toán NCC. Sinh bằng `backend/database/kho-seed/gen-v9_1.mjs` | Xuất cho bếp: **Bếp** (sau này có thể tự trừ kho theo món đã bán) | — |
| `V8_1__kho_phieu_mua_mau.sql` | 8 phiếu mua ở đủ trạng thái (đã nhận đủ có thuế / giảm giá / chi phí khác, nhận một phần rồi kết thúc, nhận một phần + trễ hạn, chưa nhận, đã hủy, nháp), các phiếu nhập tương ứng, 1 phiếu nhập không phiếu và 1 thông báo trễ hạn. Sinh bằng `backend/database/kho-seed/gen-v8_1.mjs` | — (demo) | Thanh toán mẫu nằm ở V9_1 |
| `V7_1__kho_mau.sql` | Kho: **106 nguyên liệu** (thịt bò Úc các phần, rau củ, bánh / sợi, sữa / phô mai, gia vị, nước chấm, sốt pha sẵn, đồ uống; NL001–NL006 từ V1_1; Ba chỉ bò Mỹ đang ngừng dùng; Lá lốt chưa nhập; Wagyu A5 theo mùa = 0), 6 nhà cung cấp (NCC006 Phương Nam ngừng → T-bone hết hàng), 106 liên kết giá + lịch sử đổi giá, tồn đầu kỳ 35 ngày trước. Sinh bằng `backend/database/kho-seed/gen-v7_1.mjs` | — (demo) | — |
| `V7_1__kho_mau.sql` | **Công thức định lượng** (`dish_ingredients`) cho **đủ 56 món** (đã gồm nước chấm đi kèm, sốt kèm steak mặc định Tiêu đen) — bảng chi tiết ở `docs/du-lieu/CONG_THUC_DINH_LUONG.md`; giá vốn trung bình khoảng 40% giá bán | **Bếp** (khai báo định lượng) | Bếp sửa / xóa ở trang **Công thức** (`/bep/cong-thuc`); khu Kho chỉ hiển thị |
| `V7_1__kho_mau.sql` | **8 thông báo mẫu** (5 tồn kho gửi Kho + Quản lý, 3 đặt bàn gửi Quản lý) | Đặt bàn: **Khách hàng** (đặt qua website) | Thông báo kho đã sinh thật khi tồn giảm qua mức tối thiểu. Thông báo đặt bàn cũng đã sinh thật khi khách đặt trên website (`PublicReservationService`) |
| `V4_1__chatbot_mau.sql` | **6 câu hỏi khách hay hỏi mà bot chưa trả lời được** | **Khách hàng** (chat với bot) | Bot ghi / cộng dồn `unanswered_questions` mỗi khi không trả lời được |
| `V20_1__phuc_vu_khu_vuc_mau.sql` | **Gán khu vực phụ trách** cho các ca phục vụ đã phân ở V3_2: nam.hoang, vy.ngo → Tầng 1 (nay là Sảnh chính), phuc.do → Tầng 2 (nay là Khu gia đình), quynh.ly → Sân vườn, binh.vu → Phòng VIP | **Quản lý** (phân ca kèm khu) | Dùng thật: Quản lý → Quản lý ca làm, chọn khu khi phân ca. Khu không ai trong ca thì yêu cầu gọi nhân viên báo về quầy thu ngân |
| `V30_1__tai_khoan_man_hinh_chung_mau.sql` | **2 tài khoản màn hình chung** (mật khẩu `Rms@2026`): `khu.thu.ngan` (máy POS quầy thu ngân), `khu.bep` (màn hình bếp) | — (demo) | Dùng thật: Quản lý → Tài khoản → Thêm, chọn vai trò Thu ngân / Nhân viên bếp và bật "Màn hình chung". Tài khoản riêng của thu ngân / bếp chỉ vào Cổng nhân viên |
| `V42_1__ma_duyet_mau.sql` | **Mã duyệt giảm giá `246810`** của Quản lý `tuan.nguyen` (chỉ lưu bản băm) | **Quản lý** (duyệt giảm giá tại quầy) | Dùng thật: mỗi Quản lý tự đặt mã ở Cấu hình hệ thống → Thanh toán → Giảm giá tại quầy |
| `V43_1__ma_pin_mau.sql` | **Mã PIN đứng quầy**: `linh.tran` `1357`, `khoa.le` `2468` (chỉ lưu bản băm). Cấu hình "Thu ngân nhập mã PIN" vẫn tắt | **Thu ngân** (máy quầy dùng chung) | Dùng thật: mỗi thu ngân tự đặt PIN ở Cổng nhân viên → Hồ sơ; Quản lý bật ở Cấu hình hệ thống → Thanh toán → Mã PIN thu ngân |

Các file `db/dev` tính ngày giờ theo **lúc tạo CSDL**. Từ 14/12/2026, CSDL dev mới tạo (trừ `rms_test*`) được backend tự nạp
bộ mẫu 2 tháng một lần ngay sau khi tạo (cần Node.js). Những ngày sau, muốn số liệu bán hàng / kho / chấm công tới hôm nay: chạy
`node backend/database/mau-2-thang/nap-mau.mjs` (xem `backend/database/README.md`), không cần xóa CSDL.

## C. Chưa có (không giả, nhưng còn thiếu)

Hiện không còn mục nào. Hai mục trước đây đã có:

- Cấu hình mô hình AI: trang Chatbot AI → phần cấu hình Gemini (`features/chatbot/AiModelCard.tsx`). API key không lưu trong CSDL, chỉ lưu tên biến môi trường.
- Tin tức trên website khách hàng: trang `/tin-tuc`, lấy bài đã xuất bản từ bảng `posts`.
