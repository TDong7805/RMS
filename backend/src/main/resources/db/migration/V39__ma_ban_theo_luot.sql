-- V39: Mã bàn 4 số theo lượt khách (KT-14, 14/12/2026).
-- Mã QR dán cố định trên bàn nên ai từng chụp được mã cũng gọi được trang của bàn. Khi bật cấu hình
-- qr.require_table_code, khách phải nhập mã 4 số của lượt hiện tại (nhân viên báo khi mở bàn) mới gửi món,
-- hủy món, nhắn nhà hàng hay yêu cầu thanh toán được. Mã sinh ngẫu nhiên lúc mở bàn, hết hiệu lực khi đơn đóng.

ALTER TABLE orders ADD COLUMN table_pin CHAR(4) NULL AFTER code;

-- Đơn đang mở lúc nâng cấp: cấp mã luôn để bật cấu hình là dùng được ngay.
UPDATE orders SET table_pin = LPAD(FLOOR(RAND() * 10000), 4, '0') WHERE status = 'open';

INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, description) VALUES
 ('qr.require_table_code', 'false', 'boolean', 'Khách phải nhập mã bàn 4 số của lượt hiện tại mới gửi món, hủy món, nhắn nhà hàng, yêu cầu thanh toán');
