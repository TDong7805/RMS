import { useEffect, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Bell, ClipboardList, KeyRound, LayoutGrid, LogOut, Receipt, UserRound, Wallet, WifiOff, X } from 'lucide-react';
import { CASHIER_STREAM, getCashierFloor } from '@/api/ordering';
import { NotificationMenu } from '@/components/layout/NotificationMenu';
import { useNotificationLiveEvent } from '@/features/notifications/hooks';
import { ConfirmDialog } from '@/components/common/Modal';
import { useLiveEvents } from '@/features/ordering/live';
import { useAuth, useLogout } from '@/lib/auth';
import { useStaffShell } from '@/lib/staff-shell';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/cn';

/*
 * Khung Thu ngân. 10/12/2026 (hướng "Dải việc trên, sơ đồ rộng"): thanh trên màu chàm như khu Quản lý, có tab các trang
 * (Sơ đồ bàn · Đơn hàng · Yêu cầu · Hóa đơn · Kết ca) thay cho menu ☰; tiền đã thu hôm nay, giờ, chuông, nút tài khoản
 * (Thông báo, Đổi mật khẩu, Đăng xuất có hỏi lại).
 * 27/11/2026: màn này chỉ mở bằng tài khoản MÀN HÌNH CHUNG (khu.thu.ngan). Chấm công nhân viên, Bảng lương nằm ở
 * Cổng nhân viên của tài khoản riêng thu ngân (/nhan-vien/van-phong/…) — không mở bảng lương trên máy quầy dùng chung.
 */

export const CASHIER_FLOOR_KEY = ['thu-ngan', 'floor'] as const;

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const TABS = [
  { to: '/thu-ngan', label: 'Sơ đồ bàn', Icon: LayoutGrid, end: true },
  { to: '/thu-ngan/don-hang', label: 'Đơn hàng', Icon: ClipboardList },
  { to: '/thu-ngan/yeu-cau', label: 'Yêu cầu', Icon: Bell, count: 'requests' as const },
  { to: '/thu-ngan/hoa-don', label: 'Hóa đơn', Icon: Wallet, count: 'unpaid' as const },
  // V40: kết ca, kiểm két.
  { to: '/thu-ngan/ket-ca', label: 'Kết ca', Icon: Banknote },
];

