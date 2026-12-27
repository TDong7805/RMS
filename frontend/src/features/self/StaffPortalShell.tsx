import type { ReactNode } from 'react';
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, FileText, HandPlatter, Home, Package, UserRound, Users } from 'lucide-react';
import { NotificationMenu } from '@/components/layout/NotificationMenu';
import { UserMenu } from '@/components/layout/UserMenu';
import { useStaffLive } from '@/features/notifications/hooks';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { useStaffShell } from '@/lib/staff-shell';

/*
 * Cổng nhân viên /nhan-vien (27/11/2026) — tài khoản RIÊNG của thu ngân / bếp / kho: việc của riêng mình (chấm công khuôn mặt,
 * ca làm, lịch sử, phiếu lương, hồ sơ). Thu ngân thêm việc văn phòng: Chấm công nhân viên, Bảng lương của cả quán.
 * 11/12/2026 — thanh trên (máy tính), chung mọi vai trò: trái = logo về Tổng quan; giữa chỉ 2 loại mục: "khu làm việc của bạn"
 * (kho: Về khu Kho) và "việc văn phòng" theo quyền (thu ngân); phải = chuông + tài khoản. Mục cá nhân mở từ trang Tổng quan,
 * trang con có dòng "Tổng quan › …" + nút quay lại. Điện thoại giữ thanh dưới Hôm nay / Ca làm / Phiếu lương / Hồ sơ.
 */

export const PORTAL_PATHS = {
  home: '/nhan-vien',
  notifications: '/nhan-vien/thong-bao',
  attendance: '/nhan-vien/van-phong/cham-cong',
  payroll: '/nhan-vien/van-phong/bang-luong',
} as const;

/** Mục cá nhân: trang chủ hoặc /nhan-vien?tab=… (MyInfo). */
export const PORTAL_TABS = [
  { tab: '', label: 'Hôm nay', icon: Home },
  { tab: 'shifts', label: 'Ca làm', icon: CalendarDays },
  { tab: 'payslips', label: 'Phiếu lương', icon: FileText },
  { tab: 'profile', label: 'Hồ sơ', icon: UserRound },
] as const;

export function StaffPortalShell({ children, wide = false, hero, crumb }: {
  children: ReactNode;
  /** Trang văn phòng (bảng rộng). */
  wide?: boolean;
  /** Phần thêm trong đầu trang màu chàm (trang chủ điện thoại: dải tuần + dải giờ ca). */
  hero?: ReactNode;
  /** Tên trang con → dòng "Tổng quan › {crumb}" + nút quay lại. Bỏ trống ở trang Tổng quan. */
  crumb?: string;
}) {
  useStaffShell();
  useStaffLive(); // thông báo (duyệt nghỉ phép, đổi ca...) hiện ngay, không cần tải lại trang
  const { data: user } = useAuth();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const office = user?.role === 'cashier'
    ? [
        { to: PORTAL_PATHS.attendance, label: 'Chấm công nhân viên', icon: ClipboardCheck },
        { to: PORTAL_PATHS.payroll, label: 'Bảng lương', icon: Users },
      ]
    : [];
  const workArea = user?.role === 'warehouse' ? { to: '/kho', label: 'Về khu Kho', icon: Package }
    : user?.role === 'waiter' ? { to: '/phuc-vu', label: 'Về khu Phục vụ', icon: HandPlatter } : null;
  const onHome = pathname === PORTAL_PATHS.home;
  const tabParam = params.get('tab') ?? '';
  // Thanh dưới: mục cha được tô. Ca làm / Phiếu lương / Hồ sơ là chính nó; còn lại (Lịch sử, Thông báo, văn phòng) → Hôm nay.
  const curTab = onHome && PORTAL_TABS.some((t) => t.tab === tabParam) ? tabParam : '';
  const tabTo = (tab: string) => (tab ? `${PORTAL_PATHS.home}?tab=${tab}` : PORTAL_PATHS.home);

  const topLink = (active: boolean) =>
    cn('inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[6px] px-3 text-[14px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white',
      active ? 'bg-[var(--bar-active)] text-[var(--bar-active-text)]' : 'text-[var(--on-accent-muted)] hover:bg-white/10 hover:text-white');

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="bg-[var(--bar-bg)] shadow-[inset_0_-2px_0_var(--ember)] text-white">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2.5 px-3 sm:px-4">
          <a href={PORTAL_PATHS.home} title="Về trang đầu" className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-[6px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" aria-label="Cổng nhân viên — về Tổng quan">
            <span className="rm-display grid h-9 w-9 shrink-0 place-items-center rounded-[9px] bg-[linear-gradient(140deg,#b3262e,#7a1419)] text-[16px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_6px_16px_-6px_rgba(226,88,43,0.55)]" aria-hidden>RB</span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-bold">Cổng nhân viên</span>
              <span className="block truncate text-[12px] text-[var(--on-accent-muted)]">{user?.roleLabel ?? ''}</span>
            </span>
          </a>
          {workArea || office.length ? (
            <nav aria-label="Khu làm việc" className="no-scrollbar ml-3 hidden min-w-0 items-center gap-1 overflow-x-auto md:flex">
              {workArea ? (
                <Link to={workArea.to} className={topLink(false)}>
                  <workArea.icon size={16} aria-hidden />{workArea.label}
                </Link>
              ) : null}
              {office.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} className={({ isActive }) => topLink(isActive)}>
                  <Icon size={16} aria-hidden className="hidden lg:block" />{label}
                </NavLink>
              ))}
            </nav>
          ) : null}
          <span className="flex-1" />
          <NotificationMenu allHref={PORTAL_PATHS.notifications} onDark />
          <UserMenu onDark />
        </div>
        {hero ? <div className="mx-auto max-w-2xl px-3 pb-4 sm:px-4 md:px-0">{hero}</div> : null}
      </header>
      <main className="flex-1 p-3 pb-24 sm:p-4 md:pb-6">
        {/* Trang con: cùng khung 1400px với thanh trên để mép trái dòng "Tổng quan ›" không nhảy giữa các trang (critique 11/12);
            trang không cần rộng thì nội dung giới hạn 5xl, canh trái. */}
        <div className={wide || crumb ? 'mx-auto max-w-[1400px]' : undefined}>
          {crumb ? (
            <nav aria-label="Vị trí" className="mb-3 flex items-center gap-1 text-[14px]">
              <Link to={PORTAL_PATHS.home} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-[6px] px-2 font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">
                <ChevronLeft size={18} aria-hidden />Tổng quan
              </Link>
              <ChevronRight size={14} aria-hidden className="text-[var(--text-muted)]" />
              <span aria-current="page" className="font-semibold text-[var(--text-primary)]">{crumb}</span>
            </nav>
          ) : null}
          {crumb && !wide ? <div className="max-w-5xl">{children}</div> : children}
        </div>
      </main>

      {/* Điện thoại: thanh dưới cho các mục cá nhân. */}
      <nav aria-label="Mục của tôi" className="fixed inset-x-0 bottom-0 z-20 grid h-16 grid-cols-4 border-t border-[var(--border)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)] md:hidden">
        {PORTAL_TABS.map(({ tab, label, icon: Icon }) => {
          const active = curTab === tab;
          const exact = active && onHome && tabParam === tab;
          return (
            <Link key={label} to={tabTo(tab)} aria-current={exact ? 'page' : undefined} className={cn('flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold', active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]')}>
              <Icon size={22} strokeWidth={active ? 2.2 : 1.8} aria-hidden />{label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
