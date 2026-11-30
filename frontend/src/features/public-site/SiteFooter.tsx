import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import type { PublicSite } from '@/types';
import { HoursList, formatPhone, telHref, weekdayOf } from './parts';
import { openStatus, restaurantNow } from './reservation';

/**
 * Chân trang website (dùng chung mọi trang). Một tiếng nói lớn duy nhất: tên quán khổng lồ ở cuối (DESIGN.md "One Loud
 * Voice"). Phía trên là 4 cột bằng nhau trên cùng một lưới: Địa chỉ · Liên hệ · Giờ mở cửa · Trang. Mỗi cột cùng cấu trúc
 * (đường kẻ mảnh → nhãn → nội dung), cùng cỡ chữ, cùng bắt đầu một hàng.
 * Không có bản đồ, nút chỉ đường, mạng xã hội: quán là quán giả lập (nhóm chốt 30/11/2026); dữ liệu ở Cấu hình vẫn giữ.
 */
export function SiteFooter({ site }: { site: PublicSite }) {
  const { brand, contact } = site;
  const loadedAt = useRef(Date.now());
  const status = openStatus(site.openingHours, restaurantNow(site, loadedAt.current));
  const phone = contact.phone.trim();
  const email = contact.email.trim();
  const address = contact.address.trim();
  const link = 'underline-offset-4 hover:underline';

  return (
    <footer id="lien-he" className="overflow-hidden bg-[var(--bt-coal)] text-[var(--bt-on-coal)]">
      <div className="mx-auto grid max-w-[1440px] gap-x-10 gap-y-12 px-5 pt-20 sm:grid-cols-2 md:px-14 md:pt-28 lg:grid-cols-4">
        {address ? (
          <Col label="Địa chỉ">
            <p className="max-w-[26ch]">{address}</p>
          </Col>
        ) : null}

        <Col label="Liên hệ">
          {phone ? (
            <a href={telHref(phone)} className={`block ${link}`}>{formatPhone(phone)}</a>
          ) : null}
          {email ? (
            <a href={`mailto:${email}`} className={`mt-1 block break-all text-[var(--bt-on-coal-muted)] hover:text-[var(--bt-on-coal)] ${link}`}>{email}</a>
          ) : null}
        </Col>

        <Col label="Giờ mở cửa">
          <p>{status.hours ? `Hôm nay ${status.hours}` : 'Hôm nay nghỉ'}</p>
          <p className="mt-1 flex items-center gap-2 text-[var(--bt-on-coal-muted)]">
            <span className={status.open ? 'h-2 w-2 rounded-full bg-[#5fbf7a]' : 'h-2 w-2 rounded-full bg-[var(--bt-on-coal-muted)]'} aria-hidden />
            {status.open ? 'Đang mở cửa' : 'Đang đóng cửa'}
          </p>
          <details className="bt-hours mt-3">
            <summary className={`inline-flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-[15px] font-semibold ${link}`}>
              Xem cả tuần <ChevronDown size={16} className="bt-hours-chevron" aria-hidden />
            </summary>
            <div className="mt-2 max-w-[320px]">
              <HoursList days={site.openingHours} today={weekdayOf(site.today)} dark />
            </div>
          </details>
        </Col>

        <Col label="Trang">
          <nav aria-label="Liên kết chân trang">
            <ul className="space-y-1">
              <li><Link to="/thuc-don" className={link}>Thực đơn</Link></li>
              <li><Link to="/tin-tuc" className={link}>Tin tức & ưu đãi</Link></li>
              <li><a href="/#dat-ban" className={link}>Đặt bàn</a></li>
              <li><Link to="/dang-nhap" className={`text-[var(--bt-on-coal-muted)] ${link}`}>Đăng nhập nhân viên</Link></li>
            </ul>
          </nav>
        </Col>
      </div>

      {/* Tên quán khổng lồ trải đúng bề ngang lưới cột phía trên (SVG textLength: vừa khít mọi bề rộng màn hình). */}
      <div className="mx-auto max-w-[1440px] px-5 pt-16 md:px-14 md:pt-24" aria-hidden>
        <svg viewBox="0 0 1000 206" className="block w-full select-none" role="presentation">
          <text
            x="0"
            y="200"
            textLength="1000"
            lengthAdjust="spacingAndGlyphs"
            fill="currentColor"
            style={{ fontFamily: 'var(--bt-display)', fontWeight: 800, fontSize: 240, textTransform: 'uppercase' }}
          >
            {brand.name.toUpperCase()}
          </text>
        </svg>
      </div>
      <p className="pb-6 pt-6 text-center text-[13px] text-[var(--bt-on-coal-muted)]">© {site.today.slice(0, 4)} {brand.name}. Bảo lưu mọi quyền.</p>
    </footer>
  );
}

/** Một cột chân trang: đường kẻ mảnh, nhãn nhỏ (chữ thường), nội dung cùng một cỡ chữ. */
function Col({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t border-[rgba(237,230,218,0.18)] pt-5">
      <p className="text-[14px] font-semibold text-[var(--bt-on-coal-muted)]">{label}</p>
      <div className="mt-3 text-[18px] leading-relaxed">{children}</div>
    </div>
  );
}
