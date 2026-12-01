import { useMemo } from 'react';
import { usePublicMenu } from '@/features/public-site/queries';
import type { PublicMenu } from '@/types';

/** Cùng bộ lọc với sách thực đơn (/thuc-don) để dùng chung dữ liệu đã tải. */
const ALL = { keyword: '', categoryId: '' };
const LIMIT = 12;

/** Tên gọn cho khung chạy: bỏ phần trong ngoặc và khối lượng / dung tích ("Ribeye bò Úc 300g" → "Ribeye bò Úc"). */
const shortName = (name: string) =>
  name
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+\d+([.,]\d+)?\s?(g|kg|ml|l)\b\+?/gi, '')
    .trim();

/**
 * Món nổi bật (bán chạy) trước; thiếu thì lấy lần lượt món đầu của từng nhóm, rồi món thứ hai… cho đủ 12.
 * Bỏ món hết hàng và mục gộp nhiều loại (id "g…", vd. Bia, Nước ngọt có ga) vì đó không phải tên một món.
 */
function pickNames(menu: PublicMenu): string[] {
  const live = menu.items.filter((i) => !i.soldOut && !i.id.startsWith('g'));
  const byId = new Map(live.map((i) => [i.id, i]));
  const picked = menu.featured.map((id) => byId.get(id)).filter((i) => i != null);
  const groups = menu.categories.map((c) => live.filter((i) => i.categoryId === c.id));
  for (let round = 0; picked.length < LIMIT && groups.some((g) => g.length > round); round++) {
    for (const g of groups) {
      const i = g[round];
      if (i && !picked.includes(i) && picked.length < LIMIT) picked.push(i);
    }
  }
  return [...new Set(picked.map((i) => shortName(i.name)).filter(Boolean))];
}

/**
 * Khung chữ chạy tên món ở đáy chặng Ra đĩa: nền than, chữ đứng đậm, chấm màu lửa. Chạy đều, không bấm được (không đưa khách
 * sang trang khác). Nằm tuyệt đối ở đáy khung dính của chặng nên tải xong / không có món cũng không làm trang nhảy;
 * khung tự cắt gọn nên trang không bị lệch ngang. Hai bản danh sách nối nhau để vòng chạy liền mạch.
 */
export function DishTicker() {
  const { data } = usePublicMenu(ALL);
  const names = useMemo(() => (data ? pickNames(data) : []), [data]);
  if (!names.length) return null;

  const list = (hidden: boolean) => (
    <ul className="bt-ticker-list" aria-hidden={hidden || undefined} aria-label={hidden ? undefined : 'Một số món của quán'}>
      {names.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  );

  return (
    <div className="bt-ticker">
      <div className="bt-ticker-track" style={{ animationDuration: `${Math.max(30, names.length * 4)}s` }}>
        {list(false)}
        {list(true)}
      </div>
    </div>
  );
}
