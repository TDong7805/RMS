import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Clock, MapPin, Phone } from 'lucide-react';
import type { PublicSite } from '@/types';
import { scrollToSection } from '../PublicLayout';
import { formatPhone, telHref } from '../parts';
import { openStatus, restaurantNow } from '../reservation';
import { HERO_FALLBACK } from './assets';
import { GoldDust } from './effects';

/**
 * Đầu trang chủ (17/12/2026): một ảnh tràn màn hình + tên quán chữ rất lớn ở giữa, kiểu nhà hàng cao cấp.
 *  - Ảnh: Cấu hình → Website → "Ảnh đầu trang chủ" (brand.heroImage); chưa có thì dùng ảnh mặc định HERO_FALLBACK.
 *  - Giữa: danh hiệu (có đường kẻ hai bên), tên quán (h1), khẩu hiệu nghiêng, hai nút Đặt bàn · Xem thực đơn.
 *  - Dải mảnh ở đáy: giờ mở cửa · địa chỉ · điện thoại.
 * Ảnh phủ tối vừa đủ để chữ trắng đọc rõ (đậm hơn ở giữa và ở đáy). Hiệu ứng: ảnh phóng nhẹ về cỡ thật khi tải, chữ hiện dần
 * lần lượt, bụi đồng bay nhẹ. Chỉ đổi opacity / transform.
 */
export function HomeHero({ site }: { site: PublicSite }) {
  const { brand, contact } = site;
  const loadedAt = useRef(Date.now());
  const status = openStatus(site.openingHours, restaurantNow(site, loadedAt.current));
  const slogan = brand.slogan.trim();
  const award = brand.award.trim();
  const phone = contact.phone.trim();
  const address = contact.address.trim();
  const delay = (ms: number) => ({ animationDelay: `${ms}ms` });

  return (
    <section className="rb-hero" aria-labelledby="rb-hero-title">
      <div className="rb-hero-media" aria-hidden>
        <img src={brand.heroImage || HERO_FALLBACK} alt="" {...{ fetchpriority: 'high' }} />
      </div>
      <GoldDust density={6} />

      <div className="rb-hero-center">
        <p className="rb-hero-award site-fade-up" style={delay(150)}>
          <i aria-hidden />
          {award || 'Steakhouse · Bò nướng than hồng'}
          <i aria-hidden />
        </p>
        <h1 id="rb-hero-title" className="rb-hero-name site-display site-fade-up" style={delay(300)}>
          {brand.name}
        </h1>
        {slogan ? <p className="rb-hero-slogan site-display site-fade-up" style={delay(500)}>{slogan}</p> : null}
        <div className="rb-hero-actions site-fade-up" style={delay(680)}>
          <a
            href="/#dat-ban"
            onClick={(e) => {
              if (scrollToSection('dat-ban')) {
                e.preventDefault();
                window.history.replaceState(null, '', '/#dat-ban');
              }
            }}
            className="site-btn site-btn-gold rb-btn-pulse"
          >
            <CalendarCheck size={16} aria-hidden /> Đặt bàn
          </a>
          <Link to="/thuc-don" className="site-btn site-btn-line">Xem thực đơn</Link>
        </div>
      </div>

      <ul className="rb-hero-strip site-fade-up" style={delay(850)}>
        <li>
          <Clock size={16} aria-hidden />
          <span>
            {status.hours ? `Hôm nay ${status.hours}` : 'Hôm nay nghỉ'}
            <span className={status.open ? 'rb-hero-open is-open' : 'rb-hero-open'}> · {status.open ? 'Đang mở cửa' : 'Đang đóng cửa'}</span>
          </span>
        </li>
        {address ? (
          <li>
            <MapPin size={16} aria-hidden />
            <span>{address}</span>
          </li>
        ) : null}
        {phone ? (
          <li>
            <Phone size={16} aria-hidden />
            <a href={telHref(phone)} className="underline-offset-4 hover:text-[var(--site-on-dark)] hover:underline">
              {formatPhone(phone)}
            </a>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
