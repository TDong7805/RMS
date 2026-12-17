/**
 * Bản thu nhỏ của ảnh tải lên: /uploads/dishes/x.jpg → /anh-nho/480/dishes/x.jpg (backend ThumbnailController tạo một lần
 * rồi lưu đệm). Dùng cho thẻ / danh sách để không tải ảnh gốc 1200px (~150 KB) cho một ô nhỏ. Chọn cỡ ~2–3 lần kích thước
 * hiển thị (màn hình điện thoại mật độ cao): ô ≤ 80px → 160, ô ≤ 240px → 480, ảnh to hơn → 960. Xem ảnh lớn thì dùng ảnh gốc.
 * Ảnh không thuộc /uploads (ảnh tĩnh, data URL đang chọn trong form…) giữ nguyên.
 */
export type ThumbWidth = 160 | 480 | 960;
const UPLOAD = /^\/uploads\/(dishes|categories|groups|sets|website|restaurant|posts)\/([a-z0-9-]+\.(?:jpg|jpeg|png|webp))$/;

export function thumb<T extends string | null | undefined>(url: T, width: ThumbWidth): T {
  if (!url) return url;
  const m = UPLOAD.exec(url);
  return (m ? `/anh-nho/${width}/${m[1]}/${m[2]}` : url) as T;
}
