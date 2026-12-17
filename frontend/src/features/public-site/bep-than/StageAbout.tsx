import { thumb } from '@/lib/thumb';
import type { PublicSite } from '@/types';

/**
 * Giới thiệu quán (sau chặng Ra đĩa, trước đặt bàn): khách đã thấy món, giờ "gặp" quán.
 * Chữ lấy từ Cấu hình → Website → Giới thiệu (about); số tầng / bàn / chỗ lấy từ sơ đồ bàn (space).
 * Mốc "Quán" trên thanh tiến trình; nền màu tro (giữa nâu than và khói sáng) để nền vẫn đổi theo từng chặng. Thiếu nội dung thì ẩn.
 */
export function StageAbout({ site }: { site: PublicSite }) {
  const { about, space } = site;
  const paragraphs = about.paragraphs.map((t) => t.trim()).filter(Boolean);
  const highlights = about.highlights.map((t) => t.trim()).filter(Boolean);
  if (!about.title.trim() && !paragraphs.length) return null;

  const spaceLine =
    space.tables > 0
      ? [space.floors > 0 ? `${space.floors} tầng` : '', `${space.tables} bàn`, space.seats > 0 ? `khoảng ${space.seats} chỗ ngồi` : '']
          .filter(Boolean)
          .join(' · ')
      : '';

  return (
    <section id="gioi-thieu" data-stage="quan" className="bt-about relative scroll-mt-16" aria-labelledby="bt-about-title">
      <div className="mx-auto grid max-w-[1440px] gap-12 pb-32 pl-5 pr-11 pt-20 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-16 md:pb-32 md:pl-14 md:pr-36 md:pt-28">
        <div className={about.image ? '' : 'md:col-span-2 md:max-w-[880px]'}>
          <h2 id="bt-about-title" className="bt-display text-[clamp(56px,8vw,140px)]">
            {about.title.trim() || `Về ${site.brand.name}`}
          </h2>
          {paragraphs.length ? (
            <div className="mt-8 max-w-[62ch] space-y-4 text-[17px] leading-[1.7] text-[var(--bt-on-coal-muted)]">
              {paragraphs.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
          ) : null}
          {highlights.length ? (
            <ul className="mt-10 grid max-w-[62ch] gap-x-8 gap-y-3 sm:grid-cols-2">
              {highlights.map((h) => (
                <li key={h} className="border-t border-[rgba(237,230,218,0.16)] pt-3 text-[16px] font-semibold text-[var(--bt-on-coal)]">
                  {h}
                </li>
              ))}
            </ul>
          ) : null}
          {spaceLine ? <p className="mt-10 text-[16px] text-[var(--bt-on-coal-muted)]">Không gian: {spaceLine}.</p> : null}
        </div>
        {about.image ? (
          <div className="bt-photo aspect-[4/5] w-full max-w-[560px] self-center justify-self-center md:justify-self-end">
            <img src={thumb(about.image, 960)} alt={`Không gian ${site.brand.name}`} loading="lazy" />
          </div>
        ) : null}
      </div>
    </section>
  );
}
