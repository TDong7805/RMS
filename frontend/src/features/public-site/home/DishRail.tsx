import { thumb } from '@/lib/thumb';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import type { PublicMenuItem } from '@/types';
import { SiteImage } from '../parts';
import { useStickyProgress } from './effects';

/**
 * Băng món đặc trưng trượt ngang:
 *  - Máy tính (≥ 1024px): khối ghim màn hình, cuộn dọc thì băng món trượt ngang (chiều cao khối = quãng trượt + 1 màn hình).
 *    Ô đầu là tiêu đề mục, ô cuối là lời mời xem cả thực đơn; số thứ tự 01, 02… viền vàng cỡ lớn sau mỗi món;
 *    thanh tiến trình mảnh ở đáy.
 *  - Điện thoại / máy tính bảng: băng vuốt ngang bình thường (cuộn ngang có điểm dừng), không ghim.
 * Bấm một món: mở sách thực đơn đúng món (/thuc-don?mon=<id>).
 */
export function DishRail({ dishes, featured }: { dishes: PublicMenuItem[]; featured: Set<string> }) {
  const [pinned, setPinned] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches);
  const [height, setHeight] = useState<number | null>(null);
  const track = useRef<HTMLUListElement>(null);
  const bar = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setPinned(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // Chiều cao khối ghim = quãng trượt ngang của băng + một màn hình.
  useEffect(() => {
    const t = track.current;
    if (!pinned || !t) {
      setHeight(null);
      return;
    }
    const measure = () => setHeight(t.scrollWidth - window.innerWidth + window.innerHeight);
    const ro = new ResizeObserver(measure);
    ro.observe(t);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [pinned, dishes.length]);

  const ref = useStickyProgress<HTMLDivElement>((p) => {
    const t = track.current;
    if (!t || !pinned) return;
    t.style.transform = `translate3d(${(-p * (t.scrollWidth - window.innerWidth)).toFixed(1)}px, 0, 0)`;
    if (bar.current) bar.current.style.transform = `scaleX(${p})`;
  });

  return (
    <div ref={ref} className="rb-rail" data-pinned={pinned || undefined} style={pinned && height ? { height } : undefined}>
      <div className="rb-rail-stage">
        <ul ref={track} className="rb-rail-track">
          <li className="rb-rail-intro">
            <p className="site-eyebrow is-dark">Thực đơn</p>
            <h2 id="rb-sig-title" className="site-display mt-6 text-[clamp(44px,5vw,76px)]">
              Món đặc trưng <em>của bếp</em>
            </h2>
            <p className="site-copy mt-6 max-w-[34ch] text-[var(--site-on-dark-muted)]">
              Những món khách gọi nhiều nhất, từ thăn bò nướng than tới các món bò kiểu Việt.
            </p>
            {pinned ? <p className="rb-rail-hint mt-10" aria-hidden>Cuộn để xem tiếp <ArrowRight size={15} /></p> : null}
          </li>
          {dishes.map((d, i) => (
            <li key={d.id} className="rb-rail-item">
              <Link to={`/thuc-don?mon=${d.id}`} className="rb-rail-card group">
                <span className="rb-rail-num" aria-hidden>{String(i + 1).padStart(2, '0')}</span>
                <div className="rb-rail-media">
                  {featured.has(d.id) ? <span className="rb-dish-badge">Bán chạy</span> : null}
                  <SiteImage src={thumb(d.image ?? null, 480)} alt={d.name} className="h-full w-full" />
                </div>
                <div className="mt-6 flex items-end gap-3">
                  <h3 className="site-display text-[28px] leading-tight transition-colors group-hover:text-[var(--site-gold-light)]">{d.name}</h3>
                  <span className="rb-leader" aria-hidden />
                  <p className="rb-dish-price">
                    {d.priceFrom ? <span className="mr-1 font-sans text-[12px] font-medium text-[var(--site-on-dark-muted)]">từ</span> : null}
                    {formatCurrency(d.price)}
                  </p>
                </div>
                {d.description ? <p className="mt-3 line-clamp-2 text-[15px] leading-relaxed text-[var(--site-on-dark-muted)]">{d.description}</p> : null}
              </Link>
            </li>
          ))}
          <li className="rb-rail-end">
            <Link to="/thuc-don" className="rb-rail-endlink group">
              <span className="site-display text-[clamp(40px,4vw,64px)] leading-[1.05]">
                Mở cuốn <em>thực đơn</em>
              </span>
              <span className="rb-rail-arrow" aria-hidden><ArrowRight size={28} /></span>
            </Link>
          </li>
        </ul>
        {pinned ? <span ref={bar} className="rb-rail-bar" aria-hidden /> : null}
      </div>
    </div>
  );
}
