import { useCallback, useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { getNotifications, markAllAsRead, markAsRead } from '@/api/notifications';
import { useLiveEvents } from '@/features/ordering/live';
import { areaFromPath, type AreaKey } from '@/lib/areas';
import type { NotificationResponse } from '@/types';

export const notificationKeys = {
  all: ['notifications'] as const,
  list: ['notifications', 'list'] as const,
};

/** Khu vực hiện tại (Quản lý / Kho) theo đường dẫn — dùng để mở trang Thông báo của đúng khu. */
export function useCurrentArea(): AreaKey {
  return areaFromPath(useLocation().pathname);
}

/**
 * Danh sách thông báo dùng chung cho chuông, popover và trang Thông báo —
 * nhờ đó badge trên sidebar, chuông và trang luôn khớp nhau.
 */
export function useNotificationsQuery() {
  return useQuery({
    queryKey: notificationKeys.list,
    queryFn: getNotifications,
    staleTime: 30_000,
    // Chuông tự làm mới: mỗi phút (khi tab đang mở) và khi quay lại cửa sổ app.
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

function invalidateNotifications(qc: ReturnType<typeof useQueryClient>): void {
  void qc.invalidateQueries({ queryKey: notificationKeys.all });
}

/** Kênh thông báo của người đang đăng nhập (kèm kênh dữ liệu của khu Quản lý / Kho). */
export const NOTIFICATION_STREAM = '/api/notifications/stream';

/** Sự kiện "notification" cho useLiveEvents của Thu ngân / Phục vụ: chuông cập nhật ngay, không chờ hỏi lại. */
export function useNotificationLiveEvent(): () => void {
  const qc = useQueryClient();
  return useCallback(() => invalidateNotifications(qc), [qc]);
}

/**
 * Realtime cho khu Quản lý, Kho và Cổng nhân viên (các khu không có kênh riêng):
 * - "notification": có thông báo mới gửi tới mình → tải lại chuông và trang đang xem;
 * - "change": thu ngân / bếp / đặt bàn vừa đổi dữ liệu → tải lại các query đang hiển thị.
 * Nhiều tín hiệu sát nhau (giờ cao điểm) được gộp thành một lần tải lại.
 * Form đang sửa dở không bị ghi đè: useDraft chỉ nạp lại khi form chưa sửa.
 */
export function useStaffLive(): void {
  const qc = useQueryClient();
  const timer = useRef<number | undefined>(undefined);
  const refreshActive = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void qc.invalidateQueries({ type: 'active', predicate: (q) => q.queryKey[0] !== 'menu' });
    }, 700);
  }, [qc]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useLiveEvents(NOTIFICATION_STREAM, [], refreshActive, {
    notification: () => {
      invalidateNotifications(qc);
      refreshActive();
    },
  });
}

export function useMarkAsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markAsRead,
    onSuccess: (updated) => {
      qc.setQueryData<NotificationResponse>(notificationKeys.list, (prev) => {
        if (!prev) return prev;
        const items = prev.items.map((n) => (n.id === updated.id ? updated : n));
        return { ...prev, items, unreadCount: items.filter((n) => !n.read).length };
      });
      invalidateNotifications(qc);
    },
  });
}

export function useMarkAllAsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markAllAsRead,
    onSuccess: () => {
      invalidateNotifications(qc);
    },
  });
}
