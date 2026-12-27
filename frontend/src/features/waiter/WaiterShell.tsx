import { useEffect, useRef, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, BookOpen, LayoutGrid, ListChecks, ScanFace, WifiOff } from 'lucide-react';
import { getConfirmations, getWaiterFloor, WAITER_KEYS, WAITER_STREAM } from '@/api/waiter';
import { NotificationMenu } from '@/components/layout/NotificationMenu';
import { useNotificationLiveEvent } from '@/features/notifications/hooks';
import { UserMenu } from '@/components/layout/UserMenu';
import { beep, unlockAudio, useLiveEvents } from '@/features/ordering/live';
import { useStaffShell } from '@/lib/staff-shell';
import { cn } from '@/lib/cn';
import { readyMineOf } from './jobs';

/*
 * Khu Nhân viên phục vụ — thiết kế cho điện thoại: thanh trên màu chàm (ca theo lịch, chuông, tài khoản),
 * nội dung ở giữa, thanh tab dưới đáy (dễ bấm bằng ngón cái). Bộ màu chàm của khu nhân viên, luôn nền sáng (lib/staff-shell).
 * Cập nhật trực tiếp qua SSE /api/phuc-vu/stream: "change" → tải lại; "layout" → quản lý vừa sửa sơ đồ bàn.
 * Có đơn chờ xác nhận / món bếp vừa xong mới trong khu của mình → âm báo + rung (V37: không còn yêu cầu hỗ trợ — khách nhắn thu ngân).
 * 11/12/2026 (lần 3): trang đầu là "Việc" (gộp Xác nhận + Món xong + khách đặt sắp đến); mục "Của tôi" (chấm công, ca, phiếu lương)
 * chuyển sang Cổng nhân viên (/nhan-vien). Chưa vào ca / đã tan ca → dải nhắc, chỉ xem (máy chủ chặn thao tác — WaiterGuard).
 */

const TABS = [
  { to: '/phuc-vu', label: 'Việc', icon: ListChecks, end: true, badge: true },
  { to: '/phuc-vu/so-do', label: 'Sơ đồ bàn', icon: LayoutGrid, end: false, badge: false },
  { to: '/phuc-vu/thuc-don', label: 'Thực đơn', icon: BookOpen, end: false, badge: false },
];

