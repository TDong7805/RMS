import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CalendarClock, CalendarX, CircleCheck, ScanFace, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/common/Card';
import { useReservationSummary } from '@/features/management/queries';
import { FACE_KEYS, getFaces } from '@/api/attendance-admin';
import { getPayrollPeriods } from '@/api/payroll';
import { toDateKey } from '@/lib/common';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';

interface Item {
  key: string;
  icon: ReactNode;
  title: string;
  sub: string;
  value: string;
  to: string;
  tone?: 'urgent' | 'info';
}

/**
 * "Cần xem" trên Tổng quan Quản lý, kiểu danh sách của bản mẫu v3 (chốt 08/12/2026).
 * Chỉ những việc KHÔNG có ở khung khác của trang: kho thấp / phiếu chờ nhận / nợ nhà cung cấp nằm ở "Kho sắp hết",
 * món bị hủy nằm ở dải số liệu. Luôn là việc của hôm nay, không theo bộ lọc kỳ. Mục bằng 0 thì ẩn.
 */
export function NeedsAttention() {
  const today = toDateKey(new Date());
  const reservations = useReservationSummary();
  const faces = useQuery({ queryKey: FACE_KEYS.list('pending'), queryFn: () => getFaces('pending'), staleTime: 60_000 });
  const payroll = useQuery({ queryKey: ['quan-ly', 'payroll'], queryFn: getPayrollPeriods, staleTime: 5 * 60_000 });

  const loading = reservations.isLoading || faces.isLoading || payroll.isLoading;
  const overdue = (payroll.data ?? []).filter((p) => p.status === 'draft' && p.endDate < today);
  const res = reservations.data;
  const pendingFaces = faces.data ?? [];

  const items: Item[] = [];
  if (overdue.length > 0) {
    items.push({
      key: 'payroll',
      icon: <Wallet size={16} strokeWidth={1.9} />,
      title: 'Kỳ lương hết hạn chưa chốt',
      sub: overdue.map((p) => p.name).join(' · '),
      value: formatNumber(overdue.length),
      to: '/quan-ly/so-lieu?tab=payroll',
      tone: 'urgent',
    });
  }
  if (res && res.overdue > 0) {
    items.push({
      key: 'res-overdue',
      icon: <CalendarX size={16} strokeWidth={1.9} />,
      title: 'Lịch đặt quá hạn chưa đóng',
      sub: 'đã qua ngày mà vẫn chờ xác nhận',
      value: formatNumber(res.overdue),
      to: '/quan-ly/dat-ban/lich-su?xem=qua-han',
      tone: 'urgent',
    });
  }
  if (res && res.pending > 0) {
    items.push({
      key: 'res-pending',
      icon: <CalendarClock size={16} strokeWidth={1.9} />,
      title: 'Lịch đặt chờ xác nhận',
      sub: 'từ hôm nay · thu ngân đang gọi xác nhận',
      value: formatNumber(res.pending),
      to: '/quan-ly/dat-ban/lich-su?xem=cho',
    });
  }
  if (pendingFaces.length > 0) {
    items.push({
      key: 'faces',
      icon: <ScanFace size={16} strokeWidth={1.9} />,
      title: 'Ảnh khuôn mặt chờ duyệt',
      sub: pendingFaces.slice(0, 3).map((f) => f.fullName).join(', ') + (pendingFaces.length > 3 ? '…' : ''),
      value: formatNumber(pendingFaces.length),
      to: '/quan-ly/nhan-vien/khuon-mat',
    });
  }
  if (res && res.today > 0) {
    items.push({
      key: 'res-today',
      icon: <CalendarCheck size={16} strokeWidth={1.9} />,
      title: 'Lịch đặt hôm nay',
      sub: `${formatNumber(res.guestsToday)} khách`,
      value: formatNumber(res.today),
      to: '/quan-ly/dat-ban/lich-su',
      tone: 'info',
    });
  }

  return (
    <Card padded className="min-w-0">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[15.5px] font-semibold text-[var(--text-primary)]">Cần xem</h2>
        {!loading && items.length > 0 ? <span className="text-[12.5px] text-[var(--text-muted)]">{items.length} việc</span> : null}
      </div>
      {loading ? (
        <p className="mt-3 text-[13px] text-[var(--text-muted)]">Đang tải…</p>
      ) : items.length === 0 ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)]">
          <CircleCheck size={15} strokeWidth={1.9} className="text-[var(--success)]" aria-hidden />
          Hôm nay chưa có việc gì cần xem.
        </p>
      ) : (
        <ul className="mt-2 space-y-0.5">
          {items.map((i) => (
            <li key={i.key}>
              <Link to={i.to} className="-mx-2 flex min-w-0 items-center gap-3 rounded-item px-2 py-2 transition-colors hover:bg-[var(--bg-hover)]">
                <span
                  aria-hidden
                  className={cn(
                    'grid h-8 w-8 shrink-0 place-items-center rounded-item',
                    i.tone === 'urgent' ? 'bg-[var(--danger-soft)] text-[var(--danger)]' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
                  )}
                >
                  {i.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-[var(--text-primary)]">{i.title}</span>
                  <span className="block truncate text-[12.5px] text-[var(--text-muted)]">{i.sub}</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 font-mono text-[18px] font-semibold tabular-nums',
                    i.tone === 'urgent' ? 'text-[var(--danger)]' : i.tone === 'info' ? 'text-[var(--text-secondary)]' : 'text-[var(--accent)]',
                  )}
                >
                  {i.value}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
