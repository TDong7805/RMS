import { Clock, Phone } from 'lucide-react';
import type { PublicSite } from '@/types';
import { ReservationForm } from '../ReservationForm';
import { formatPhone, telHref } from '../parts';
import { durationText } from '../reservation';
import { GoldDust, useSpotlight } from './effects';

/**
 * Đặt bàn (#dat-ban, goToReservation() và link /dat-ban cuộn tới đây): nền than thẫm, bên trái lời mời + số điện thoại +
 * vài điều nên biết, bên phải thẻ form nền trắng ngà có viền đồng trên đầu. Điện thoại: form ngay dưới tiêu đề, lưu ý xuống dưới.
 * Hiệu ứng: bụi vàng thưa và quầng sáng theo chuột ở nền; thẻ form đứng yên (không làm khách khó gõ).
 */
export function HomeReservation({ site }: { site: PublicSite }) {
  const r = site.reservation;
  const phone = site.contact.phone.trim();
  const notes = [
    `Đặt trước ít nhất ${durationText(r.leadTimeMinutes)}, tối đa ${r.maxDaysAhead} ngày.`,
    `Mỗi lịch từ ${r.minGuests} đến ${r.maxGuests} khách, giữ bàn khoảng ${durationText(r.durationMinutes)}.`,
    r.notice.trim(),
  ].filter(Boolean);
  const spot = useSpotlight<HTMLElement>();

  return (
    <section id="dat-ban" {...spot} className="site-ph site-section rb-spotlight relative overflow-hidden text-[var(--site-on-dark)]" aria-labelledby="rb-reserve-title">
      <GoldDust density={4} />
      <div className="site-container relative z-[2] grid gap-12 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] md:grid-rows-[auto_1fr] md:gap-x-20 md:gap-y-10">
        <div className="md:col-start-1 md:row-start-1">
          <p className="site-eyebrow is-dark">Đặt bàn</p>
          <h2 id="rb-reserve-title" className="site-display mt-5 text-[44px] md:text-[64px]">
            Giữ cho bạn <em>một bàn</em>
          </h2>
          <p className="site-copy mt-6 max-w-[42ch] text-[var(--site-on-dark-muted)]">
            Chọn ngày giờ và số khách. Nhà hàng gọi lại xác nhận và giữ bàn cho bạn.
          </p>
          {phone ? (
            <a href={telHref(phone)} className="site-link is-dark mt-5">
              <Phone size={17} aria-hidden /> Hoặc gọi {formatPhone(phone)}
            </a>
          ) : null}
        </div>

        <div className="rb-reserve-card self-start text-[var(--site-text)] md:col-start-2 md:row-span-2 md:row-start-1">
          <div className="p-6 md:p-10">
            <ReservationForm site={site} idPrefix="home-rv" compact />
          </div>
        </div>

        <div className="md:col-start-1 md:row-start-2">
          <h3 className="flex items-center gap-2.5 text-[13px] font-semibold uppercase tracking-[0.18em] text-[var(--site-gold)]">
            <Clock size={15} aria-hidden /> Nên biết trước khi đặt
          </h3>
          <ul className="mt-5 max-w-[44ch] space-y-3 text-[15.5px] leading-relaxed text-[var(--site-on-dark-muted)]">
            {notes.map((n) => (
              <li key={n} className="flex gap-3.5">
                <span className="mt-[9px] h-[6px] w-[6px] shrink-0 rotate-45 bg-[var(--site-gold)]" aria-hidden />
                {n}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
