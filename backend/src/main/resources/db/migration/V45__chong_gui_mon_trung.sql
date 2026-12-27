-- V45: Chống gửi món trùng (21/12/2026)
--
-- Khách gửi giỏ món trên trang QR, mạng chập chờn: yêu cầu đã tới máy chủ và ghi xong nhưng
-- trình duyệt không nhận được trả lời, khách bấm "Gửi lại" → bếp nhận hai lượt món giống hệt.
-- Tắt bước xác nhận món (order.require_confirm = false) thì món trùng xuống bếp ngay.
--
-- Mỗi lần gửi giỏ, trình duyệt kèm một mã ngẫu nhiên (submitId), giữ nguyên khi gửi lại cùng giỏ.
-- Máy chủ ghi mã vào bảng này theo đơn; gặp lại mã đã có thì không thêm món mà trả về đơn hiện tại.
-- Khóa chính (order_id, submit_key) bảo đảm hai yêu cầu cùng lúc chỉ một yêu cầu ghi được.
-- Dùng cho cả khách gửi qua QR và nhân viên phục vụ gọi món hộ.

CREATE TABLE order_submits (
    order_id    BIGINT UNSIGNED NOT NULL,
    submit_key  VARCHAR(64)     NOT NULL,
    batch_no    SMALLINT UNSIGNED NOT NULL,
    created_at  DATETIME        NOT NULL,
    PRIMARY KEY (order_id, submit_key),
    CONSTRAINT fk_osub_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
);
