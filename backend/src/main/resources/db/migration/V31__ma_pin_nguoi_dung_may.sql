-- Đợt Thu ngân (04/12/2026): mã PIN 4 số của từng người để chọn "người đứng máy" ở màn thu ngân dùng chung
-- và để quản lý duyệt tại quầy (giảm giá lớn, hoàn tiền, khách bỏ về). PIN băm bằng BCrypt như mật khẩu.
-- Sai 5 lần liền → khóa PIN 5 phút (pin_locked_until).
ALTER TABLE users
  ADD COLUMN pin_hash         VARCHAR(100) NULL AFTER password_hash,
  ADD COLUMN pin_failed       TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER pin_hash,
  ADD COLUMN pin_locked_until DATETIME NULL AFTER pin_failed;
