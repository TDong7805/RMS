-- Đợt Thu ngân (04/12/2026), Việc 10: kết ca kiểm két. (Số V33 trước định cho "tách hóa đơn theo món" — chủ dự án đã bỏ phần đó.)
-- Mỗi lần kết ca: két phải có = tiền để lại từ lần trước + tiền mặt thu − tiền mặt hoàn (từ lần kết ca trước tới lúc này);
-- thu ngân đếm thực tế, máy ghi chênh lệch, và số tiền để lại két cho ca sau.
CREATE TABLE cash_counts (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  counted_at     DATETIME        NOT NULL,
  counted_by     BIGINT UNSIGNED NULL,
  since          DATETIME        NOT NULL COMMENT 'Tính từ lúc này (lần kết ca trước, hoặc đầu ngày nếu chưa có)',
  opening_float  DECIMAL(14,2)   NOT NULL DEFAULT 0 COMMENT 'Tiền để lại két từ lần kết ca trước',
  cash_in        DECIMAL(14,2)   NOT NULL DEFAULT 0,
  cash_refund    DECIMAL(14,2)   NOT NULL DEFAULT 0,
  expected       DECIMAL(14,2)   NOT NULL,
  counted        DECIMAL(14,2)   NOT NULL,
  diff           DECIMAL(14,2)   NOT NULL COMMENT 'counted − expected (âm = thiếu)',
  left_float     DECIMAL(14,2)   NOT NULL DEFAULT 0 COMMENT 'Tiền để lại két cho ca sau',
  note           VARCHAR(300)    NULL,
  CONSTRAINT fk_cash_counts_user FOREIGN KEY (counted_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_cash_counts CHECK (counted >= 0 AND left_float >= 0 AND left_float <= counted),
  INDEX ix_cash_counts_at (counted_at)
) ENGINE=InnoDB;
