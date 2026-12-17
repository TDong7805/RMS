import { useState, type ComponentType, type ReactNode } from 'react';
import { useOutletContext } from 'react-router-dom';
import { AlertTriangle, ImageOff, RefreshCw, type LucideProps } from 'lucide-react';
import { cn } from '@/lib/cn';
import { WEEKDAYS } from '@/lib/labels';
import type { OpeningDay, PublicSite } from '@/types';
import { GoldDust, RiseText } from './home/effects';

/** Dữ liệu chung của website (PublicLayout tải một lần rồi truyền cho mọi trang qua Outlet context). */
export function useSiteData(): PublicSite {
  return useOutletContext<PublicSite>();
}

/** "02838226868" → "tel:02838226868" */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Số điện thoại để hiển thị: bàn 028 3822 6868, di động 0912 345 678; dạng khác giữ nguyên. */
export function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('02')) return `${d.slice(0, 3)} ${d.slice(3, 7)} ${d.slice(7)}`;
  if (d.length === 10 && d.startsWith('0')) return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  return phone.trim();
}

/** Ngày trong tuần của chuỗi yyyy-MM-dd (0 = Chủ nhật), không lệch múi giờ. */
export function weekdayOf(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Thứ hai → Chủ nhật, giống thói quen đọc lịch của khách. */
export const mondayFirst = (days: OpeningDay[]) => [...days].sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7));

/* ------------------------------------------------------------ Bố cục */

export function SectionHeading({ eyebrow, title, description, align = 'center', dark, id }: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: 'center' | 'left';
  dark?: boolean;
  id?: string;
}) {
  return (
    <div className={cn('max-w-[720px]', align === 'center' ? 'mx-auto text-center' : '')}>
      {eyebrow ? <p className={cn('site-eyebrow', dark && 'is-dark', align === 'center' && 'is-center')}>{eyebrow}</p> : null}
      <h2 id={id} className={cn('site-display text-[40px] md:text-[58px]', eyebrow && 'mt-5', dark ? 'text-[var(--site-on-dark)]' : '')}>{title}</h2>
      {description ? (
        <p className={cn('site-copy mt-5', align === 'center' && 'mx-auto', 'max-w-[60ch]', dark ? 'text-[var(--site-on-dark-muted)]' : 'text-[var(--site-muted)]')}>{description}</p>
      ) : null}
    </div>
  );
}

/**
 * Dải tiêu đề đầu trang con (Thực đơn dạng danh sách, Tin tức): nền than thẫm có quầng sáng đồng, nhãn nhỏ + tiêu đề serif lớn
 * căn giữa (trồi lên từng từ), vạch trang trí ở dưới, bụi vàng bay ở nền.
 */
export function PageBanner({ eyebrow, title, subtitle }: { eyebrow?: string; title: string; subtitle?: string }) {
  return (
    <section className="site-ph relative overflow-hidden text-[var(--site-on-dark)]">
      <GoldDust density={6} />
      <div className="site-container relative z-[2] pb-16 pt-20 text-center md:pb-24 md:pt-28">
        {eyebrow ? <p className="site-eyebrow is-dark is-center site-fade-up">{eyebrow}</p> : null}
        <h1 className="site-display mt-5 text-[clamp(48px,7vw,96px)]"><RiseText text={title} delay={120} /></h1>
        {subtitle ? <p className="site-copy site-fade-up mx-auto mt-5 max-w-[56ch] text-[var(--site-on-dark-muted)]" style={{ animationDelay: '450ms' }}>{subtitle}</p> : null}
        <div className="site-ornament mx-auto mt-8 w-fit" aria-hidden><i /></div>
      </div>
    </section>
  );
}

/** Ảnh có khung nền ấm; ảnh lỗi / chưa có thì hiện biểu tượng thay vì ô trống. */
export function SiteImage({ src, alt, className, eager }: { src: string | null; alt: string; className?: string; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <div className={cn('site-img flex items-center justify-center text-[var(--site-muted)]', className)} role="img" aria-label={alt}>
        <ImageOff size={28} strokeWidth={1.5} aria-hidden />
      </div>
    );
  }
  return <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} onError={() => setBroken(true)} className={cn('site-img', className)} />;
}

/* ------------------------------------------------------------ Trạng thái tải / lỗi / trống */

export function SiteSkeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[4px] bg-[var(--site-surface-2)]', className)} aria-hidden />;
}

export function SiteError({ title = 'Không tải được dữ liệu', message, onRetry, retrying }: {
  title?: string;
  message?: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div role="alert" className="mx-auto flex max-w-[460px] flex-col items-center rounded-[4px] border border-[var(--site-border)] bg-[var(--site-surface)] px-6 py-10 text-center">
      <AlertTriangle size={32} className="text-[var(--site-danger)]" aria-hidden />
      <p className="mt-3 text-[17px] font-semibold">{title}</p>
      <p className="mt-1 text-[14px] text-[var(--site-muted)]">{message ?? 'Kết nối tới nhà hàng đang gián đoạn. Vui lòng thử lại sau ít phút.'}</p>
      <button type="button" className="site-btn site-btn-ghost mt-5" onClick={onRetry} disabled={retrying}>
        <RefreshCw size={16} className={retrying ? 'animate-spin' : ''} aria-hidden /> Thử lại
      </button>
    </div>
  );
}

export function SiteEmpty({ icon: Icon, title, description, action }: {
  icon: ComponentType<LucideProps>;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-[460px] flex-col items-center px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--site-primary-soft)] text-[var(--site-primary)]">
        <Icon size={26} aria-hidden />
      </span>
      <p className="mt-4 text-[17px] font-semibold">{title}</p>
      {description ? <p className="mt-1 text-[14px] text-[var(--site-muted)]">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------ Giờ mở cửa, mạng xã hội */

export function HoursList({ days, today, dark }: { days: OpeningDay[]; today?: number; dark?: boolean }) {
  return (
    <ul className="space-y-1.5 text-[14.5px]">
      {mondayFirst(days).map((d) => (
        <li
          key={d.day}
          className={cn(
            'flex justify-between gap-4 rounded-[var(--site-radius)] px-2 py-1',
            d.day === today && (dark ? 'bg-[rgba(217,119,63,0.14)] font-semibold text-[var(--site-gold-light)]' : 'bg-[var(--site-primary-soft)] font-semibold text-[var(--site-primary)]'),
          )}
        >
          <span>{WEEKDAYS[d.day]}{d.day === today ? ' (hôm nay)' : ''}</span>
          <span className={cn(!d.open && (dark ? 'text-[var(--site-on-dark-muted)]' : 'text-[var(--site-muted)]'))}>
            {d.open ? `${d.openTime} – ${d.closeTime}` : 'Nghỉ'}
          </span>
        </li>
      ))}
    </ul>
  );
}
