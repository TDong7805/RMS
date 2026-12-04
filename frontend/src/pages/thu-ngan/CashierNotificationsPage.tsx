import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronRight, Wallet } from 'lucide-react';
import { CASHIER_FLOOR_KEY, CashierShell } from '@/features/ordering/CashierShell';
import { NotificationsPanel } from '@/features/notifications/NotificationsPanel';
import { getCashierFloor } from '@/api/ordering';

/**
 * /thu-ngan/thong-bao — thông báo của quầy (màn hình chung khu.thu.ngan): yêu cầu thanh toán, bếp hủy món, đặt bàn website…
 * Dùng khung POS có nút "Về quầy thu ngân" (không dùng khung quản lý — tránh lộ menu Chấm công / Bảng lương).
 *
 * Thông báo chỉ là nhật ký; việc đang chờ (yêu cầu thanh toán, hóa đơn chưa thu) hiện ở đầu trang để không bị sót
 * khi danh sách thông báo trống hoặc đã đọc hết (#7).
 */
export default function CashierNotificationsPage() {
  // Cùng khóa với CashierShell → dùng chung dữ liệu, không gọi thêm.
  const floor = useQuery({ queryKey: CASHIER_FLOOR_KEY, queryFn: getCashierFloor, refetchInterval: 10_000 });
  const requests = floor.data?.requestCount ?? 0;
  const unpaid = floor.data?.unpaidCount ?? 0;
  return (
    <CashierShell>
      {requests + unpaid > 0 ? (
        <div className="mx-auto mb-3 max-w-2xl space-y-2">
          {requests > 0 ? <PendingLink to="/thu-ngan/yeu-cau" icon={<Bell size={17} />} text={`${requests} yêu cầu thanh toán đang chờ`} /> : null}
          {unpaid > 0 ? <PendingLink to="/thu-ngan/hoa-don" icon={<Wallet size={17} />} text={`${unpaid} hóa đơn chưa thu tiền`} /> : null}
        </div>
      ) : null}
      <NotificationsPanel emptyText="Yêu cầu thanh toán, món bếp hủy, lịch đặt bàn mới sẽ hiện ở đây." />
    </CashierShell>
  );
}

function PendingLink({ to, icon, text }: { to: string; icon: ReactNode; text: string }) {
  return (
    <Link
      to={to}
      className="flex min-h-11 items-center gap-3 rounded-item border border-[var(--warning)] bg-[var(--warning-soft)] px-3.5 py-2.5 text-[14px] font-semibold text-[var(--text-primary)] hover:brightness-95"
    >
      <span className="text-[var(--warning)]" aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1">{text}</span>
      <ChevronRight size={16} aria-hidden />
    </Link>
  );
}
