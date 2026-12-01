import { Phone } from 'lucide-react';
import { ReservationForm } from '@/features/public-site/ReservationForm';
import { formatPhone, telHref } from '@/features/public-site/parts';
import type { PublicSite } from '@/types';
import { STAGES, durationText } from './stages';

/** Chặng 4 · Bàn của bạn: nền khói sáng, form đặt bàn, vài điều nên biết ngay cạnh form, số điện thoại. */
export function StageTable({ site }: { site: PublicSite }) {
  const r = site.reservation;
  const phone = site.contact.phone.trim();
  const notes = [
    `Đặt trước ít nhất ${durationText(r.leadTimeMinutes)}, tối đa ${r.maxDaysAhead} ngày.`,
    `Mỗi lịch từ ${r.minGuests} đến ${r.maxGuests} khách, giữ bàn khoảng ${durationText(r.durationMinutes)}.`,
    r.notice.trim(),
  ].filter(Boolean);

  return (
    <section id={STAGES[4].anchor} data-stage="ban" className="bt-table relative scroll-mt-16" aria-labelledby="bt-table-title">
      <div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-24 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:grid-rows-[auto_1fr] md:gap-x-16 md:gap-y-10 md:pl-14 md:pr-36 md:py-32">
        <div className="md:col-start-1 md:row-start-1">
          <h2 id="bt-table-title" className="bt-display text-[clamp(72px,10vw,170px)]">
            Bàn
            <br />
            của bạn
          </h2>
          <p className="bt-copy mt-6 text-[var(--bt-on-smoke-muted)]">
            Chọn ngày giờ và số khách. Nhà hàng gọi lại xác nhận và giữ bàn cho bạn.
          </p>
          {phone ? (
            <a href={telHref(phone)} className="mt-4 inline-flex min-h-[44px] items-center gap-2 text-[17px] font-semibold underline-offset-4 hover:underline">
              <Phone size={18} aria-hidden /> Hoặc gọi {formatPhone(phone)}
            </a>
          ) : null}
        </div>
        {/* Điện thoại: form ngay dưới tiêu đề (khách đặt nhanh), lưu ý nằm dưới form. Máy tính: form cột phải. */}
        <div className="bt-form-card site-on-cream self-start p-6 md:col-start-2 md:row-span-2 md:row-start-1 md:p-9">
          <ReservationForm site={site} idPrefix="home-rv" compact />
        </div>
        <div className="md:col-start-1 md:row-start-2">
          <h3 className="text-[17px] font-semibold">Nên biết trước khi đặt</h3>
          <ul className="mt-3 max-w-[46ch] space-y-2 text-[16px] leading-relaxed text-[var(--bt-on-smoke-muted)]">
            {notes.map((n) => (
              <li key={n} className="flex gap-3">
                <span className="mt-[11px] h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--bt-ink-smoke)]" aria-hidden />
                {n}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
