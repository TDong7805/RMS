-- Lỗi nội bộ #9 (06/12/2026): phiếu xuất kho được HỦY (không xóa) — phiếu còn lại với trạng thái "Đã hủy",
-- ghi ai hủy, lúc nào, vì sao. Hủy thì cộng trả tồn (dòng sổ kho move_type = 'issue_cancel', txn_type = 'adjust')
-- và tính lại giá vốn bình quân. Điều kiện hủy nằm ở IssueService.cancelBlocker (chặn khi đã kiểm kê sau phiếu,
-- hoặc đang có phiếu kiểm kê chưa duyệt chứa nguyên liệu của phiếu).
ALTER TABLE stock_issues
  ADD COLUMN status        VARCHAR(10)  NOT NULL DEFAULT 'posted' AFTER total_value,
  ADD COLUMN cancel_reason VARCHAR(300) NULL AFTER status,
  ADD COLUMN cancelled_by  BIGINT UNSIGNED NULL AFTER cancel_reason,
  ADD COLUMN cancelled_at  DATETIME NULL AFTER cancelled_by,
  ADD CONSTRAINT fk_iss_cancel_user FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT chk_iss_status CHECK (status IN ('posted','cancelled'));

-- Người lập phiếu (thủ kho) chỉ được tự hủy phiếu của mình trong số giờ này; Quản lý hủy được mọi lúc
-- (vẫn theo điều kiện kiểm kê).
INSERT INTO system_settings (setting_key, setting_value, value_type, description)
VALUES ('warehouse.issue_cancel_hours', '24', 'number', 'Số giờ người lập được tự hủy phiếu xuất kho (Quản lý không giới hạn)');
