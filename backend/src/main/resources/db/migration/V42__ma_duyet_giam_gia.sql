/*
  V42 — Duyệt giảm giá lớn bằng mã của Quản lý (14/12/2026).

  - Thu ngân tự giảm giá tối đa invoice.cashier_max_discount_percent (% tạm tính, mặc định 10).
    Giảm nhiều hơn: Quản lý nhập mã duyệt 6 số của mình ngay tại quầy.
  - Mỗi Quản lý tự đặt mã ở Cấu hình hệ thống → Thanh toán. Chỉ lưu bản băm (bcrypt), giống mật khẩu.
  - Hóa đơn ghi người duyệt (invoices.discount_approved_by); Quản lý duyệt nhận thông báo để phát hiện mã bị lộ.
*/

ALTER TABLE users
  ADD COLUMN approval_code_hash   VARCHAR(100) NULL AFTER password_hash,
  ADD COLUMN approval_code_set_at DATETIME     NULL AFTER approval_code_hash;

ALTER TABLE invoices
  ADD COLUMN discount_approved_by BIGINT UNSIGNED NULL AFTER discount_amount,
  ADD CONSTRAINT fk_inv_discount_approver FOREIGN KEY (discount_approved_by) REFERENCES users(id) ON DELETE SET NULL;

INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, description) VALUES
 ('invoice.cashier_max_discount_percent', '10', 'number', 'Thu ngân tự giảm giá tối đa (% tạm tính); hơn nữa cần mã duyệt của Quản lý');

INSERT IGNORE INTO notification_types (code, name, target_route) VALUES
 ('discount_approval', 'Duyệt giảm giá', NULL);
