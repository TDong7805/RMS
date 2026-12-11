/* =====================================================================
   V36 — Bỏ các mục website cũ không còn dùng (vòng sửa toàn app, 10/12/2026).

   Website khách đã đổi sang kiểu "Bếp than đêm" (trang chủ 5 mốc + sách thực đơn), nên các mục nhập của trang chủ dài
   kiểu cũ (V24, V29) không còn chỗ hiện. Chủ dự án chốt bỏ hẳn, kèm dọn bảng / cột:
   - Album ảnh (gallery_photos), Món đặc trưng + Trải nghiệm (website_features).
   - Lời bếp trưởng, ảnh cạnh form đặt bàn, mạng xã hội, bản đồ (các cột của website_content).
   Giữ: slogan, danh hiệu, hero_image_url (nay là ảnh bìa sách thực đơn), phần Giới thiệu quán (about_*).
   File ảnh cũ trong thư mục tải lên không xóa ở đây (không còn được tham chiếu).

   Số khách tối đa khi khách tự đặt trên website: 20 → 12, khớp câu lưu ý "Với nhóm trên 12 khách, vui lòng gọi hotline"
   (từ V36 giới hạn này chỉ áp cho website; nhân viên tạo lịch tối đa 50 khách — ReservationRules.STAFF_MAX_GUESTS).
   (Không viết dấu sao đôi sau dấu gạch chéo trong chú thích: Flyway hiểu là mở chú thích lồng và bỏ qua cả file.)
   ===================================================================== */

DROP TABLE IF EXISTS website_features;
DROP TABLE IF EXISTS gallery_photos;

ALTER TABLE website_content
  DROP COLUMN facebook_url,
  DROP COLUMN instagram_url,
  DROP COLUMN tiktok_url,
  DROP COLUMN youtube_url,
  DROP COLUMN zalo_phone,
  DROP COLUMN map_url,
  DROP COLUMN chef_name,
  DROP COLUMN chef_title,
  DROP COLUMN chef_letter,
  DROP COLUMN chef_image_url,
  DROP COLUMN reserve_image_url;

UPDATE reservation_form_config SET max_guests = 12 WHERE id = 1 AND max_guests > 12;

-- Điểm nhấn cũ ghi "8–20 khách" trái với giới hạn 12 khách khi đặt online (chỉ có trong dữ liệu mẫu).
UPDATE website_content
SET about_highlights = REPLACE(about_highlights, 'Phòng VIP riêng cho tiệc 8–20 khách',
                               'Phòng VIP cho tiệc đông người (trên 12 khách gọi đặt trước)')
WHERE id = 1 AND about_highlights LIKE '%Phòng VIP riêng cho tiệc 8–20 khách%';
