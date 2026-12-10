/* =====================================================================
   V35_1 — Dữ liệu mẫu cho bán món trừ kho (chỉ môi trường dev / test).
   Lập 1 phiếu chuyển vào bếp (stock_issues reason = 'transfer'): nguyên liệu có trong công thức món, còn tồn,
   chuyển một nửa tồn (làm tròn xuống 3 chữ số lẻ) từ Kho chính sang Bếp & quầy, để món có công thức gọi được ngay.
   Ghi qua sổ kho (trigger cập nhật kitchen_qty), giá trị theo giá vốn hiện tại.
   ===================================================================== */

-- Không so sánh cột với biến chuỗi (@…): biến mang collation của kết nối, khác collation cột → lỗi 1267.
INSERT INTO doc_sequences (seq_key, last_no) VALUES (CONCAT('PX', DATE_FORMAT(NOW(), '%y%m')), 1)
  ON DUPLICATE KEY UPDATE last_no = last_no + 1;
SELECT CONCAT(seq_key, '-', LPAD(last_no, 3, '0')) INTO @code FROM doc_sequences
 WHERE seq_key = CONCAT('PX', DATE_FORMAT(NOW(), '%y%m'));
SELECT id INTO @kho FROM users WHERE username = 'thao.bui';

INSERT INTO stock_issues (code, reason, location, note, total_value, created_by)
VALUES (@code, 'transfer', NULL, 'Chuyển đầu ca (dữ liệu mẫu)', 0, @kho);
SET @issue = LAST_INSERT_ID();

INSERT INTO stock_issue_items (issue_id, ingredient_id, qty, unit_cost, value)
SELECT @issue, g.id, TRUNCATE(g.stock_qty / 2, 3), g.avg_cost, ROUND(TRUNCATE(g.stock_qty / 2, 3) * COALESCE(g.avg_cost, 0))
FROM ingredients g
WHERE g.is_active = 1 AND TRUNCATE(g.stock_qty / 2, 3) > 0
  AND EXISTS (SELECT 1 FROM dish_ingredients di WHERE di.ingredient_id = g.id);

UPDATE stock_issues SET total_value = (SELECT COALESCE(SUM(value), 0) FROM stock_issue_items WHERE issue_id = @issue) WHERE id = @issue;

INSERT INTO stock_transactions (ingredient_id, txn_type, move_type, doc_code, quantity_change, kitchen_change, unit_cost,
                                issue_id, reason, created_by)
SELECT x.ingredient_id, 'transfer', 'transfer_in', @code, 0, x.qty, x.unit_cost, @issue, 'Chuyển vào bếp: Chuyển đầu ca (dữ liệu mẫu)', @kho
FROM stock_issue_items x WHERE x.issue_id = @issue;
