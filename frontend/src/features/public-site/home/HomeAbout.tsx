import { thumb } from '@/lib/thumb';
import type { PublicSite } from '@/types';
import { useReveal } from '../motion';
import { HOME_IMG } from './assets';
import { CountUp, useParallax } from './effects';

/**
 * Giới thiệu quán (#gioi-thieu): nền ngà, ảnh không gian trong khung viền đồng lệch bên trái, chữ bên phải.
 * Chữ lấy từ Cấu hình → Website → Giới thiệu (about); số tầng / bàn / chỗ lấy từ sơ đồ bàn (space). Thiếu nội dung thì ẩn.
 */
export function HomeAbout({ site }: { site: PublicSite }) {
  const { about, space } = site;
  const reveal = useReveal<HTMLElement>();
  const drift = useParallax<HTMLDivElement>(0.08);
  const paragraphs = about.paragraphs.map((t) => t.trim()).filter(Boolean);
  const highlights = about.highlights.map((t) => t.trim()).filter(Boolean);
  if (!about.title.trim() && !paragraphs.length) return null;

  const stats = [
    { n: space.floors, label: 'tầng' },
    { n: space.tables, label: 'bàn' },
    { n: space.seats, label: 'chỗ ngồi' },
  ].filter((s) => s.n > 0);

  return (
    <section id="gioi-thieu" ref={reveal} className="site-section" aria-labelledby="rb-about-title">
      <div className="site-container grid items-center gap-16 md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] md:gap-20">
        {/* Ảnh hiện bằng màn kéo từ trên xuống, khung đồng tự vẽ ra sau đó; ảnh trôi chậm bên trong khung khi cuộn. */}
        <div className="rb-reveal rb-frame mx-auto aspect-[4/5] w-full max-w-[500px] md:mx-0">
          <div className="rb-frame-mask">
            <div ref={drift} className="rb-frame-drift">
              {about.image ? (
                <img src={thumb(about.image, 960)} alt={`Không gian ${site.brand.name}`} loading="lazy" />
              ) : (
                <div className="site-ph grid h-full place-items-center" role="img" aria-label="Món bò của nhà hàng">
                  <img src={HOME_IMG.plate} alt="" loading="lazy" className="w-[86%] drop-shadow-[0_30px_40px_rgba(0,0,0,0.5)]" />
                </div>
              )}
            </div>
          </div>
        </div>

        <div>
          <p className="site-eyebrow">Câu chuyện của chúng tôi</p>
          <h2 id="rb-about-title" className="site-display mt-5 text-[40px] md:text-[58px]">
            {about.title.trim() || `Về ${site.brand.name}`}
          </h2>
          {paragraphs.length ? (
            <div className="site-copy mt-7 max-w-[60ch] space-y-4 text-[var(--site-muted)]">
              {paragraphs.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
          ) : null}
          {highlights.length ? (
            <ul className="mt-9 grid max-w-[60ch] gap-x-8 gap-y-3.5 sm:grid-cols-2">
              {highlights.map((h) => (
                <li key={h} className="flex items-start gap-3 text-[15.5px] font-medium">
                  <span className="mt-[9px] h-[7px] w-[7px] shrink-0 rotate-45 border border-[var(--site-primary)]" aria-hidden />
                  {h}
                </li>
              ))}
            </ul>
          ) : null}
          {stats.length ? (
            <dl className="mt-12 grid max-w-[520px] grid-cols-3 gap-6">
              {stats.map((s) => (
                <div key={s.label} className="rb-stat">
                  <dt className="sr-only">Số {s.label}</dt>
                  <dd>
                    <span className="rb-stat-num"><CountUp to={s.n} /></span>
                    <span className="mt-2 block text-[13px] uppercase tracking-[0.16em] text-[var(--site-muted)]">{s.label}</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>
    </section>
  );
}
