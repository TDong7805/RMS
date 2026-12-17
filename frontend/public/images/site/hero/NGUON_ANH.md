# Ảnh đầu trang chủ mặc định

`khong-gian.webp`: không gian nhà hàng sang trọng (ảnh tạo bằng AI theo prompt ở
`backend/database/seed-images/website/PROMPT_ANH_WEBSITE.md`, mục 1). Chuyển sang WebP (chất lượng 0,85) từ
`backend/database/seed-images/website/dau-trang-khong-gian.jpg`.

Chỉ dùng khi Cấu hình → Website khách hàng → "Ảnh đầu trang chủ" và ảnh bìa ở mục Thông tin đều trống
(`HERO_FALLBACK`, `features/public-site/home/assets.ts`). Muốn đổi ảnh thì tải ảnh trong trang cấu hình.
