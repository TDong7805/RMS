-- V33_1 (04/12/2026, chỉ profile dev): sửa dữ liệu mẫu để trang thu ngân không báo sai (danh sách lỗi nội bộ 03/12, mục 6-7).
--  * Ba đơn mẫu đang mở (V10_1: bàn T03, VIP01, SV01) chưa ghi số khách → sơ đồ thu ngân báo "0 khách đang ngồi".
--    Ghi số khách cho đúng ba đơn đó (chỉ khi vẫn chưa có số khách, không đụng đơn người dùng tự tạo).
--  * Yêu cầu thanh toán mẫu đang chờ (V11_1: bàn VIP01) được chèn thẳng vào CSDL nên thu ngân không có thông báo
--    (ứng dụng thật gửi qua ServiceRequestService.createPayment). Tạo thông báo như ứng dụng gửi, nếu chưa có.
--    Yêu cầu "gọi nhân viên" mẫu (T03) không tạo thông báo: ứng dụng chỉ gửi cho phục vụ đang trong ca.

UPDATE orders o JOIN dining_tables t ON t.id = o.table_id
SET o.guests = CASE t.code WHEN 'T03' THEN 2 WHEN 'VIP01' THEN 6 WHEN 'SV01' THEN 4 END
WHERE o.status = 'open' AND o.guests IS NULL AND t.code IN ('T03', 'VIP01', 'SV01');

INSERT INTO notifications (type_code, title, content, ref_table, ref_id, created_at)
SELECT 'service_request', CONCAT('Bàn ', t.code, ' yêu cầu thanh toán'),
       CONCAT('Hình thức: Chuyển khoản', IF(r.vat_company IS NULL, '', CONCAT(' · Xuất VAT: ', r.vat_company))),
       'service_requests', r.id, r.created_at
FROM service_requests r JOIN dining_tables t ON t.id = r.table_id
WHERE r.request_type = 'payment' AND r.status = 'new' AND t.code = 'VIP01'
  AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.ref_table = 'service_requests' AND n.ref_id = r.id);

-- Người nhận: mọi thu ngân đang hoạt động (kể cả máy quầy khu.thu.ngan), như sendToRoles(..., ["cashier"]).
INSERT INTO notification_recipients (notification_id, user_id)
SELECT n.id, u.id
FROM service_requests r
JOIN dining_tables t ON t.id = r.table_id
JOIN notifications n ON n.ref_table = 'service_requests' AND n.ref_id = r.id AND n.type_code = 'service_request'
JOIN users u ON u.deleted_at IS NULL AND u.status = 'active'
JOIN roles ro ON ro.id = u.role_id AND ro.code = 'cashier'
WHERE r.request_type = 'payment' AND r.status = 'new' AND t.code = 'VIP01'
  AND NOT EXISTS (SELECT 1 FROM notification_recipients x WHERE x.notification_id = n.id AND x.user_id = u.id);
