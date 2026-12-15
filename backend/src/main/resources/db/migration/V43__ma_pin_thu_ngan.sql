-- V43: Mã PIN người đứng máy (14/12/2026).
-- Máy quầy dùng chung một tài khoản (shared_screen = 1). Khi thu tiền, mở ca hay kết ca két, người đứng quầy chọn tên mình
-- trong danh sách thu ngân; bật cấu hình cashier.require_pin thì phải nhập thêm mã PIN 4 số của chính người đó, để phiếu thu
-- ghi đúng người thu. Thu ngân tự đặt PIN ở Cổng nhân viên → Hồ sơ (nhập mật khẩu đăng nhập). Chỉ lưu bản băm BCrypt.

ALTER TABLE users
  ADD COLUMN cashier_pin_hash VARCHAR(100) NULL AFTER approval_code_set_at,
  ADD COLUMN cashier_pin_set_at DATETIME NULL AFTER cashier_pin_hash;

INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, description) VALUES
 ('cashier.require_pin', 'false', 'boolean', 'Máy quầy dùng chung: thu ngân phải nhập mã PIN 4 số của mình khi thu tiền, mở ca, kết ca két');
