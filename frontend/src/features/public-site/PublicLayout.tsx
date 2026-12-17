import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
// Cormorant Garamond: phông tiêu đề của cả website (phong cách "Steakhouse sang trọng"), có đủ dấu tiếng Việt.
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import './site-theme.css';
import './home.css';
import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarCheck, Menu, Phone, X } from 'lucide-react';
import { useSite } from './queries';
import { SiteError, SiteSkeleton, telHref } from './parts';
import { SiteFooter } from './SiteFooter';
import { PageLoader } from '@/components/common/PageLoader';
import { useActiveSection, useScrollProgressBar, useScrolledPast } from './motion';
import { SiteAssistant } from './SiteAssistant';
import type { PublicSite } from '@/types';

/**
 * Menu chính: Giới thiệu (mục ở trang chủ), Thực đơn (sách lật trang), Tin tức và Liên hệ (chân trang); nút Đặt bàn ở cạnh menu.
 * Link cũ /gioi-thieu, /album chuyển về đầu trang chủ, /lien-he về chân trang (routes.tsx).
 */
export const SITE_NAV: { id?: string; to?: string; label: string }[] = [
  { id: 'gioi-thieu', label: 'Giới thiệu' },
  { to: '/thuc-don', label: 'Thực đơn' },
  { to: '/tin-tuc', label: 'Tin tức' },
  { id: 'lien-he', label: 'Liên hệ' },
];

/** Mọi mục của trang chủ theo thứ tự (để biết đang xem mục nào; mục không có trên menu thì không tô mục nào). */
const SECTION_IDS = ['gioi-thieu', 'mon-dac-trung', 'dat-ban', 'lien-he'];

/** Cuộn tới một mục ở trang chủ (chừa chỗ thanh trên nhờ scroll-margin-top). */
export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return true;
}

/**
 * Khung chung của website khách hàng: thanh trên (trang chủ: trong suốt đè lên ảnh, cuộn xuống thì có nền), nút nổi
 * chân trang (liên hệ, giờ mở cửa, mạng xã hội, tên quán chữ cực lớn). Tải thông tin nhà hàng một lần
 * (GET /api/public/site) rồi truyền cho trang con qua Outlet context (useSiteData trong parts.tsx).
 */
export default function PublicLayout() {
  const site = useSite();
  const location = useLocation();
  const home = location.pathname === '/';

  // Đổi trang → về đầu trang (React Router không tự làm). Có #mục thì trang chủ tự cuộn tới mục đó.
  useEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0 });
  }, [location.pathname, location.hash]);

  // Tiêu đề tab: từng trang tự đặt bằng usePageTitle (BUG-018), layout không đặt để khỏi ghi đè.

  return (
    <div className="site-root flex min-h-screen flex-col">
      <SiteHeader site={site.data} home={home} />
      <main id="noi-dung" className="flex-1">
        {site.isError ? (
          <div className="site-container py-28">
            <SiteError onRetry={() => void site.refetch()} retrying={site.isFetching} />
          </div>
        ) : site.data ? (
          // key theo đường dẫn: đổi trang thì nội dung hiện mờ dần + trồi nhẹ (.rb-page).
          <div key={location.pathname} className="rb-page">
            <Outlet context={site.data} />
          </div>
        ) : (
          // Đang tải dữ liệu quán: giữ màn hình chờ nối tiếp tới khi trang hiện (không để lộ chân trang Liên hệ trước).
          <>
            <div className="min-h-[100svh]" aria-hidden />
            <PageLoader ground="coal" />
          </>
        )}
      </main>
      {site.data ? <SiteFooter site={site.data} /> : null}
      {site.data ? <SiteAssistant /> : null}
    </div>
  );
}

/* ------------------------------------------------------------ Thanh trên */

