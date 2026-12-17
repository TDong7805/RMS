# Nguồn ảnh mẫu

Ghi nguồn từng ảnh đặt trong thư mục này (ảnh miễn phí như Pexels / Unsplash không bắt buộc ghi công, nhưng nên ghi
để biết giấy phép).

## Tóm tắt

Ảnh món, ảnh set, ảnh nhóm món, ảnh danh mục và ảnh bìa là **ảnh tạo bằng AI** (Lumina, KlingAI, Magnific) theo prompt
trong [PROMPT_ANH_AI.md](PROMPT_ANH_AI.md); riêng 6 ảnh **logo nước ngọt** là logo / nhãn của chính hãng (quán bán đúng
sản phẩm đó, dùng để khách nhận ra loại khi chọn). Đây là **ảnh minh họa cho bản demo của đồ án**, không phải ảnh chụp
món thật của nhà hàng. Triển khai thật thì Quản lý thay bằng ảnh chụp thật ở trang Món ăn / Danh mục / Nhóm món / Set menu.

- Người tạo: nhóm 2 (bộ ảnh hiện tại tạo ngày 18–19/11/2026; bộ ảnh cũ 17/11/2026 bằng Magnific đã thay).
- Giấy phép: theo điều khoản của từng công cụ đối với tài khoản đã dùng để tạo (Lumina, KlingAI, Magnific). Watermark
  của công cụ đã được xóa / cắt khỏi ảnh. Logo nước ngọt thuộc quyền của các hãng (The Coca-Cola Company — Coca-Cola,
  Coca-Cola Zero, Sprite, Fanta; Công ty Nước giải khát Chương Dương — Sá xị Chương Dương), chỉ dùng để nhận diện sản
  phẩm trong bản demo. Trước khi dùng ngoài phạm vi đồ án, kiểm tra lại điều khoản / quyền sử dụng.

## Chi tiết

| File / thư mục | Nội dung | Nguồn | Ghi chú |
|---|---|---|---|
| `mon/*.jpg` (56 ảnh, danh sách trong [mon/danh-sach.csv](mon/danh-sach.csv)) | 55 món đang bán + Wagyu A5 (món theo mùa) | Tạo bằng AI — Lumina (phần lớn), KlingAI (Wagyu A5) | Phong cách chung: bàn gỗ óc chó tông ấm, ánh sáng tự nhiên, 4:3; mỗi món một dụng cụ đựng / món kèm riêng. Prompt ở PROMPT_ANH_AI.md |
| `mon/nuoc-ngot-*.jpg` (6 ảnh) | Logo Coca-Cola, Coca-Cola Zero, Sprite, Fanta Cam, Fanta Nho, Sá xị Chương Dương | Logo / nhãn chính hãng | Đã đưa về cùng khung vuông 600×600 (nới nền cùng màu cho logo ngang) |
| `nhom/*.jpg` (3 ảnh, [nhom/danh-sach.csv](nhom/danh-sach.csv)) | Thẻ nhóm Vang đỏ Úc, Bia, Nước ngọt có ga | Tạo bằng AI — Lumina | |
| `set/*.jpg` (4 ảnh, [set/danh-sach.csv](set/danh-sach.csv)) | 4 set menu | Tạo bằng AI — Lumina | Bày đủ món của set, góc cao ~60° |
| `danh-muc/*.png` (9 ảnh, [danh-muc/danh-sach.csv](danh-muc/danh-sach.csv)) | Ảnh 9 danh mục cho dải danh mục cong ở trang khách | 8 ảnh: AI — Magnific (lưới 4×2, cắt từng món); "Gọi thêm": AI — Lumina | Cắt vuông, nền trắng tinh để khớp vòng tròn trắng |
| `anh-bia.jpg` | Ảnh bìa trang gọi món: biển hiệu nhung đỏ "ROYAL BEEF" | Tạo bằng AI — Lumina (ảnh tham khảo bố cục: một biển hiệu quán ramen, không sao chép chữ / tên) | Đã xóa watermark; có ảnh bìa thì trang khách không hiện dòng chào |
| `frontend/public/images/site/bep-than/*.webp` (3 ảnh: `song`, `vi`, `dia`) | Ảnh 3 chặng của trang chủ "Bếp than đêm" (miếng bò đã tách nền, PNG trong suốt) | `vi`, `dia`: tạo bằng AI — Dreamina (30/11/2026); `song`: Z-Image Turbo (ComfyUI). Tách nền bằng BEN2 (ComfyUI-RMBG), đã bỏ logo / nhãn AI của Dreamina | Prompt ở [website/PROMPT_ANH_BEP_THAN.md](website/PROMPT_ANH_BEP_THAN.md); thay ảnh thì nén sang WebP, giữ nguyên tên file. Dùng ngoài đồ án cần xem lại điều khoản của Dreamina |
| `frontend/public/images/site/bep-than/` (`dia-pho.webp`, `dia-goi.webp`, `ban-go.webp`) | Bàn xoay chặng Ra đĩa: 2 đĩa món (tách nền) và mặt bàn gỗ tròn | Tạo bằng AI — Dreamina (06/12/2026); mặt bàn còn nhãn AI ở góc ảnh gốc nhưng trang chỉ hiện phần hình tròn bên trong | Prompt ở [website/PROMPT_ANH_BEP_THAN.md](website/PROMPT_ANH_BEP_THAN.md) (Đợt 2). Dùng ngoài đồ án cần xem lại điều khoản của Dreamina |
| `website/ve-chung-toi-bep.png` | Ảnh phần Giới thiệu quán (mốc "Quán") trên trang chủ: đầu bếp nướng bò trên bếp than, nhìn từ sau | Tạo bằng AI (30/11/2026, nhóm 2) | Ảnh mẫu dev: backend tự gắn vào ô ảnh Giới thiệu khi ô đó còn trống. Thay trên CSDL đang chạy thì vào Cấu hình → Website → Giới thiệu |
| `website/dau-trang-khong-gian.jpg` (+ `frontend/public/images/site/hero/khong-gian.webp`) | Ảnh đầu trang chủ: phòng ăn steakhouse sang trọng (gỗ óc chó, ghế da đỏ rượu, tủ rượu, bếp than) | Tạo bằng AI (17/12/2026) theo prompt ở [website/PROMPT_ANH_WEBSITE.md](website/PROMPT_ANH_WEBSITE.md) mục 1; bản gốc 8360 × 4705 px, lưu thu nhỏ 2560 × 1441 px (JPG 594 KB, WebP 312 KB) | Ảnh mẫu dev: backend tự gắn vào ô "Ảnh đầu trang chủ" khi ô đó còn trống. Bản WebP là ảnh mặc định khi chưa cấu hình ảnh |
