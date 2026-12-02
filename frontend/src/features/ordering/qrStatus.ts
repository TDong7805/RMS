import type { OrderItemStatus } from '@/types';

/**
 * Nhãn trạng thái từng món ở trang QR (Món của tôi), nói đúng luồng thật:
 * khách gửi → phục vụ xác nhận → bếp làm → xong → mang ra. tone quyết định màu viền nhãn.
 * Không phụ thuộc React để test bằng Node (tests-unit/qr-logic.test.mjs).
 */
export const ITEM_STATUS: Record<OrderItemStatus, { label: string; tone: 'muted' | 'fire' | 'ok' | 'cancel' }> = {
  unconfirmed: { label: 'Chờ xác nhận', tone: 'muted' },
  pending: { label: 'Chờ bếp làm', tone: 'muted' },
  cooking: { label: 'Bếp đang làm', tone: 'fire' },
  done: { label: 'Đã xong', tone: 'ok' },
  served: { label: 'Đã mang ra', tone: 'ok' },
  cancelled: { label: 'Đã hủy', tone: 'cancel' },
};

/** Bước 1 của thanh theo dõi: còn món chờ phục vụ xác nhận thì "Chờ xác nhận", không thì "Đã xác nhận" (bỏ món hủy). */
export function firstStepLabel(items: { status: OrderItemStatus }[]): 'Chờ xác nhận' | 'Đã xác nhận' {
  return items.some((i) => i.status === 'unconfirmed') ? 'Chờ xác nhận' : 'Đã xác nhận';
}
