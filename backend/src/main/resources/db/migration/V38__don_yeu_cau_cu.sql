-- V38: Dọn phần "Gọi nhân viên" cũ của yêu cầu khách (bàn giao 4.1).
-- Từ V37 khách chỉ còn gửi yêu cầu thanh toán; Thu ngân không còn bước "Đã báo NV"
-- (chuyển tiếp cho phục vụ) nên bỏ trạng thái 'forwarded' và quyền service_request.serve.
-- Giữ nguyên các cột assigned_to, forwarded_at, received_by và loại yêu cầu cũ
-- (support / consult / other) để lịch sử cũ vẫn đọc được.

-- Yêu cầu nào còn treo ở 'forwarded' thì đưa về 'new' để Thu ngân xử lý tiếp.
UPDATE service_requests SET status = 'new' WHERE status = 'forwarded';

ALTER TABLE service_requests DROP CHECK chk_sr_status;
ALTER TABLE service_requests
  ADD CONSTRAINT chk_sr_status CHECK (status IN ('new','done','cancelled'));

-- role_permissions có ON DELETE CASCADE nên quyền gán cho vai trò tự mất theo.
DELETE FROM permissions WHERE code = 'service_request.serve';
UPDATE permissions SET name = 'Nhận yêu cầu thanh toán của khách' WHERE code = 'service_request.handle';
