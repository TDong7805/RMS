import { api } from '@/lib/http';

/** Một món đã hủy (#13 — Quản lý chỉ xem). source: customer | cashier | kitchen | waiter. */
export interface CancelledItemRow {
  id: string;
  cancelledAt: string;
  tableCode: string;
  orderId: string;
  orderCode: string;
  dishName: string;
  quantity: number;
  amount: number;
  source: string | null;
  reason: string;
  cancelledBy: string;
  /** V41: hủy lúc bếp đang làm / đã xong (nguyên liệu vẫn trừ kho); null = hủy trước khi làm. */
  stage: 'cooking' | 'done' | null;
  /** Giá vốn nguyên liệu đã trừ kho của món hủy sau khi làm (0 với món hủy trước khi làm / món chưa có công thức). */
  wasteCost: number;
}

export interface CancelledItems {
  items: CancelledItemRow[];
  count: number;
  totalAmount: number;
  /** Món hủy sau khi bếp đã làm: số món, tiền món, giá vốn hao hụt. */
  afterStartCount: number;
  afterStartAmount: number;
  wasteCost: number;
}

/** GET /api/quan-ly/mon-huy?from=&to= — mặc định 7 ngày gần nhất, tối đa 62 ngày. */
export function getCancelledItems(params: { from?: string; to?: string }): Promise<CancelledItems> {
  return api.get<CancelledItems>('/api/quan-ly/mon-huy', params);
}

/**
 * KT-03: POST /api/quan-ly/hoa-don/{id}/huy — Quản lý hủy hóa đơn ĐÃ THANH TOÁN (lý do 5–300 ký tự).
 * Hóa đơn chuyển "Đã hủy", đơn mở lại để thu ngân lập hóa đơn đúng rồi thu lại.
 */
/** KT-08: Quản lý giảm giá hóa đơn chưa thanh toán (không giới hạn %, bắt buộc lý do). amount = 0 → bỏ giảm giá. */
export function discountInvoiceAsManager(id: string, amount: number, reason: string): Promise<{ code: string; subtotal: number; discount: number; total: number }> {
  return api.post(`/api/quan-ly/hoa-don/${encodeURIComponent(id)}/giam-gia`, { amount, reason });
}

export function voidPaidInvoice(id: string, reason: string): Promise<unknown> {
  return api.post<unknown>(`/api/quan-ly/hoa-don/${encodeURIComponent(id)}/huy`, { reason });
}
