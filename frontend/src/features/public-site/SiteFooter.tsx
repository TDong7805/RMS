import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, ChevronDown } from 'lucide-react';
import type { PublicSite } from '@/types';
import { HoursList, formatPhone, telHref, weekdayOf } from './parts';
import { openStatus, restaurantNow } from './reservation';

/**
 * Chân trang website (dùng chung mọi trang), phong cách "Steakhouse sang trọng": nền than thẫm, tên quán serif chữ lớn ở giữa
 * kèm vạch trang trí đồng, lời mời đặt bàn, rồi 4 cột thẳng hàng: Địa chỉ · Liên hệ · Giờ mở cửa · Trang.
 * Không có bản đồ, nút chỉ đường, mạng xã hội: quán là quán giả lập (nhóm chốt 30/11/2026); dữ liệu ở Cấu hình vẫn giữ.
 */
export function SiteFooter({ site }: { site: PublicSite }) {
  const { brand, contact } = site;
  const loadedAt = useRef(Date.now());
  const status = openStatus(site.openingHours, restaurantNow(site, loadedAt.current));
  const phone = contact.phone.trim();
  const email = contact.email.trim();
  const address = contact.address.trim();
  const link = 'underline-offset-4 hover:text-[var(--site-gold-light)] hover:underline';

  return (
    <footer id="lien-he" className="site-footer overflow-hidden">
      <div className="site-container pt-20 text-center md:pt-28">
        <div className="site-ornament mx-auto w-fit" aria-hidden><i /></div>
        <p className="site-display mt-6 text-[clamp(44px,7vw,96px)] uppercase tracking-[0.06em]">{brand.name}</p>
        {brand.slogan.trim() ? <p className="site-display mt-2 text-[22px] italic text-[var(--site-on-dark-muted)]">{brand.slogan}</p> : null}
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link to="/#dat-ban" className="site-btn site-btn-gold">
            <CalendarCheck size={16} aria-hidden /> Đặt bàn
          </Link>
          {phone ? (
            <a href={telHref(phone)} className="site-btn site-btn-line">Gọi {formatPhone(phone)}</a>
          ) : null}
        </div>
      </div>

      <div className="site-container grid gap-x-10 gap-y-10 pt-20 sm:grid-cols-2 md:pt-24 lg:grid-cols-4">
        {address ? (
          <Col label="Địa chỉ">
            <p className="max-w-[28ch]">{address}</p>
          </Col>
        ) : null}

        <Col label="Liên hệ">
          {phone ? (
            <a href={telHref(phone)} className={`block ${link}`}>{formatPhone(phone)}</a>
          ) : null}
          {email ? (
            <a href={`mailto:${email}`} className={`mt-1 block break-all text-[var(--site-on-dark-muted)] ${link}`}>{email}</a>
          ) : null}
        </Col>

        <Col label="Giờ mở cửa">
          <p>{status.hours ? `Hôm nay ${status.hours}` : 'Hôm nay nghỉ'}</p>
          <p className="mt-1 flex items-center gap-2 text-[var(--site-on-dark-muted)]">
            <span className={status.open ? 'h-2 w-2 rounded-full bg-[#6cc28a]' : 'h-2 w-2 rounded-full bg-[var(--site-on-dark-muted)]'} aria-hidden />
            {status.open ? 'Đang mở cửa' : 'Đang đóng cửa'}
          </p>
          <details className="site-details mt-2">
            <summary className={`inline-flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-[14.5px] font-semibold text-[var(--site-gold)] ${link}`}>
              Xem cả tuần <ChevronDown size={16} className="site-details-chevron" aria-hidden />
            </summary>
            <div className="mt-2 max-w-[320px]">
              <HoursList days={site.openingHours} today={weekdayOf(site.today)} dark />
            </div>
          </details>
        </Col>

        <Col label="Trang">
          <nav aria-label="Liên kết chân trang">
            <ul className="space-y-1.5">
              <li><Link to="/#gioi-thieu" className={link}>Giới thiệu</Link></li>
              <li><Link to="/thuc-don" className={link}>Thực đơn</Link></li>
              <li><Link to="/tin-tuc" className={link}>Tin tức & ưu đãi</Link></li>
              <li><Link to="/#dat-ban" className={link}>Đặt bàn</Link></li>
            </ul>
          </nav>
        </Col>
      </div>

      <div className="site-container mt-16 border-t border-[var(--site-dark-line)] py-6 md:mt-20">
        <p className="text-center text-[13px] tracking-[0.04em] text-[var(--site-on-dark-muted)]">© {site.today.slice(0, 4)} {brand.name}. Bảo lưu mọi quyền.</p>
      </div>
    </footer>
  );
}

/** Một cột chân trang: đường kẻ mảnh màu đồng, nhãn chữ hoa nhỏ, nội dung cùng một cỡ chữ. */
function Col({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="site-footer-col">
      <p className="site-footer-label">{label}</p>
      <div className="mt-4 text-[16.5px] leading-relaxed">{children}</div>
    </div>
  );
}
