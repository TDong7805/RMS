import { useEffect } from 'react';
import { useSiteData } from '@/features/public-site/parts';

/*
 * Tiêu đề tab trình duyệt cho từng trang website khách (BUG-018): "Thực đơn — Royal Beef".
 * Không truyền tiêu đề (trang chủ) → "Tên nhà hàng – slogan".
 * Mỗi trang tự gọi; PublicLayout không đặt tiêu đề nữa vì effect của layout chạy sau trang con và sẽ ghi đè.
 */
export function usePageTitle(title?: string | null) {
  const { brand } = useSiteData();
  useEffect(() => {
    document.title = title
      ? `${title} — ${brand.name}`
      : brand.slogan ? `${brand.name} – ${brand.slogan}` : brand.name;
  }, [title, brand.name, brand.slogan]);
}
