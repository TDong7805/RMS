/* =====================================================================
   V40 — Kết ca, kiểm két (ca két tiền mặt ở quầy thu ngân)

   - Quầy có MỘT két tiền mặt: tại mỗi thời điểm chỉ có tối đa một ca két đang mở (cột open_flag + UNIQUE).
   - Mở ca: thu ngân đếm tiền lẻ có sẵn trong két (tiền đầu ca).
   - Mỗi khoản thu TIỀN MẶT ghi vào ca két đang mở (payments.cash_session_id). Thu lúc chưa mở ca thì để trống
     (Quản lý thấy ở mục "Tiền mặt thu ngoài ca").
   - Kết ca: thu ngân đếm tiền thực có trong két; hệ thống tính tiền phải có = tiền đầu ca + tiền mặt đã thu
     (chỉ hóa đơn còn hiệu lực — hóa đơn Quản lý hủy thì coi như đã trả lại tiền khách), ghi chênh lệch.
     Các con số được chụp lại lúc kết ca nên về sau không đổi; từng khoản thu cũng được chốt (payments.cash_counted).
   - Mã ca: KC2612-001 (doc_sequences, theo tháng).
   ===================================================================== */

CREATE TABLE cash_sessions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code            VARCHAR(20) NOT NULL,
  status          VARCHAR(10) NOT NULL DEFAULT 'open',
  opened_by       BIGINT UNSIGNED NULL,               -- thu ngân mở ca (người thật, không phải tài khoản màn hình chung)
  opened_at       DATETIME NOT NULL,
  opening_cash    DECIMAL(14,2) NOT NULL DEFAULT 0,   -- tiền đầu ca có sẵn trong két
  open_note       VARCHAR(300) NULL,
  closed_by       BIGINT UNSIGNED NULL,
  closed_at       DATETIME NULL,
  cash_sales      DECIMAL(14,2) NULL,                 -- tiền mặt đã thu trong ca (chụp lúc kết ca)
  expected_cash   DECIMAL(14,2) NULL,                 -- tiền phải có = đầu ca + đã thu
  counted_cash    DECIMAL(14,2) NULL,                 -- tiền đếm được lúc kết ca
  difference      DECIMAL(14,2) NULL,                 -- đếm được − phải có (âm = thiếu, dương = thừa)
  close_note      VARCHAR(300) NULL,                  -- bắt buộc khi có chênh lệch
  open_flag       TINYINT AS (CASE WHEN status = 'open' THEN 1 END) STORED,
  CONSTRAINT uq_cs_code UNIQUE (code),
  CONSTRAINT uq_cs_one_open UNIQUE (open_flag),
  CONSTRAINT fk_cs_opener FOREIGN KEY (opened_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_cs_closer FOREIGN KEY (closed_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_cs_status CHECK (status IN ('open','closed')),
  CONSTRAINT chk_cs_amounts CHECK (opening_cash >= 0 AND (counted_cash IS NULL OR counted_cash >= 0)),
  CONSTRAINT chk_cs_closed CHECK (status = 'open' OR (closed_at IS NOT NULL AND counted_cash IS NOT NULL
                                  AND expected_cash IS NOT NULL AND difference IS NOT NULL)),
  INDEX ix_cs_opened (opened_at)
) ENGINE=InnoDB COMMENT='Ca két tiền mặt ở quầy thu ngân: mở ca (tiền đầu ca) → kết ca (đếm tiền, ghi chênh lệch).';

ALTER TABLE payments
  ADD COLUMN cash_session_id BIGINT UNSIGNED NULL AFTER received_by,
  ADD COLUMN cash_counted    TINYINT(1) NULL AFTER cash_session_id,   -- chốt lúc kết ca: 1 = tính vào tiền phải có, 0 = hóa đơn đã hủy trước đó
  ADD CONSTRAINT fk_pay_cash_session FOREIGN KEY (cash_session_id) REFERENCES cash_sessions(id) ON DELETE RESTRICT;

INSERT IGNORE INTO notification_types (code, name, target_route) VALUES
 ('cash_session', 'Kết ca két', NULL);  -- đường dẫn mở: NotificationService.href (ref_table cash_sessions)
