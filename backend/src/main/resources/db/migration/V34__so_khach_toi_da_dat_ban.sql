-- V34 (04/12/2026): cấu hình form đặt bàn mặc định tự mâu thuẫn (danh sách lỗi nội bộ 03/12, mục 8):
-- form cho chọn tới 20 khách (max_guests mặc định ở V1) nhưng lời nhắn mặc định ghi "Với nhóm trên 12 khách, vui lòng
-- gọi hotline" (phòng VIP lớn nhất cũng chỉ 12 khách). Đưa số khách tối đa về 12.
-- Chỉ sửa khi cấu hình vẫn là mặc định (20 khách + đúng lời nhắn cũ): Quản lý đã tự đổi thì giữ nguyên.

UPDATE reservation_form_config
SET max_guests = 12
WHERE id = 1
  AND max_guests = 20
  AND min_guests <= 12
  AND notice = 'Nhà hàng giữ bàn tối đa 15 phút sau giờ hẹn. Với nhóm trên 12 khách, vui lòng gọi hotline.';
