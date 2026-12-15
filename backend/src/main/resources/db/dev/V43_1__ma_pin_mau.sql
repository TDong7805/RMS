-- V43_1 (chỉ dev): mã PIN mẫu cho thu ngân để thử ngay khi bật "Thu ngân nhập mã PIN".
-- linh.tran: 1357 · khoa.le: 2468 (bản băm BCrypt). Cấu hình cashier.require_pin vẫn để tắt như bản chạy thật.
UPDATE users SET cashier_pin_hash = '$2a$10$xZzHZDEWau3irVl3ryhhy.rM/wGD3mHDf14wRKVziNEc.7OFFiotK', cashier_pin_set_at = NOW()
 WHERE username = 'linh.tran';
UPDATE users SET cashier_pin_hash = '$2a$10$SQebxiUIhw9YXcpgdWYGfO2rOk0F0aeWgJNn1j27FQZ4PIv3mgmcC', cashier_pin_set_at = NOW()
 WHERE username = 'khoa.le';
