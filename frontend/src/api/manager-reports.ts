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
}

export interface CancelledItems {
  items: CancelledItemRow[];
  count: number;
  totalAmount: number;
}

/** GET /api/quan-ly/mon-huy?from=&to= — mặc định 7 ngày gần nhất, tối đa 62 ngày. */
export function getCancelledItems(params: { from?: string; to?: string }): Promise<CancelledItems> {
  return api.get<CancelledItems>('/api/quan-ly/mon-huy', params);
}
