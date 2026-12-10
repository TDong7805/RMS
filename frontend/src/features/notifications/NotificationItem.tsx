import { Bell, CalendarCheck, Check, ChefHat, ClipboardCheck, ClipboardList, ConciergeBell, PackageSearch, ScanFace, Star } from 'lucide-react';
import type { ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { rowLink } from '@/components/common/PageParts';
import { cn } from '@/lib/cn';
import { formatRelativeTime, formatTime } from '@/lib/format';
import type { AppNotification, NotificationType } from '@/types';

export const NOTIFICATION_TYPE_META: Record<
  NotificationType,
  { label: string; icon: ComponentType<LucideProps> }
> = {
  reservation: { label: 'Đặt bàn', icon: CalendarCheck },
  inventory: { label: 'Tồn kho', icon: PackageSearch },
  purchase: { label: 'Phiếu mua', icon: ClipboardList },
  stocktake: { label: 'Kiểm kê', icon: ClipboardCheck },
  service_request: { label: 'Yêu cầu của khách', icon: ConciergeBell },
  kitchen: { label: 'Bếp', icon: ChefHat },
  system: { label: 'Hệ thống', icon: Bell },
  attendance: { label: 'Chấm công', icon: ScanFace },
  review: { label: 'Đánh giá của khách', icon: Star },
};

/** Loại thông báo backend mới thêm mà giao diện chưa biết → hiện như "Hệ thống" thay vì làm trắng màn hình. */
export function notificationMeta(type: string) {
  return NOTIFICATION_TYPE_META[type as NotificationType] ?? { label: 'Thông báo', icon: Bell };
}

/**
 * Nút làm ngay trên thông báo tồn kho (chỉ khi người xem mở được nguyên liệu, tức là Kho):
 * "sắp hết / đã hết tại bếp" → phiếu chuyển vào bếp có sẵn dòng; "sắp hết / đã hết hàng" → phiếu mua có sẵn dòng.
 * Nhận biết theo tiêu đề máy chủ đặt (StockLedger) vì thông báo chưa có trường loại chi tiết.
 */
export function notificationAction(item: AppNotification): { label: string; to: string } | null {
  if (item.type !== 'inventory' || !item.href) return null;
  const id = /^\/kho\/nguyen-lieu\/(\d+)$/.exec(item.href)?.[1];
  if (!id) return null;
  if (/tại bếp$/.test(item.title)) return { label: 'Chuyển vào bếp', to: `/kho/xuat-kho/them?nl=${id}` };
  if (/(sắp hết|đã hết hàng)$/.test(item.title)) return { label: 'Tạo phiếu mua', to: `/kho/phieu-mua/them?nl=${id}` };
  return null;
}

/** Thông báo trong ngày: "2 giờ trước · 08:00"; cũ hơn (đã có tiêu đề nhóm ngày phía trên) chỉ ghi giờ. */
function timeText(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  return sameDay ? `${formatRelativeTime(iso)} · ${formatTime(iso)}` : formatTime(iso);
}

export interface NotificationItemProps {
  item: AppNotification;
  onOpen: (item: AppNotification) => void;
  onMarkRead?: (id: string) => void;
  /** Đang gửi thao tác đánh dấu đã đọc cho dòng này. */
  pending?: boolean;
  /** compact dùng trong popover chuông, full dùng ở trang Thông báo. */
  variant?: 'full' | 'compact';
}

export function NotificationItem({
  item,
  onOpen,
  onMarkRead,
  pending = false,
  variant = 'full',
}: NotificationItemProps) {
  const meta = notificationMeta(item.type);
  const Icon = meta.icon;
  const compact = variant === 'compact';

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => onOpen(item)}
        className={cn(
          'flex w-full items-start gap-2.5 rounded-[10px] p-2.5 text-left transition-colors duration-150',
          item.read ? 'hover:bg-[var(--bg-subtle)]' : 'bg-[var(--accent-soft)] hover:bg-[var(--accent-soft)]',
        )}
      >
        <span
          className={cn(
            'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[8px] text-[var(--accent)]',
            item.read ? 'bg-[var(--accent-soft)]' : 'bg-[var(--bg-surface)]',
          )}
          aria-hidden
        >
          <Icon size={14} strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-1.5">
            <span
              className={cn(
                'line-clamp-1 min-w-0 flex-1 text-[13px] leading-5 text-[var(--text-primary)]',
                item.read ? 'font-medium' : 'font-bold',
              )}
            >
              {item.title}
            </span>
            {!item.read ? (
              <span
                className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]"
                aria-label="Chưa đọc"
              />
            ) : null}
          </span>
          <span className="line-clamp-1 text-[12px] leading-4 text-[var(--text-secondary)]">
            {item.description}
          </span>
          <span className="mt-0.5 block font-mono text-[12px] text-[var(--text-muted)]">
            {meta.label} · {formatRelativeTime(item.createdAt)}
            {item.href ? null : ' · Chỉ để xem'}
          </span>
        </span>
      </button>
    );
  }

  const body = (
    <>
      <span
        className={cn(
          'block truncate text-[14px] font-semibold leading-5 text-[var(--text-primary)]',
          item.href && 'group-hover/title:text-[var(--accent)]',
        )}
      >
        {item.title}
      </span>
      <span className="mt-0.5 line-clamp-2 text-[12.5px] leading-5 text-[var(--text-secondary)]">
        {item.description}
      </span>
    </>
  );

  const action = notificationAction(item);
  // Bấm cả dòng để mở như các trang danh sách (nút bên trong dòng vẫn chạy việc riêng).
  const row = item.href ? rowLink(() => onOpen(item)) : null;
  return (
    <li
      onClick={row?.onClick}
      className={cn(
        'flex min-w-0 items-start gap-3 px-4 py-3.5 transition-colors sm:px-5',
        !item.read && 'bg-[var(--accent-soft)]',
        row && 'group cursor-pointer hover:bg-[var(--bg-subtle)]',
      )}
    >
      <span
        className={cn(
          'mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-[var(--accent)]',
          item.read ? 'bg-[var(--accent-soft)]' : 'bg-[var(--bg-surface)]',
        )}
        aria-hidden
      >
        <Icon size={16} strokeWidth={1.9} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="rounded-pill bg-[var(--bg-subtle)] px-2 py-[2px] text-[12px] font-semibold text-[var(--text-muted)]">
            {meta.label}
          </span>
          {!item.read ? (
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--accent)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden />
              Chưa đọc
            </span>
          ) : null}
          {item.href ? null : <span className="text-[12px] text-[var(--text-muted)]">Chỉ để xem</span>}
          <span className="ml-auto shrink-0 font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
            {timeText(item.createdAt)}
          </span>
        </div>

        {item.href ? (
          <button type="button" onClick={() => onOpen(item)} className="group/title mt-1 block w-full text-left">
            {body}
          </button>
        ) : (
          <div className="mt-1">{body}</div>
        )}
        {action ? (
          <Button variant="outline" size="sm" className="mt-2" onClick={() => onOpen({ ...item, href: action.to })}>
            {action.label}
          </Button>
        ) : null}
      </div>

      {/* Ô cố định để cột giờ thẳng hàng giữa dòng chưa đọc (có nút) và đã đọc (không nút). */}
      {onMarkRead ? (
        <div className="mt-0.5 flex w-9 shrink-0 justify-end sm:w-[92px]">
          {!item.read ? (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Đánh dấu đã đọc: ${item.title}`}
              loading={pending}
              onClick={() => onMarkRead(item.id)}
              leadingIcon={<Check size={14} strokeWidth={2.2} aria-hidden />}
            >
              <span className="hidden sm:inline">Đã đọc</span>
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** Nhãn loại thông báo, dùng lại khi cần hiển thị riêng. */
export function notificationTypeLabel(type: NotificationType): string {
  return notificationMeta(type).label;
}
