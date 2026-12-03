-- Đợt Thu ngân (04/12/2026), Việc 5–8: hủy món bếp đã làm, giảm giá, hoàn tiền hóa đơn đã thu, khách bỏ về.

-- Việc 5: món bị hủy SAU KHI bếp đã bắt đầu làm (cooking / done) → tính vào hao hụt, quản lý xem ở đợt Quản lý.
ALTER TABLE order_items
  ADD COLUMN cancelled_after_cook TINYINT(1) NOT NULL DEFAULT 0 AFTER cancelled_at;

-- Việc 6: giảm giá trên hóa đơn chưa thu (discount_amount có sẵn từ V1). Trên 10% phải có quản lý duyệt.
-- Việc 7: hoàn tiền cả hóa đơn đã thu (trạng thái 'refunded', cần quản lý duyệt).
ALTER TABLE invoices
  ADD COLUMN discount_reason      VARCHAR(300)    NULL AFTER discount_amount,
  ADD COLUMN discount_by          BIGINT UNSIGNED NULL AFTER discount_reason,
  ADD COLUMN discount_approved_by BIGINT UNSIGNED NULL AFTER discount_by,
  ADD COLUMN refund_reason        VARCHAR(300)    NULL AFTER cancelled_at,
  ADD COLUMN refunded_by          BIGINT UNSIGNED NULL AFTER refund_reason,
  ADD COLUMN refund_approved_by   BIGINT UNSIGNED NULL AFTER refunded_by,
  ADD COLUMN refunded_at          DATETIME        NULL AFTER refund_approved_by,
  ADD CONSTRAINT fk_inv_discount_by FOREIGN KEY (discount_by) REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_inv_discount_ok FOREIGN KEY (discount_approved_by) REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_inv_refunded_by FOREIGN KEY (refunded_by) REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_inv_refund_ok   FOREIGN KEY (refund_approved_by) REFERENCES users(id) ON DELETE SET NULL,
  DROP CHECK chk_inv_status;
ALTER TABLE invoices
  ADD CONSTRAINT chk_inv_status CHECK (status IN ('unpaid','paid','cancelled','refunded'));

-- Hoàn tiền ghi thêm một dòng payments ÂM (cùng hình thức) để kết ca biết tiền đã trả lại khách.
ALTER TABLE payments DROP CHECK chk_pay_amount;
ALTER TABLE payments ADD CONSTRAINT chk_pay_amount CHECK (amount <> 0);

-- Việc 8: khách bỏ về không trả tiền → đơn 'walked_out', ghi số tiền mất (loss_amount), cần quản lý duyệt.
ALTER TABLE orders
  ADD COLUMN loss_amount DECIMAL(14,2) NULL AFTER status,
  ADD COLUMN loss_approved_by BIGINT UNSIGNED NULL AFTER loss_amount,
  ADD CONSTRAINT fk_orders_loss_ok FOREIGN KEY (loss_approved_by) REFERENCES users(id) ON DELETE SET NULL,
  DROP CHECK chk_orders_status;
ALTER TABLE orders
  ADD CONSTRAINT chk_orders_status CHECK (status IN ('open','completed','cancelled','walked_out'));