export function CashierShell({ children, fill = false, toolbar }: {
  children: ReactNode;
  /** Màn POS (sơ đồ) chiếm hết chiều cao; không có = trang phụ. */
  fill?: boolean;
  /** Ô thêm trên thanh chàm (ví dụ tìm bàn của màn sơ đồ). */
  toolbar?: ReactNode;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const now = useClock();
  // Dùng chung dữ liệu sơ đồ bàn để hiện số yêu cầu / hóa đơn chưa thu trên tab (tự cập nhật trực tiếp).
  const floor = useQuery({ queryKey: CASHIER_FLOOR_KEY, queryFn: getCashierFloor, refetchInterval: 10_000 });
  const onNotification = useNotificationLiveEvent();
  const { connected } = useLiveEvents(CASHIER_STREAM, [CASHIER_FLOOR_KEY, ['thu-ngan']], undefined, { notification: onNotification });
  const [menu, setMenu] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const logout = useLogout();
  const counts = { requests: (floor.data?.requestCount ?? 0) + (floor.data?.messageCount ?? 0), unpaid: floor.data?.unpaidCount ?? 0 };

  // Bộ màu chàm của khu Quản lý, luôn nền sáng (cả hộp thoại / menu nổi) — lib/staff-shell.
  useStaffShell();

  return (
    <div data-theme="light" className="flex h-dvh flex-col bg-[var(--bg-page)] text-[var(--text-primary)] [color-scheme:light]">
      <header className="flex h-14 shrink-0 items-center gap-3 bg-[var(--bar-bg)] shadow-[inset_0_-2px_0_var(--ember)] px-3 text-white xl:gap-4 xl:px-5">
        {/* Thẻ <a> thường (không dùng router): bấm logo tải lại hẳn trang đầu khu Thu ngân. */}
        <a href="/thu-ngan" title="Về trang đầu" aria-label="Thu ngân — về sơ đồ bàn" className="flex items-center gap-2.5 rounded-[8px] pr-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
          <span className="rm-display grid h-9 w-9 shrink-0 place-items-center rounded-[9px] bg-[linear-gradient(140deg,#b3262e,#7a1419)] text-[16px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_6px_16px_-6px_rgba(226,88,43,0.55)]" aria-hidden>RB</span>
          {/* Chỉ hiện chữ từ 1280px: ở 1024 khối chữ này đẩy tab "Kết ca" ra ngoài thanh (lỗi TN-01). */}
          <span className="hidden whitespace-nowrap text-left leading-tight xl:block">
            <span className="block text-[15px] font-bold">Thu ngân</span>
            <span className="block text-[12px] text-[var(--on-accent-muted)]">{now.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' })}</span>
          </span>
        </a>

        <nav aria-label="Trang thu ngân" className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto xl:ml-3">
          {TABS.map(({ to, label, Icon, end, count }) => {
            const active = end ? pathname === to : pathname.startsWith(to);
            const n = count ? counts[count] : 0;
            return (
              <button
                key={to}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => { if (!active) navigate(to); }}
                className={cn(
                  'inline-flex h-11 shrink-0 items-center gap-2 rounded-[6px] px-3 text-[14px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white',
                  active ? 'bg-[var(--bar-active)] text-[var(--bar-active-text)] shadow-[inset_0_-2px_0_var(--ember)]' : 'text-[var(--on-accent-muted)] hover:bg-white/10 hover:text-white',
                )}
              >
                <Icon size={16} aria-hidden className="hidden xl:block" />
                {label}
                {n ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--warning-soft)] px-1.5 font-mono text-[12px] font-bold text-[var(--marigold-text)]" aria-label={`${n} việc`}>{n}</span> : null}
              </button>
            );
          })}
        </nav>

        <span className="flex-1" />
        {toolbar}
        {floor.data ? (
          <span className="hidden shrink-0 text-right leading-tight lg:block">
            <span className="block text-[12px] text-[var(--on-accent-muted)]">Đã thu<span className="hidden xl:inline"> hôm nay</span></span>
            <span className="block font-mono text-[14px] font-bold xl:text-[15px]">{formatCurrency(floor.data.revenueToday)}</span>
          </span>
        ) : null}
        {connected ? null : (
          <span role="status" className="inline-flex shrink-0 items-center gap-1 rounded-[6px] bg-[var(--danger-soft)] px-2 py-1 text-[12px] font-semibold text-[var(--danger-text)]" title="Mất kết nối – đang thử lại">
            <WifiOff size={15} aria-hidden />Mất kết nối
          </span>
        )}
        <span className="hidden shrink-0 font-mono text-[18px] font-bold md:inline xl:text-[22px]" aria-label={`Bây giờ ${now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`}>
          {now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
        </span>
        <NotificationMenu allHref="/thu-ngan/thong-bao" onDark />
        <button type="button" aria-label="Tài khoản" title="Tài khoản" onClick={() => setMenu(true)} className="grid h-11 w-11 shrink-0 place-items-center rounded-[6px] bg-white/10 text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
          <UserRound size={18} aria-hidden />
        </button>
      </header>
      <main className={cn('min-h-0 flex-1', fill ? 'flex flex-col overflow-hidden' : 'overflow-y-auto p-4 md:p-5')}>
        {fill ? children : <div className="mx-auto max-w-[1400px]">{children}</div>}
      </main>
      <AccountMenu open={menu} onClose={() => setMenu(false)} onLogout={() => { setMenu(false); setConfirmLogout(true); }} />
      <ConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
        title="Đăng xuất khỏi quầy thu ngân?"
        description="Máy sẽ về trang đăng nhập; đơn và hóa đơn đang mở vẫn được giữ."
        confirmLabel="Đăng xuất"
        cancelLabel="Ở lại"
        tone="danger"
        loading={logout.isPending}
        onConfirm={() => logout.mutate()}
      />
    </div>
  );
}

/** Ngăn tài khoản bên phải (hộp thoại Radix: giữ tiêu điểm bên trong, Esc để đóng, trả tiêu điểm về nút). */
function AccountMenu({ open, onClose, onLogout }: { open: boolean; onClose: () => void; onLogout: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data: user } = useAuth();
  const item = (to: string, label: string, Icon: typeof Bell) => {
    const active = pathname.startsWith(to);
    return (
      <button
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => { onClose(); if (!active) navigate(to); }}
        className={cn('flex min-h-11 w-full items-center gap-3 rounded-[6px] px-3 text-left text-[15px] font-semibold', active ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'hover:bg-[var(--bg-hover)]')}
      >
        <Icon size={18} className={active ? '' : 'text-[var(--text-muted)]'} aria-hidden />{label}
      </button>
    );
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/35" />
        <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[320px] flex-col bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-overlay)] focus:outline-none">
          <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[12px] text-[var(--text-muted)]">Đang đăng nhập</span>
              <Dialog.Title className="block truncate text-[15px] font-bold">{user?.fullName ?? 'Máy quầy thu ngân'}</Dialog.Title>
            </span>
            <Dialog.Close aria-label="Đóng" className="grid h-11 w-11 place-items-center rounded-[6px] hover:bg-[var(--bg-hover)]"><X size={18} /></Dialog.Close>
          </div>
          <nav aria-label="Tài khoản" className="flex-1 space-y-0.5 p-2">
            {item('/thu-ngan/thong-bao', 'Thông báo', Receipt)}
            {item('/doi-mat-khau', 'Đổi mật khẩu', KeyRound)}
          </nav>
          <div className="border-t border-[var(--border)] p-2">
            <button type="button" onClick={onLogout} className="flex min-h-11 w-full items-center gap-3 rounded-[6px] px-3 text-left text-[15px] font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)]">
              <LogOut size={18} aria-hidden />Đăng xuất
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
