# qa-tests: test tái hiện lỗi

Mỗi file `bug-NNN-*.mjs` tái hiện một lỗi trong `BUG_REPORT.md`. Kết quả in ra:

- `REPRODUCED` và mã thoát 1 khi lỗi còn.
- `NOT REPRODUCED` và mã thoát 0 khi lỗi đã hết.

Sau khi sửa, chạy lại để xác nhận đã hết lỗi.

Thư mục này tách riêng khỏi `tests/` (bộ kiểm thử chính). Các file ở đây chỉ dùng lại `tests/lib/env.mjs`.

## Chạy

Các test tạo và sửa dữ liệu, nên **chỉ chạy trên CSDL test mới**. `lib.mjs` sẽ thoát ngay nếu tên CSDL không bắt đầu bằng `rms_test`.

```bash
# backend test (xem CLAUDE.md, mục Tests), ví dụ CSDL rms_test_qa ở cổng 8083
RMS_API=http://localhost:8083 RMS_TEST_DB=rms_test_qa RMS_UPLOADS=backend/uploads-test-qa node qa-tests/run-all.mjs
RMS_API=http://localhost:8083 RMS_TEST_DB=rms_test_qa node qa-tests/bug-004-pin-thu-ngan-dong-thoi.mjs   # một lỗi
```

## Ghi chú

- Một số bộ đếm chống dò mã nằm trong bộ nhớ backend: khóa đăng nhập, PIN, mã bàn. Chạy cùng một test hai lần trong vòng 10 phút có thể cho kết quả khác. Khởi động lại backend để xóa bộ đếm.
- `bug-001` cần `RMS_UPLOADS` (thư mục ảnh của backend test). Lỗi chỉ xuất hiện trên Windows hoặc hệ thống file không phân biệt hoa thường.
- `bug-003` và `bug-013` mở giờ phục vụ cả ngày tạm thời bằng `openAllDay`. Giờ cũ tự được trả lại khi test kết thúc.
- `bug-006` gửi yêu cầu thẳng vào cổng backend từ máy test (IP nội bộ). Đi qua Caddy hoặc Nginx từ Internet thì lỗi không tái hiện, xem báo cáo.
- BUG-017 (review code) và BUG-018 (giao diện) không có test tự động. Cách kiểm tra bằng tay ghi trong báo cáo.
