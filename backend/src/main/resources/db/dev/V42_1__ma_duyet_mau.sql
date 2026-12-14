/*
  Dữ liệu mẫu V42 (chỉ profile dev): mã duyệt giảm giá 246810 cho Quản lý tuan.nguyen,
  để thử ngay việc giảm giá quá 10% ở hộp Thu tiền của Thu ngân. Chạy thật thì không có dòng này;
  Quản lý tự đặt mã ở Cấu hình hệ thống → Thanh toán.
*/
UPDATE users
SET approval_code_hash = '$2a$10$GhXHx5VDxk7vDhCp3nS5qeIZIkVZ4.EEMxk4mzPah2HWQHO6jVhNS',
    approval_code_set_at = NOW()
WHERE username = 'tuan.nguyen';
