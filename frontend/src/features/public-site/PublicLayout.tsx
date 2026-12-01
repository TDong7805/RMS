import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
// Cormorant Garamond: chỉ còn dùng bên trong sách thực đơn (flipbook.css giữ bộ màu cũ tới đợt ảnh món).
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import './site-theme.css';
import './home.css';
// Phong cách "Bếp than đêm" (DESIGN.md): font Barlow Condensed + biến --bt-*, dùng cho cả website.
import './bep-than/bep-than.css';
import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarCheck, Menu, Phone, X } from 'lucide-react';
import { useSite } from './queries';
import { SiteError, SiteSkeleton, telHref } from './parts';
import { SiteFooter } from './SiteFooter';
import { PageLoader } from '@/components/common/PageLoader';
import { useActiveSection, useScrollY } from './motion';
import { SiteAssistant } from './SiteAssistant';
import type { PublicSite } from '@/types';

/**
 * Menu chính: trang Thực đơn (sách lật trang), Tin tức và Liên hệ (chân trang); nút Đặt bàn ngay ở cạnh menu.
 * Link cũ /gioi-thieu, /album chuyển về đầu trang chủ, /lien-he về chân trang (routes.tsx).
 */
export const SITE_NAV: { id?: string; to?: string; label: string }[] = [
  { to: '/thuc-don', label: 'Thực đơn' },
  { to: '/tin-tuc', label: 'Tin tức' },
  { id: 'lien-he', label: 'Liên hệ' },
];

/** Mọi mục của trang chủ theo thứ tự (để biết đang xem mục nào; mục không có trên menu thì không tô mục nào). */
const SECTION_IDS = ['dat-ban', 'lien-he'];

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

  useEffect(() => {
    if (site.data) document.title = site.data.brand.slogan ? `${site.data.brand.name} – ${site.data.brand.slogan}` : site.data.brand.name;
  }, [site.data]);

  return (
    <div className="site-root flex min-h-screen flex-col">
      <SiteHeader site={site.data} home={home} />
      <main id="noi-dung" className="flex-1">
        {site.isError ? (
          <div className="site-container py-28">
            <SiteError onRetry={() => void site.refetch()} retrying={site.isFetching} />
          </div>
        ) : site.data ? (
          <Outlet context={site.data} />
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
  const y = useScrollY();
  const [open, setOpen] = useState(false);
  const active = useActiveSection(SECTION_IDS, home);
  // Trang chủ: trong suốt ở màn hình đầu, lướt qua thì thành thanh đen than đặc (nút Đặt bàn luôn nổi ở mọi chặng).
  const solid = !home || y > window.innerHeight * 0.8 || open;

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
    <header className="site-topbar bt-topbar" data-overlay={home} data-solid={solid} data-open={open}>
      <a href="#noi-dung" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-black">
        Bỏ qua thanh điều hướng
      </a>
      <div className="mx-auto flex h-full max-w-[1440px] items-center gap-6 px-4 md:px-8">
        <Link
          to="/"
          onClick={(e) => {
            if (home) {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
              window.history.replaceState(null, '', '/');
            }
          }}
          className="flex min-w-0 items-center gap-2.5"
          aria-label={name ? `${name} – Trang chủ` : 'Trang chủ'}
        >
          {site?.brand.logo ? <img src={site.brand.logo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" /> : null}
          {name ? <span className="site-display truncate text-[21px] font-semibold tracking-tight">{name}</span> : <SiteSkeleton className="h-5 w-32" />}
        </Link>

        <nav aria-label="Menu chính" className="ml-auto hidden items-center gap-6 lg:flex xl:gap-8">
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
          <a href="/#dat-ban" onClick={go('dat-ban')} className="site-btn site-btn-primary h-11 px-4 text-[14px] sm:px-5">
            <CalendarCheck size={16} aria-hidden /> <span className="sm:hidden">Đặt bàn</span><span className="hidden sm:inline">Đặt bàn ngay</span>
          </a>
          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-[2px] border border-white/30 lg:hidden"
            aria-label={open ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={open}
            aria-controls="menu-di-dong"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
          </button>
        </div>
      </div>

      {open ? (
        <div id="menu-di-dong" className="site-mobile-menu fixed inset-x-0 bottom-0 top-[var(--site-header-h)] overflow-y-auto bg-[var(--site-ink)] lg:hidden">
          <nav aria-label="Menu chính (điện thoại)" className="px-6 py-8">
            <ul className="space-y-1">
              {SITE_NAV.map((item, i) => (
                <li key={item.label} style={{ '--i': i } as CSSProperties}>
                  {item.id ? (
                    <a href={`/#${item.id}`} onClick={go(item.id)} className="site-display block py-2.5 text-[34px] leading-tight text-[var(--site-cream)]">{item.label}</a>
                  ) : (
                    <Link to={item.to!} className="site-display block py-2.5 text-[34px] leading-tight text-[var(--site-cream)]">{item.label}</Link>
                  )}
                </li>
              ))}
            </ul>
            <a href="/#dat-ban" onClick={go('dat-ban')} className="site-btn site-btn-primary mt-8 w-full">
              <CalendarCheck size={17} aria-hidden /> Đặt bàn ngay
            </a>
            {site ? (
              <a href={telHref(site.contact.phone)} className="site-btn site-btn-outline mt-3 w-full text-[var(--site-cream)]">
                <Phone size={16} aria-hidden /> Gọi {site.contact.phone}
              </a>
            ) : null}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
