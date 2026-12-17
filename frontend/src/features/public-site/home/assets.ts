/**
 * Ảnh tĩnh của trang chủ (ảnh tách nền, nền trong suốt, WebP). Nằm ở public/images/site/bep-than/ từ đợt "Bếp than đêm";
 * nguồn ghi ở NGUON_ANH.md cùng thư mục. Chỉ dùng khi Cấu hình → Website chưa có ảnh tương ứng.
 */
export const HOME_IMG = {
  /** Miếng bò sống có vân mỡ: đầu trang khi chưa có ảnh banner. */
  raw: '/images/site/bep-than/song.webp',
  /** Đĩa thăn bò: khung ảnh Giới thiệu khi chưa có ảnh không gian. */
  plate: '/images/site/bep-than/dia.webp',
} as const;

/**
 * Ảnh đầu trang chủ khi Cấu hình → Website chưa có "Ảnh đầu trang chủ" và chưa có ảnh bìa (public/images/site/hero/, WebP,
 * chuyển từ backend/database/seed-images/website/dau-trang-khong-gian.jpg; nguồn ghi ở NGUON_ANH.md cùng thư mục).
 */
export const HERO_FALLBACK = '/images/site/hero/khong-gian.webp';
