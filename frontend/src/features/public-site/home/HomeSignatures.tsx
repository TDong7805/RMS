import { thumb } from '@/lib/thumb';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import type { PublicMenu, PublicMenuItem, PublicSetMenu } from '@/types';
import { useReveal } from '../motion';
import { usePublicMenu } from '../queries';
import { shortDishName } from '@/lib/dishName';
import { HOME_IMG } from './assets';
import { Marquee, useSpotlight } from './effects';
import { DishRail } from './DishRail';

/** Cùng bộ lọc với sách thực đơn (/thuc-don) để dùng chung dữ liệu đã tải. */
const ALL = { keyword: '', categoryId: '' };
const LIMIT = 8;

/**
 * Món bán chạy (featured) trước; thiếu thì lấy lần lượt món đầu của từng nhóm, rồi món thứ hai… cho đủ 8.
 * Bỏ món hết hàng và mục gộp nhiều loại (id "g…", vd. Bia) vì đó không phải một món. Ưu tiên món có ảnh.
 */
function pickDishes(menu: PublicMenu): PublicMenuItem[] {
  const live = menu.items.filter((i) => !i.soldOut && !i.id.startsWith('g'));
  const byId = new Map(live.map((i) => [i.id, i]));
  const picked = menu.featured.map((id) => byId.get(id)).filter((i): i is PublicMenuItem => i != null);
  const groups = menu.categories.map((c) => live.filter((i) => i.categoryId === c.id && i.image));
  for (let round = 0; picked.length < LIMIT && groups.some((g) => g.length > round); round++) {
    for (const g of groups) {
      const i = g[round];
      if (i && !picked.includes(i) && picked.length < LIMIT) picked.push(i);
    }
  }
  return picked.slice(0, LIMIT);
}

/**
 * Món đặc trưng (#mon-dac-trung): nền than thẫm, lưới thẻ món (ảnh, tên — dòng chấm — giá, mô tả), bấm mở sách thực đơn đúng
 * món (/thuc-don?mon=<id>). Dưới là tối đa 2 set menu (bấm mở ?set=<id>) và nút Xem toàn bộ thực đơn.
 * Thực đơn lỗi hoặc trống thì ẩn cả mục (trang chủ vẫn đủ nghĩa).
 * Hiệu ứng: dải chữ chạy tên món phía trên mục, quầng sáng vàng theo chuột, thẻ nghiêng 3D có vệt sáng, nhãn "Bán chạy".
 */
export function HomeSignatures() {
  const menu = usePublicMenu(ALL);
  const reveal = useReveal<HTMLElement>(menu.data);
  const dishes = useMemo(() => (menu.data ? pickDishes(menu.data) : []), [menu.data]);
  const sets = menu.data?.sets.slice(0, 2) ?? [];
  const spot = useSpotlight<HTMLElement>();
  // Dải chữ chạy: tên gọn của các món (bán chạy trước), bỏ món hết hàng và mục gộp nhiều loại.
  const names = useMemo(() => {
    if (!menu.data) return [];
    const live = menu.data.items.filter((i) => !i.soldOut && !i.id.startsWith('g'));
    const first = menu.data.featured.map((id) => live.find((i) => i.id === id)).filter((i): i is PublicMenuItem => i != null);
    return [...new Set([...first, ...live].map((i) => shortDishName(i.name)).filter(Boolean))].slice(0, 14);
  }, [menu.data]);
  const featured = new Set(menu.data?.featured ?? []);

  if (menu.isError || (menu.data && !dishes.length && !sets.length)) return null;

  return (
    <>
      <Marquee items={names} />
      <section id="mon-dac-trung" ref={reveal} {...spot} className="site-on-dark rb-spotlight pb-24 md:pb-32" aria-labelledby="rb-sig-title">
        <DishRail dishes={dishes} featured={featured} />
        <div className="site-container">
          {sets.length ? (
            <div className="pt-8 md:pt-16">
              <div className="site-ornament mx-auto w-fit" aria-hidden><i /></div>
              <h3 className="site-display mt-6 text-center text-[32px] md:text-[44px]">Set menu</h3>
              <p className="mx-auto mt-3 max-w-[46ch] text-center text-[15px] text-[var(--site-on-dark-muted)]">
                Trọn một bữa cho nhóm và cặp đôi, giá ưu đãi hơn gọi lẻ.
              </p>
              <ul className="rb-sets">
                {sets.map((s, i) => (
                  <SetRow key={s.id} set={s} index={i} />
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}

/**
 * Một set menu: ảnh lớn trong khung viền đồng lệch một bên, chữ bên kia; set sau đảo chiều (ảnh xen kẽ trái / phải).
 * Chữ: số thứ tự, tên, mô tả, giá ưu đãi + giá gốc gạch + nhãn tiết kiệm, các món trong set, nút Xem chi tiết (/thuc-don?set=<id>).
 * Ảnh hiện bằng màn kéo khi cuộn tới (.rb-reveal của khối cha); chữ luôn hiện.
 */
function SetRow({ set: s, index }: { set: PublicSetMenu; index: number }) {
  const save = s.originalPrice > s.price ? Math.round((1 - s.price / s.originalPrice) * 100) : 0;
  return (
    <li className={index % 2 ? 'rb-setrow is-flip' : 'rb-setrow'}>
      <Link to={`/thuc-don?set=${s.id}`} className="rb-reveal rb-frame rb-setrow__media" aria-label={`Xem ${s.name}`} tabIndex={-1}>
        <div className="rb-frame-mask">
          {s.image ? (
            <img src={thumb(s.image, 960)} alt="" loading="lazy" decoding="async" />
          ) : (
            <div className="site-ph grid h-full place-items-center">
              <img src={HOME_IMG.plate} alt="" loading="lazy" className="w-[78%] drop-shadow-[0_30px_40px_rgba(0,0,0,0.5)]" />
            </div>
          )}
          {save > 0 ? <span className="rb-setrow__save">Tiết kiệm {save}%</span> : null}
        </div>
      </Link>
      <div className="rb-setrow__text">
        <p className="rb-setrow__num">Set {String(index + 1).padStart(2, '0')}</p>
        <h4 className="site-display rb-setrow__name">{s.name}</h4>
        {s.description ? <p className="mt-4 text-[15.5px] leading-relaxed text-[var(--site-on-dark-muted)]">{s.description}</p> : null}
        <p className="rb-setrow__price">
          <span className="rb-setrow__now">{formatCurrency(s.price)}</span>
          {save > 0 ? <s className="rb-setrow__was">{formatCurrency(s.originalPrice)}</s> : null}
        </p>
        {s.items.length ? (
          <ul className="rb-setrow__items">
            {s.items.map((it, k) => (
              <li key={k}>{it}</li>
            ))}
          </ul>
        ) : null}
        <Link to={`/thuc-don?set=${s.id}`} className="site-btn site-btn-line mt-8">
          Xem chi tiết <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </li>
  );
}
