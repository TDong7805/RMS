/* =====================================================================
   V35 — Bán món tự trừ kho, tách 2 nơi giữ hàng: Kho chính và Bếp & quầy (10/12/2026)

   - ingredients.stock_qty vẫn là TỔNG tồn của cả 2 nơi (nhập kho, giá vốn, cảnh báo tồn tổng, phiếu mua giữ nguyên).
     kitchen_qty = phần đang ở Bếp & quầy; Kho chính = stock_qty − kitchen_qty. Lúc bật tính năng toàn bộ tồn ở Kho chính.
   - kitchen_min: tối thiểu tại bếp (NULL = không báo); kitchen_alert: mức đã báo gần nhất để không gửi trùng.
   - Sổ kho thêm kitchen_change (phần thay đổi ở Bếp & quầy) và loại 'transfer' (chuyển giữa 2 nơi, tổng không đổi).
       nhập kho            : tổng +, bếp 0          chuyển vào bếp   : tổng 0, bếp +
       bếp trả về kho      : tổng 0, bếp −          hủy hàng ở kho   : tổng −, bếp 0
       hủy hàng ở bếp      : tổng −, bếp −          bán món          : tổng −, bếp − (order_item_id = món)
       hủy món đã trừ      : tổng +, bếp +
   - Trigger chặn tồn âm ở từng nơi (Kho chính và Bếp & quầy), vẫn bỏ qua khi phục hồi bản sao lưu (@rms_restore, xem V5).
   - Phiếu xuất thêm lý do 'transfer' (chuyển vào bếp), 'return' (bếp trả về kho) và nơi hủy hàng (location).
     Phiếu 'kitchen' (xuất cho bếp) cũ giữ nguyên để xem lại, không lập mới.
   - Phiếu kiểm kê đếm theo từng nơi (location).
   ===================================================================== */

ALTER TABLE ingredients
  ADD COLUMN kitchen_qty   DECIMAL(12,3) NOT NULL DEFAULT 0 AFTER stock_qty,
  ADD COLUMN kitchen_min   DECIMAL(12,3) NULL AFTER min_level,
  ADD COLUMN kitchen_alert VARCHAR(5)    NOT NULL DEFAULT 'ok' AFTER alert_level,
  ADD CONSTRAINT chk_ing_kitchen CHECK (kitchen_qty >= 0 AND kitchen_qty <= stock_qty
                                        AND (kitchen_min IS NULL OR kitchen_min >= 0)),
  ADD CONSTRAINT chk_ing_kitchen_alert CHECK (kitchen_alert IN ('ok','low','out'));

ALTER TABLE stock_transactions
  ADD COLUMN kitchen_change DECIMAL(12,3) NOT NULL DEFAULT 0 AFTER quantity_change,
  DROP CHECK chk_st_type,
  DROP CHECK chk_st_sign;

ALTER TABLE stock_transactions
  ADD CONSTRAINT chk_st_type CHECK (txn_type IN ('import','export','adjust','transfer')),
  ADD CONSTRAINT chk_st_sign CHECK (
       (txn_type = 'import'   AND quantity_change > 0 AND kitchen_change = 0)
    OR (txn_type = 'export'   AND quantity_change < 0)
    OR (txn_type = 'adjust'   AND quantity_change <> 0)
    OR (txn_type = 'transfer' AND quantity_change = 0 AND kitchen_change <> 0)),
  ADD INDEX ix_st_order_item (order_item_id);

ALTER TABLE stock_issues
  ADD COLUMN location VARCHAR(10) NULL AFTER reason,
  DROP CHECK chk_iss_reason;

ALTER TABLE stock_issues
  ADD CONSTRAINT chk_iss_reason CHECK (reason IN ('kitchen','damaged','expired','other','transfer','return')),
  ADD CONSTRAINT chk_iss_location CHECK (location IS NULL OR location IN ('main','kitchen'));

-- Phiếu hủy cũ đều trừ ở kho (chưa có Bếp & quầy).
UPDATE stock_issues SET location = 'main' WHERE reason IN ('damaged','expired','other');

ALTER TABLE stocktakes
  ADD COLUMN location VARCHAR(10) NOT NULL DEFAULT 'main' AFTER code,
  ADD CONSTRAINT chk_stk_location CHECK (location IN ('main','kitchen'));

DROP TRIGGER IF EXISTS trg_stock_before_insert;
DROP TRIGGER IF EXISTS trg_stock_after_insert;

DELIMITER $$

CREATE TRIGGER trg_stock_before_insert
BEFORE INSERT ON stock_transactions
FOR EACH ROW
BEGIN
  DECLARE current_qty DECIMAL(12,3);
  DECLARE current_kitchen DECIMAL(12,3);
  IF @rms_restore IS NULL OR @rms_restore <> 1 THEN
    SELECT stock_qty, kitchen_qty INTO current_qty, current_kitchen FROM ingredients WHERE id = NEW.ingredient_id FOR UPDATE;
    IF current_kitchen + NEW.kitchen_change < 0 THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Tồn tại bếp không đủ: số lượng vượt quá tồn hiện có ở Bếp & quầy';
    END IF;
    IF (current_qty + NEW.quantity_change) - (current_kitchen + NEW.kitchen_change) < 0 THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Tồn kho không đủ: số lượng vượt quá tồn hiện có ở Kho chính';
    END IF;
  END IF;
END$$

CREATE TRIGGER trg_stock_after_insert
AFTER INSERT ON stock_transactions
FOR EACH ROW
BEGIN
  IF @rms_restore IS NULL OR @rms_restore <> 1 THEN
    UPDATE ingredients
       SET stock_qty = stock_qty + NEW.quantity_change,
           kitchen_qty = kitchen_qty + NEW.kitchen_change
     WHERE id = NEW.ingredient_id;
  END IF;
END$$

DELIMITER ;
