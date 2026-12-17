-- V44: Chỉ mục phủ cho báo cáo Nhập - xuất - tồn (17/12/2026)
--
-- Tab "Nhập - xuất - tồn" của Kho (GET /api/kho/stock-summary) cộng dồn toàn bộ
-- lịch sử stock_transactions theo nguyên liệu (tồn đầu kỳ = mọi giao dịch trước kỳ).
-- Chỉ mục cũ ix_st_ing_time (ingredient_id, created_at) buộc MySQL đọc lại từng dòng
-- để lấy move_type và quantity_change. Với khoảng 60 nghìn giao dịch (dữ liệu mẫu
-- 2 tháng), báo cáo mất 1,3 - 1,9 giây.
--
-- Chỉ mục mới chứa đủ các cột câu truy vấn cần, nên MySQL chỉ quét chỉ mục mà không
-- đọc bảng. Đo trên cùng dữ liệu, thời gian giảm còn khoảng một nửa.
-- ix_st_ing_time trở nên thừa (tiền tố của chỉ mục mới), nhưng giữ lại vì
-- fk_st_ingredient có thể đang dựa vào nó.

CREATE INDEX ix_st_summary ON stock_transactions (ingredient_id, created_at, move_type, quantity_change);
