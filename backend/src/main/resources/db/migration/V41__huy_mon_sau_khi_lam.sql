/* =====================================================================
   V41 — Hủy món bếp đang làm (hủy sau khi làm)

   - Trước đây chỉ hủy được món Chờ chế biến; hủy thì cộng lại kho phần đã trừ lúc món xuống bếp.
   - Nay bếp hủy được món Đang chế biến, thu ngân hủy được món Đang chế biến / Đã xong (chưa mang ra; đơn chưa lập hóa đơn).
     Món hủy kiểu này ghi giai đoạn lúc hủy vào cancel_stage và KHÔNG cộng lại kho: nguyên liệu đã dùng là hao hụt thật.
   - cancel_stage: NULL = hủy trước khi làm (như cũ), 'cooking' = đang chế biến, 'done' = đã xong chưa mang ra.
   - Khách không đổi: trang đặt món chỉ hủy được món Chờ chế biến. Món hủy không tính tiền khách.
   ===================================================================== */

ALTER TABLE order_items
  ADD COLUMN cancel_stage VARCHAR(10) NULL AFTER cancel_reason,
  ADD CONSTRAINT chk_oi_cancel_stage CHECK (cancel_stage IS NULL OR cancel_stage IN ('cooking','done'));
