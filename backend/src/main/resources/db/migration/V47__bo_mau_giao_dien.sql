-- V47: Bỏ chức năng chọn bộ màu giao diện (26/12/2026)
--
-- Khu nhân viên chuyển sang một bộ màu cố định (phong cách steakhouse, viết trong frontend styles/tokens.css),
-- không còn trang Cấu hình → Giao diện. V46 đã chạy trên một số CSDL nên giữ nguyên file V46,
-- ở đây xóa dòng cài đặt nó đã thêm.

DELETE FROM system_settings WHERE setting_key = 'ui.color_theme';
