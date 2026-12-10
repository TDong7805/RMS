/* =====================================================================
   V37 — "Nhắn nhà hàng" thay "Gọi nhân viên" (11/12/2026)
   - Khung tin nhắn giữa bàn (trang QR) và thu ngân. Mỗi bàn có một khung đang mở (closed = 0);
     thanh toán xong / hủy đơn / đóng bàn → đóng khung (closed = 1), lượt khách sau bắt đầu khung trống.
   - sender: customer (khách) | staff (thu ngân) | auto (nhà hàng tự trả lời) | system (dòng hệ thống, vd. yêu cầu thanh toán).
   - read_at: tin của khách = lúc thu ngân xem; tin nhân viên / tự trả lời = lúc khách xem ("Đã xem").
   - Yêu cầu hỗ trợ cũ (support / consult / other) đang chờ → Đã hủy. service_requests từ nay chỉ còn yêu cầu thanh toán.
   ===================================================================== */

CREATE TABLE table_messages (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  table_id    BIGINT UNSIGNED NOT NULL,
  order_id    BIGINT UNSIGNED NULL,
  sender      VARCHAR(10)  NOT NULL,
  body        VARCHAR(200) NOT NULL,
  staff_id    BIGINT UNSIGNED NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at     DATETIME NULL,
  closed      TINYINT(1) NOT NULL DEFAULT 0,
  CONSTRAINT chk_tm_sender CHECK (sender IN ('customer','staff','auto','system')),
  CONSTRAINT fk_tm_table FOREIGN KEY (table_id) REFERENCES dining_tables(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tm_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_tm_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_tm_table_open (table_id, closed, id)
) ENGINE=InnoDB COMMENT='Nhắn nhà hàng: tin nhắn giữa bàn (QR) và thu ngân.';

UPDATE service_requests SET status = 'cancelled', cancelled_at = NOW()
WHERE request_type <> 'payment' AND status IN ('new','forwarded');