function SiteHeader({ site, home }: { site: PublicSite | undefined; home: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const scrolled = useScrolledPast(0.6);
  const progressRef = useScrollProgressBar<HTMLSpanElement>();
  const [open, setOpen] = useState(false);
  const active = useActiveSection(SECTION_IDS, home);
  // Trang chủ: trong suốt ở màn hình đầu, lướt qua thì thành thanh than thẫm (nút Đặt bàn luôn có trên thanh).
  const solid = !home || scrolled || open;

  useEffect(() => setOpen(false), [location.pathname, location.hash]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  /** Bấm mục của trang chủ: đang ở trang chủ thì cuộn mượt, trang khác thì về trang chủ rồi cuộn. */
  const go = (id: string) => (e: MouseEvent) => {
    e.preventDefault();
    setOpen(false);
    if (home && scrollToSection(id)) window.history.replaceState(null, '', `/#${id}`);
    else navigate(`/#${id}`);
  };

  const name = site?.brand.name ?? '';

  return (
    <header className="site-topbar" data-overlay={home} data-solid={solid} data-open={open}>
      <a href="#noi-dung" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-black">
        Bỏ qua thanh điều hướng
      </a>
      <div className="mx-auto flex h-full max-w-[1440px] items-center gap-3 px-4 sm:gap-6 sm:px-5 md:px-10">
        <Link
          to="/"
          onClick={(e) => {
            if (home) {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
              window.history.replaceState(null, '', '/');
            }
          }}
          className="flex min-w-0 items-center gap-3"
          aria-label={name ? `${name} – Trang chủ` : 'Trang chủ'}
        >
          {site?.brand.logo ? <img src={site.brand.logo} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-[var(--site-gold-line)]" /> : null}
          {name ? <span className="site-brandmark truncate">{name}</span> : <SiteSkeleton className="h-5 w-32" />}
        </Link>

        <nav aria-label="Menu chính" className="ml-auto hidden items-center gap-8 lg:flex xl:gap-10">
          {SITE_NAV.map((item) =>
            item.id ? (
              <a key={item.id} href={`/#${item.id}`} onClick={go(item.id)} className="site-navlink" aria-current={active === item.id ? 'true' : undefined}>
                {item.label}
              </a>
            ) : (
              <Link key={item.to} to={item.to!} className="site-navlink" aria-current={location.pathname.startsWith(item.to!) ? 'page' : undefined}>
                {item.label}
              </Link>
            ),
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          {/* Nút đặt bàn luôn có trên thanh trên ở mọi trang (không còn nút nổi); điện thoại rút gọn chữ thành "Đặt bàn". */}
          <a
            href="/#dat-ban"
            onClick={go('dat-ban')}
            className={`site-btn site-topbar-cta ${solid ? 'site-btn-gold' : 'site-btn-line'}`}
          >
            <CalendarCheck size={15} aria-hidden /> Đặt bàn
          </a>
          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-[var(--site-radius)] border border-[var(--site-gold-line)] text-[var(--site-gold)] lg:hidden"
            aria-label={open ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={open}
            aria-controls="menu-di-dong"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
          </button>
        </div>
      </div>

      {/* Vạch vàng ở đáy thanh trên: đã cuộn được bao nhiêu phần trang. */}
      <span ref={progressRef} className="rb-progress" aria-hidden />
      {open ? (
        <div id="menu-di-dong" className="site-mobile-menu fixed inset-x-0 bottom-0 top-[var(--site-header-h)] overflow-y-auto bg-[var(--site-dark)] lg:hidden">
          <nav aria-label="Menu chính (điện thoại)" className="px-6 py-10">
            <p className="site-eyebrow is-dark mb-6">Menu</p>
            <ul className="space-y-1">
              {SITE_NAV.map((item, i) => (
                <li key={item.label} style={{ '--i': i } as CSSProperties}>
                  {item.id ? (
                    <a href={`/#${item.id}`} onClick={go(item.id)} className="site-display block border-b border-[var(--site-dark-line)] py-3.5 text-[36px] leading-tight text-[var(--site-on-dark)]">{item.label}</a>
                  ) : (
                    <Link to={item.to!} className="site-display block border-b border-[var(--site-dark-line)] py-3.5 text-[36px] leading-tight text-[var(--site-on-dark)]">{item.label}</Link>
                  )}
                </li>
              ))}
            </ul>
            <a href="/#dat-ban" onClick={go('dat-ban')} className="site-btn site-btn-gold mt-10 w-full">
              <CalendarCheck size={17} aria-hidden /> Đặt bàn ngay
            </a>
            {site ? (
              <a href={telHref(site.contact.phone)} className="site-btn site-btn-line mt-3 w-full">
                <Phone size={16} aria-hidden /> Gọi {site.contact.phone}
              </a>
            ) : null}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
