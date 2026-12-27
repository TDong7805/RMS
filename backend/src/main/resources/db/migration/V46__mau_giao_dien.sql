-- V46: Bộ màu giao diện khu nhân viên (26/12/2026)
--
-- Quản lý chọn bộ màu trong Cấu hình → Giao diện; áp cho mọi máy ở các khu dùng chung bộ màu
-- (Quản lý, Kho, Thu ngân, Phục vụ, Cổng nhân viên). Trang đăng nhập luôn một màu cố định.
-- Giá trị hợp lệ do backend kiểm (com.rms.auth.AppearanceController): cham, do-ruou, xanh-rung,
-- xanh-bien, than-chi, tim-man. Giá trị lạ thì giao diện dùng "cham".

INSERT INTO system_settings (setting_key, setting_value, value_type, description) VALUES
 ('ui.color_theme', 'cham', 'string', 'Bộ màu giao diện khu nhân viên');