export function WaiterShell({ children, title, fill = false, onBack, hideTabs = false }: {
  children: ReactNode;
  title?: string;
  /** Nội dung chiếm hết chiều cao (sơ đồ, thực đơn). */
  fill?: boolean;
  /** Có nút quay lại ở đầu thanh trên (gọi món hộ). */
  onBack?: () => void;
  /** Ẩn thanh tab dưới (đang gọi món hộ — bấm nhầm tab sẽ rời giỏ). */
  hideTabs?: boolean;
}) {
  useStaffShell();
  const navigate = useNavigate();
  // Tên tab trình duyệt theo trang đang mở (mặc định của app ghi "Quản lý nhà hàng").
  useEffect(() => {
    const prev = document.title;
    document.title = `${title ?? 'Việc'} · Phục vụ — Royal Beef`;
    return () => { document.title = prev; };
  }, [title]);
  const floor = useQuery({ queryKey: WAITER_KEYS.floor, queryFn: getWaiterFloor, refetchInterval: 15_000 });
  const confirms = useQuery({ queryKey: WAITER_KEYS.confirmations, queryFn: getConfirmations, refetchInterval: 15_000 });
  const onNotification = useNotificationLiveEvent();
  const { connected } = useLiveEvents(WAITER_STREAM, [WAITER_KEYS.all], undefined, {
    notification: onNotification,
    layout: (data) => {
      let area = '';
      try {
        area = (JSON.parse(data) as { areaName?: string | null }).areaName ?? '';
      } catch {
        area = '';
      }
      toast.info(area ? `Quản lý vừa thay đổi sơ đồ ${area}` : 'Quản lý vừa thay đổi sơ đồ bàn', {
        description: 'Sơ đồ đã cập nhật — kiểm tra lại cách kê bàn ghế.',
        action: { label: 'Xem sơ đồ', onClick: () => navigate('/phuc-vu/so-do') },
      });
    },
  });

  // Trình duyệt chỉ cho phát âm thanh sau lần chạm đầu tiên.
  useEffect(() => {
    const on = () => unlockAudio();
    window.addEventListener('pointerdown', on, { once: true });
    return () => window.removeEventListener('pointerdown', on);
  }, []);

  const readyMine = floor.data ? readyMineOf(floor.data) : [];

  // Đơn chờ xác nhận mới (hoặc vừa quá giờ) / món vừa xong trong khu của mình → âm báo + rung.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!confirms.data || !floor.data) return;
    const ids = new Set([
      ...confirms.data.items.map((c) => `c${c.orderId}:${c.items.length}:${c.overdue ? 1 : 0}`),
      ...readyMine.map((r) => 'd' + r.id),
    ]);
    // Chưa vào ca / đã tan ca: không âm báo, không rung.
    if (seen.current && floor.data.clockedIn && [...ids].some((id) => !seen.current!.has(id))) {
      beep(3);
      // Trình duyệt chỉ cho rung sau khi người dùng đã chạm vào trang.
      if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) navigator.vibrate?.([200, 100, 200]);
    }
    seen.current = ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirms.data, floor.data]);

  // Số trên tab "Việc": đơn chờ xác nhận + bàn có món xong trong khu của mình.
  const jobCount = (confirms.data?.count ?? 0) + new Set(readyMine.map((r) => r.tableId)).size;
  const f = floor.data;
  // CSS chung khu phục vụ (globals.css): nút ≥44px, ô nhập 16px, nút thao tác mờ khi chưa vào ca (#19, #20, #22).
  useEffect(() => {
    document.body.classList.add('waiter-area');
    return () => document.body.classList.remove('waiter-area', 'waiter-locked');
  }, []);
  useEffect(() => {
    document.body.classList.toggle('waiter-locked', Boolean(f && !f.clockedIn));
  }, [f]);
  const duty = !f ? '' : f.onShift ? f.dutyLabel : f.nextLabel ? `Ngoài ca · ca tới ${f.nextLabel}` : 'Ngoài ca';

  return (
    <div data-theme="light" className="flex h-dvh flex-col bg-[var(--bg-page)] text-[var(--text-primary)] [color-scheme:light]">
      <header className="flex h-14 shrink-0 items-center gap-1 bg-[var(--bar-bg)] shadow-[inset_0_-2px_0_var(--ember)] pl-1.5 pr-1.5 text-white">
        {onBack ? (
          <button type="button" aria-label="Quay lại" onClick={onBack} className="grid h-11 w-11 shrink-0 place-items-center rounded-[6px] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
            <ArrowLeft size={20} aria-hidden />
          </button>
        ) : null}
        <div className={cn('min-w-0 flex-1 leading-tight', !onBack && 'pl-2')}>
          <h1 className="rm-display truncate text-[22px] text-white">{title ?? 'Việc'}</h1>
          <p className="flex min-w-0 items-center gap-1.5 text-[12px] text-[var(--on-accent-muted)]">
            {f?.clockedIn ? <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--on-accent-live)]" aria-hidden /> : null}
            <span className="truncate">{f ? `${f.clockedIn ? 'Đã vào ca · ' : ''}${duty}` : ''}</span>
          </p>
        </div>
        {connected ? null : (
          <span role="status" className="inline-flex shrink-0 items-center gap-1 rounded-[6px] bg-[var(--danger-soft)] px-2 py-1 text-[12px] font-semibold text-[var(--danger-text)]">
            <WifiOff size={14} aria-hidden />Mất kết nối
          </span>
        )}
        <NotificationMenu allHref="/phuc-vu/thong-bao" onDark />
        <UserMenu onDark />
      </header>

      {f && !f.clockedIn ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] bg-[var(--warning-soft)] px-3 py-1.5 text-[13px] text-[var(--text-primary)]">
          <p className="min-w-0 flex-1 leading-snug"><b>Chưa vào ca</b> — chỉ xem, chưa nhận thông báo.</p>
          <button type="button" onClick={() => navigate('/nhan-vien')} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3 text-[13.5px] font-bold text-white">
            <ScanFace size={16} aria-hidden />Chấm công
          </button>
        </div>
      ) : null}

      <main className={cn('min-h-0 flex-1', fill ? 'flex flex-col overflow-y-auto' : 'overflow-y-auto p-3 sm:p-4')}>{children}</main>

      {hideTabs ? null : (
        <nav className="grid shrink-0 grid-cols-3 border-t border-[var(--border)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)]" aria-label="Khu phục vụ">
          {TABS.map(({ to, label, icon: Icon, end, badge }) => {
            const n = badge ? jobCount : 0;
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'relative flex h-[60px] flex-col items-center justify-center gap-0.5 text-[12.5px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]',
                    isActive ? 'text-[var(--accent)] after:absolute after:inset-x-[30%] after:top-0 after:h-[3px] after:rounded-b-[3px] after:bg-[var(--accent)]' : 'text-[var(--text-muted)]',
                  )
                }
              >
                <Icon size={21} aria-hidden />
                {label}
                {n ? (
                  <span className="absolute left-1/2 top-1.5 ml-2 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--danger)] px-1 font-mono text-[12px] font-bold text-white" aria-label={`${n} việc`}>{n}</span>
                ) : null}
              </NavLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}
