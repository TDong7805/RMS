import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Segmented } from '@/components/common/Segmented';
import { Skeleton } from '@/components/common/Skeleton';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { SelectInput } from '@/components/common/Form';
import { notificationMeta } from '@/features/notifications/NotificationItem';
import { NotificationList } from '@/features/notifications/NotificationList';
import {
  useMarkAllAsRead,
  useMarkAsRead,
  useNotificationsQuery,
} from '@/features/notifications/hooks';
import type { AppNotification } from '@/types';

type Filter = 'all' | 'unread';

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const WEEKDAY = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

/** Gom thông báo (đã xếp mới nhất trước) theo ngày: Hôm nay / Hôm qua / "Thứ ba, 08/12". */
function groupByDay(items: AppNotification[]): { key: string; label: string; items: AppNotification[] }[] {
  const now = new Date();
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups: { key: string; label: string; items: AppNotification[] }[] = [];
  for (const item of items) {
    const d = new Date(item.createdAt);
    const key = dayKey(d);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      const label = key === today ? 'Hôm nay' : key === yesterday ? 'Hôm qua'
        : `${WEEKDAY[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      group = { key, label, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const [type, setType] = useState('');
  const { data, isLoading, isError, refetch, isFetching } = useNotificationsQuery();
  const markAsRead = useMarkAsRead();
  const markAll = useMarkAllAsRead();

  // Lọc theo loại: chỉ liệt kê các loại đang có trong 30 ngày gần nhất của người xem.
  const typeOptions = useMemo(() => {
    const seen = [...new Set((data?.items ?? []).map((n) => n.type))];
    return [{ value: '', label: 'Mọi loại' }, ...seen.map((t) => ({ value: t, label: notificationMeta(t).label }))];
  }, [data]);
  const items = useMemo(() => {
    const all = data?.items ?? [];
    return all.filter((n) => (filter === 'all' || !n.read) && (!type || n.type === type));
  }, [data, filter, type]);
  const groups = useMemo(() => groupByDay(items), [items]);

  const unreadCount = data?.unreadCount ?? 0;

  const handleOpen = (item: AppNotification) => {
    if (!item.read) markAsRead.mutate(item.id);
    if (item.href) navigate(item.href);
  };

  return (
    <AppShell meta={{ label: 'Thông báo', parent: 'Hệ thống' }}>
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[26px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)] sm:text-[30px]">
              Thông báo
            </h1>
            <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
              {unreadCount > 0 ? (
                <>
                  <span className="font-mono font-semibold tabular-nums text-[var(--accent)]">
                    {unreadCount}
                  </span>{' '}
                  thông báo chưa đọc.
                </>
              ) : (
                'Bạn đã đọc hết thông báo.'
              )}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => markAll.mutate()}
            disabled={unreadCount === 0}
            loading={markAll.isPending}
            leadingIcon={<CheckCheck size={15} strokeWidth={1.9} aria-hidden />}
          >
            Đánh dấu tất cả đã đọc
          </Button>
        </div>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 sm:px-5">
            <Segmented<Filter>
              ariaLabel="Lọc thông báo"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'Tất cả', count: data?.items.length ?? 0 },
                { value: 'unread', label: 'Chưa đọc', count: unreadCount },
              ]}
            />
            <div className="flex items-center gap-3">
              {typeOptions.length > 2 ? (
                <div className="w-[180px]">
                  <SelectInput aria-label="Lọc theo loại thông báo" value={type} onChange={(e) => setType(e.target.value)} options={typeOptions} />
                </div>
              ) : null}
              <span className="text-[12.5px] text-[var(--text-muted)]">Giữ 30 ngày gần nhất</span>
            </div>
          </div>

          {isError ? (
            <div className="p-5">
              <BlockError onRetry={() => void refetch()} retrying={isFetching} />
            </div>
          ) : isLoading ? (
            <div className="divide-y divide-[var(--border)]">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex gap-3 px-4 py-4 sm:px-5">
                  <Skeleton className="h-9 w-9 shrink-0 rounded-item" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-2.5 w-20 rounded-full" />
                    <Skeleton className="h-3 w-3/5 rounded-full" />
                    <Skeleton className="h-2.5 w-full rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={Bell}
                title={type ? `Không có thông báo loại ${notificationMeta(type).label.toLowerCase()}${filter === 'unread' ? ' chưa đọc' : ''}` : filter === 'unread' ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo'}
                description={
                  type
                    ? 'Chọn "Mọi loại" để xem tất cả.'
                    : filter === 'unread'
                      ? 'Bạn đã đọc hết thông báo hiện có.'
                      : 'Thông báo mới sẽ hiện ở đây.'
                }
              />
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.key} aria-label={g.label}>
                <h2 className="border-b border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--text-secondary)] sm:px-5">
                  {g.label}
                </h2>
                <NotificationList
                  items={g.items}
                  onOpen={handleOpen}
                  onMarkRead={(id) => markAsRead.mutate(id)}
                  pendingId={markAsRead.isPending ? markAsRead.variables ?? null : null}
                />
              </section>
            ))
          )}
        </Card>
      </div>
    </AppShell>
  );
}

export default NotificationsPage;
