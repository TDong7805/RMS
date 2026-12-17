# Video giới thiệu nhà hàng (trang chủ)

`frontend/public/videos/nha-hang.webm` (khoảng 22 giây, 1280×720, VP8, khoảng 3,4 MB) và `nha-hang-poster.jpg` là video TẠM, dựng từ ảnh trong dữ liệu mẫu dev. Video chưa phải quay thật.

- Dựng lại: `node tools/video-gioi-thieu/render.mjs`. Cần thư mục `backend/uploads` có ảnh mẫu (chạy backend dev một lần), cùng playwright và ffmpeg của playwright.
- Có video quay thật: chép đè hai file trên và giữ nguyên tên. Nên dùng video không tiếng, dài 15–30 giây, nặng dưới khoảng 5 MB, lặp lại được. Trang chủ tự phát video ở chế độ tắt tiếng và lặp lại; khách có nút tạm dừng.
- Muốn đổi thứ tự cảnh, ảnh, độ dài: sửa mảng `shots`, `SHOT` (giây mỗi cảnh) và `FADE` (giây chuyển cảnh) trong `render.mjs`.
