import { api, http } from '@/lib/http';
import { tableCodeFor } from '@/features/ordering/tableCodeStore';
import type {
  BankAccount,
  CashierCancelReason,
  CashSession,
  CashSessionCurrent,
  CashSessionDetail,
  CashSessionList,
  ChatThread,
  CashierFloor,
  CashierOrderDetail,
  Invoice,
  InvoiceList,
  InvoicePreview,
  InvoiceStatus,
  KitchenCancelReason,
  KitchenQueue,
  MoveTarget,
  OrderList,
  OrderListStatus,
  OrderView,
  PaymentLineInput,
  CashierChoice,
  PayMethod,
  QrMenu,
  QrTableInfo,
  RequestList,
  ServiceRequest,
  SoldOutDish,
  StaffChat,
} from '@/types';

/* ---------------------------------------------------------------- Trang đặt món (công khai, nhận diện bàn bằng mã QR) */

const qr = (token: string) => `/api/public/qr/${encodeURIComponent(token)}`;

/** Lệnh ghi của khách: gửi kèm mã bàn đã nhập (V39, KT-14; máy chủ chỉ kiểm khi nhà hàng bật "Khách nhập mã bàn"). */
async function qrPost<T>(token: string, url: string, body?: unknown): Promise<T> {
  const code = tableCodeFor(token);
  return (await http.post<T>(url, body, code ? { headers: { 'X-Table-Code': code } } : undefined)).data;
}

/** UC-KH-01: thông tin bàn, nhà hàng, đang trong giờ phục vụ, đơn đang mở của bàn. */
export function getQrTable(token: string): Promise<QrTableInfo> {
  return api.get<QrTableInfo>(qr(token));
}

/** UC-KH-02: món đang bán (cờ soldOut = tạm hết hôm nay). */
export function getQrMenu(token: string): Promise<QrMenu> {
  return api.get<QrMenu>(`${qr(token)}/menu`);
}

export async function getQrOrder(token: string): Promise<OrderView | null> {
  return (await api.get<{ order: OrderView | null }>(`${qr(token)}/order`)).order;
}

/** UC-KH-03: gửi giỏ món (tất cả hoặc không gì). */
/** Dòng gửi: món lẻ (dishId) hoặc set (setId + parts — món con đã chọn loại / ghi chú). */
export type SendLine = { dishId?: string; qty: number; note?: string; setId?: string; parts?: { dishId: string; qty: number; note: string }[] };

export function sendQrOrder(token: string, items: SendLine[], submitId?: string): Promise<OrderView> {
  return qrPost<OrderView>(token, `${qr(token)}/orders`, { items, submitId });
}

/**
 * Mã của MỘT lần gửi giỏ (V45, chống gửi món trùng). Giữ nguyên khi gửi lại cùng giỏ (mạng chập chờn): máy chủ thấy mã
 * đã ghi thì không thêm món lần nữa. Giỏ đổi (thêm / bớt món, gửi xong) thì tạo mã mới.
 */
export function newSubmitId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // http qua IP mạng LAN không có crypto.randomUUID
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** UC-KH-04: hủy món còn Chờ chế biến. */
export function cancelQrItem(token: string, itemId: string): Promise<OrderView> {
  return qrPost<OrderView>(token, `${qr(token)}/items/${encodeURIComponent(itemId)}/cancel`);
}

/** Nhắn nhà hàng (V37). Bàn chưa mở: openTable = true gửi dòng "Bàn nhờ mở bàn". */
export function sendQrMessage(token: string, body: { text?: string; openTable?: boolean }): Promise<QrTableInfo> {
  return qrPost<QrTableInfo>(token, `${qr(token)}/messages`, body);
}

/** Khách mở khung tin nhắn → tin của nhà hàng "đã xem". */
export function readQrMessages(token: string): Promise<QrTableInfo> {
  return api.post<QrTableInfo>(`${qr(token)}/messages/read`);
}

/** UC-KH-06: yêu cầu thanh toán. */
export function requestPayment(
  token: string,
  body: { method: 'cash' | 'card' | 'transfer'; vatCompany: string; vatTaxCode: string },
): Promise<QrTableInfo> {
  return qrPost<QrTableInfo>(token, `${qr(token)}/payment-request`, body);
}

export function cancelQrRequest(token: string, requestId: string): Promise<QrTableInfo> {
  return qrPost<QrTableInfo>(token, `${qr(token)}/requests/${encodeURIComponent(requestId)}/cancel`);
}

export const qrStreamUrl = (token: string) => `${qr(token)}/stream`;

/* ---------------------------------------------------------------- Bếp */

export function getKitchenQueue(): Promise<KitchenQueue> {
  return api.get<KitchenQueue>('/api/bep/queue');
}

export function startItems(ids: string[]): Promise<KitchenQueue> {
  return api.post<KitchenQueue>('/api/bep/items/start', { ids });
}

export function completeItems(ids: string[]): Promise<KitchenQueue> {
  return api.post<KitchenQueue>('/api/bep/items/complete', { ids });
}

/** Nhân viên phục vụ đã lấy món ở quầy bếp: Đã xong → Đã mang ra. */
export function kitchenServeItems(ids: string[]): Promise<KitchenQueue> {
  return api.post<KitchenQueue>('/api/bep/items/serve', { ids });
}

/** Hoàn tác "Đã mang đi" vừa bấm (màn bếp cho 10 giây) — món quay lại cột Chờ mang ra. */
export function kitchenUnserveItems(ids: string[]): Promise<KitchenQueue> {
  return api.post<KitchenQueue>('/api/bep/items/unserve', { ids });
}

export function undoItem(id: string): Promise<KitchenQueue> {
  return api.post<KitchenQueue>(`/api/bep/items/${encodeURIComponent(id)}/undo`);
}

export function kitchenCancelItem(id: string, reason: KitchenCancelReason, note: string, markSoldOut: boolean): Promise<KitchenQueue> {
  return api.post<KitchenQueue>(`/api/bep/items/${encodeURIComponent(id)}/cancel`, { reason, note, markSoldOut });
}

export function getKitchenOrder(orderId: string): Promise<OrderView> {
  return api.get<OrderView>(`/api/bep/orders/${encodeURIComponent(orderId)}`);
}

export function getSoldOutDishes(): Promise<SoldOutDish[]> {
  return api.get<SoldOutDish[]>('/api/bep/dishes');
}

export function setDishSoldOut(dishId: string, soldOut: boolean): Promise<SoldOutDish> {
  return api.patch<SoldOutDish>(`/api/bep/dishes/${encodeURIComponent(dishId)}/sold-out`, { soldOut });
}

export const KITCHEN_STREAM = '/api/bep/stream';

/* ---------------------------------------------------------------- Thu ngân */

export function getCashierFloor(): Promise<CashierFloor> {
  return api.get<CashierFloor>('/api/thu-ngan/floor');
}

const tn = (path: string) => `/api/thu-ngan/${path}`;
const enc = encodeURIComponent;

export function getCashierOrder(id: string): Promise<CashierOrderDetail> {
  return api.get<CashierOrderDetail>(tn(`orders/${enc(id)}`));
}

/** UC-TN-02: tra cứu đơn (tối đa 31 ngày). */
export function getCashierOrders(params: { keyword?: string; status?: OrderListStatus; from?: string; to?: string }): Promise<OrderList> {
  return api.get<OrderList>(tn('orders'), params);
}

/** UC-TN-04 */
export function cashierCancelItem(itemId: string, reason: CashierCancelReason, note: string): Promise<CashierOrderDetail> {
  return api.post<CashierOrderDetail>(tn(`items/${enc(itemId)}/cancel`), { reason, note });
}

export function cashierCancelOrder(orderId: string, reason: CashierCancelReason, note: string): Promise<CashierOrderDetail> {
  return api.post<CashierOrderDetail>(tn(`orders/${enc(orderId)}/cancel`), { reason, note });
}

/** UC-TN-05 */
export function getMoveTargets(): Promise<MoveTarget[]> {
  return api.get<MoveTarget[]>(tn('move-targets'));
}

/** Sơ đồ bàn: số khách đang ngồi ở bàn (null = xóa). */
/** Mở bàn: tạo đơn rỗng cho bàn — từ lúc này mã QR của bàn mới gửi được món. */
export function openTable(tableId: string, guests: number | null, reservationId?: string): Promise<CashierOrderDetail> {
  return api.post<CashierOrderDetail>(tn(`tables/${enc(tableId)}/open`), { guests, reservationId: reservationId ?? null });
}

/** Đóng bàn chưa gọi món (khách bỏ về / mở nhầm). */
export function closeTable(orderId: string): Promise<CashierOrderDetail> {
  return api.post<CashierOrderDetail>(tn(`orders/${enc(orderId)}/close`));
}

/**
 * Cấu hình hệ thống → Gọi món tại bàn: tự đóng bàn mở quá N phút chưa gọi món (0 = tắt); món khách gửi phải được phục vụ
 * xác nhận rồi mới xuống bếp (V22); chờ xác nhận quá N phút thì nhắc lại cho mọi phục vụ đã vào ca.
 */
export interface OrderingSettings {
  openTableTimeoutMinutes: number;
  requireConfirm: boolean;
  confirmRemindMinutes: number;
  /** V39 (KT-14): khách phải nhập mã bàn 4 số của lượt mới gửi món, nhắn, yêu cầu thanh toán. */
  requireTableCode: boolean;
}

export function getOrderingSettings(): Promise<OrderingSettings> {
  return api.get<OrderingSettings>('/api/settings/ordering');
}

export function saveOrderingSettings(s: OrderingSettings): Promise<OrderingSettings> {
  return api.put<OrderingSettings>('/api/settings/ordering', s);
}

export function setOrderGuests(orderId: string, guests: number | null): Promise<CashierOrderDetail> {
  return api.post<CashierOrderDetail>(tn(`orders/${enc(orderId)}/guests`), { guests });
}

export function moveOrder(orderId: string, tableId: string): Promise<CashierOrderDetail> {
  return api.post<CashierOrderDetail>(tn(`orders/${enc(orderId)}/move`), { tableId });
}

/** UC-TN-07 */
export function getInvoicePreview(orderId: string): Promise<InvoicePreview> {
  return api.get<InvoicePreview>(tn(`orders/${enc(orderId)}/invoice-preview`));
}

export function createInvoice(orderId: string, vatCompany: string, vatTaxCode: string): Promise<Invoice> {
  return api.post<Invoice>(tn(`orders/${enc(orderId)}/invoice`), { vatCompany, vatTaxCode });
}

/** UC-TN-08, UC-TN-09 */
export function getInvoices(params: {
  keyword?: string;
  status?: InvoiceStatus | '';
  method?: PayMethod | '';
  from?: string;
  to?: string;
}): Promise<InvoiceList> {
  return api.get<InvoiceList>(tn('invoices'), params);
}

export function getInvoice(id: string): Promise<Invoice> {
  return api.get<Invoice>(tn(`invoices/${enc(id)}`));
}

/**
 * cashierId: người thu tiền — bắt buộc khi thu ở màn quầy dùng chung (KT-09).
 * cashierPin: mã PIN 4 số của người đó khi bật "Thu ngân nhập mã PIN" (V43; sai → 422 ở cashierPin, sai 5 lần → 429).
 */
export function payInvoice(id: string, payments: PaymentLineInput[], cashierId?: string | null, cashierPin?: string | null): Promise<Invoice> {
  return api.post<Invoice>(tn(`invoices/${enc(id)}/pay`), { payments, cashierId: cashierId ?? null, cashierPin: cashierPin ?? null });
}

/**
 * KT-08: giảm giá hóa đơn chưa thanh toán. amount = 0 → bỏ giảm giá.
 * V42: thu ngân giảm quá cashierMaxDiscount thì gửi kèm mã duyệt 6 số của Quản lý (sai → 422 ở approvalCode, sai 5 lần → 429).
 */
export function discountInvoice(id: string, amount: number, reason: string, approvalCode?: string): Promise<Invoice> {
  return api.post<Invoice>(tn(`invoices/${enc(id)}/discount`), { amount, reason, approvalCode: approvalCode || null });
}

/** KT-09: danh sách thu ngân (người đang trong ca xếp trước) + có bắt buộc chọn không. */
export function getCashiers(): Promise<CashierChoice> {
  return api.get<CashierChoice>(tn('cashiers'));
}

export function cancelInvoice(id: string, reason: string): Promise<Invoice> {
  return api.post<Invoice>(tn(`invoices/${enc(id)}/cancel`), { reason });
}

/** UC-TN-06: yêu cầu thanh toán (từ V37 "Gọi nhân viên" thành "Nhắn nhà hàng" — xem các hàm tin nhắn bên dưới). */
export function getRequests(status: 'waiting' | 'done' | 'cancelled'): Promise<RequestList> {
  return api.get<RequestList>(tn('requests'), { status });
}

export function cancelRequest(id: string): Promise<ServiceRequest> {
  return api.post<ServiceRequest>(tn(`requests/${enc(id)}/cancel`));
}

/* ---------------------------------------------------------------- Nhắn nhà hàng (V37) */

/** Bàn có khung tin nhắn đang mở, bàn có tin chưa đọc trước. */
export function getChatThreads(): Promise<ChatThread[]> {
  return api.get<ChatThread[]>(tn('messages'));
}

export function getTableChat(tableId: string): Promise<StaffChat> {
  return api.get<StaffChat>(tn(`tables/${enc(tableId)}/messages`));
}

/** Thu ngân đã xem → khách thấy "Đã xem". */
export function readTableChat(tableId: string): Promise<StaffChat> {
  return api.post<StaffChat>(tn(`tables/${enc(tableId)}/messages/read`));
}

export function sendTableChat(tableId: string, text: string): Promise<StaffChat> {
  return api.post<StaffChat>(tn(`tables/${enc(tableId)}/messages`), { text });
}

/* ---------------------------------------------------------------- Quản lý: tài khoản nhận tiền */

export function getBankAccount(): Promise<BankAccount> {
  return api.get<BankAccount>('/api/settings/payment');
}

export function saveBankAccount(body: Omit<BankAccount, 'configured'>): Promise<BankAccount> {
  return api.put<BankAccount>('/api/settings/payment', body);
}

/* ---------------------------------------------------------------- Quản lý: giảm giá tại quầy, mã duyệt (V42) */

export interface DiscountPolicy {
  cashierMaxPercent: number;
  /** Quản lý đang đăng nhập đã đặt mã duyệt chưa. */
  myCodeSet: boolean;
  myCodeSetAt: string | null;
  /** Số Quản lý đang hoạt động đã có mã (0 → thu ngân không giảm quá mức được). */
  managersWithCode: number;
}

export function getDiscountPolicy(): Promise<DiscountPolicy> {
  return api.get<DiscountPolicy>('/api/settings/discount');
}

export function saveDiscountPolicy(cashierMaxPercent: number): Promise<DiscountPolicy> {
  return api.put<DiscountPolicy>('/api/settings/discount', { cashierMaxPercent });
}

export function setMyApprovalCode(body: { currentPassword: string; code: string; confirmCode: string }): Promise<DiscountPolicy> {
  return api.put<DiscountPolicy>('/api/settings/discount/my-code', body);
}

export function removeMyApprovalCode(currentPassword: string): Promise<DiscountPolicy> {
  return api.post<DiscountPolicy>('/api/settings/discount/my-code/remove', { currentPassword });
}

/** V43: Cấu hình hệ thống → Thanh toán → Mã PIN thu ngân (chỉ Quản lý). */
export interface CashierPinPolicy {
  required: boolean;
  cashiers: { id: string; name: string; status: string; hasPin: boolean; pinSetAt: string | null }[];
}

export function getCashierPinPolicy(): Promise<CashierPinPolicy> {
  return api.get<CashierPinPolicy>('/api/settings/cashier-pin');
}

export function saveCashierPinPolicy(required: boolean): Promise<CashierPinPolicy> {
  return api.put<CashierPinPolicy>('/api/settings/cashier-pin', { required });
}

export function clearCashierPin(userId: string): Promise<CashierPinPolicy> {
  return api.post<CashierPinPolicy>(`/api/settings/cashier-pin/${enc(userId)}/clear`, {});
}

export const CASHIER_STREAM = '/api/thu-ngan/stream';

/* ---------------------------------------------------------------- Trợ lý gọi món (trang QR, dựa trên luật) */

export type AssistantSuggestion = { kind: 'dish' | 'set'; id: string; qty: number; note: string | null };
export type AssistantReply = { text: string; items: AssistantSuggestion[]; chips: string[]; addAll: boolean; source?: 'ai' | 'rules' };

/** history: các câu khách hỏi trước (cũ → mới); shown: id món đã gợi ý; cart: id món trong giỏ. */
export function askAssistant(
  token: string,
  body: { message: string; history: string[]; shown: string[]; cart: string[]; sessionId?: string },
): Promise<AssistantReply> {
  return api.post<AssistantReply>(`${qr(token)}/assistant`, body);
}

export type AssistantIntro = { active: boolean; botName: string; avatar: string; greeting: string; chips: string[] };

/** Tên, ảnh đại diện, lời chào, câu gợi ý nhanh của trợ lý (Quản lý Chatbot); active = false → ẩn trợ lý. */
export function getAssistantIntro(token: string): Promise<AssistantIntro> {
  return api.get<AssistantIntro>(`${qr(token)}/assistant`);
}

/** Khách bấm "Thêm" trên thẻ gợi ý của trợ lý → thống kê "khách thêm món nhờ chatbot" (Quản lý Chatbot). */
export function reportAssistantAdds(token: string, sessionId: string, items: { kind: 'dish' | 'set'; id: string; qty: number }[]) {
  return api.post<{ saved: number }>(`${qr(token)}/assistant/added`, { sessionId, items });
}

/* ---------------------------------------------------------------- Thu ngân: đặt bàn (B6 — thu ngân nhận đặt bàn tại quầy) */

export type CashierReservationStatus = 'pending' | 'confirmed' | 'seated' | 'completed' | 'cancelled' | 'no_show';

/** Một lịch đặt trong ngày trên màn POS. */
export interface CashierReservation {
  id: string;
  code: string;
  customerName: string;
  phone: string;
  guests: number;
  dateTime: string;
  areaId: string;
  areaName: string;
  tableId: string | null;
  tableCode: string | null;
  note: string;
  status: CashierReservationStatus;
  source: 'website' | 'phone' | 'walk_in';
}

export interface CashierReservationInput {
  customerName: string;
  phone: string;
  guests: number | null;
  date: string;
  time: string;
  areaId: string;
  tableId: string;
  note: string;
}

export const CASHIER_RES_KEY = (date: string) => ['thu-ngan', 'reservations', date] as const;
export const getCashierReservations = (date: string) => api.get<CashierReservation[]>(tn('reservations'), { date });
/** Một lịch theo id — mở từ thông báo "Lịch đặt bàn mới" (lịch có thể ở ngày khác). */
export const getCashierReservation = (id: string) => api.get<CashierReservation>(tn(`reservations/${enc(id)}`));
export const createCashierReservation = (input: CashierReservationInput & { source: 'phone' | 'walk_in' }) => api.post<{ id: string; code: string }>(tn('reservations'), input);
export const updateCashierReservation = (id: string, input: CashierReservationInput) => api.put<{ id: string; code: string }>(tn(`reservations/${enc(id)}`), input);
export const setCashierReservationStatus = (id: string, status: 'confirmed' | 'cancelled' | 'no_show' | 'completed') =>
  api.patch<{ id: string }>(tn(`reservations/${enc(id)}/status`), { status });

/* ---------------------------------------------------------------- V40: kết ca, kiểm két (Quản lý xem được 2 GET danh sách / chi tiết) */

export function getCurrentCashSession(): Promise<CashSessionCurrent> {
  return api.get<CashSessionCurrent>(tn('cash-sessions/current'));
}

export function getCashSessions(params: { from?: string; to?: string }): Promise<CashSessionList> {
  return api.get<CashSessionList>(tn('cash-sessions'), params);
}

export function getCashSession(id: string): Promise<CashSessionDetail> {
  return api.get<CashSessionDetail>(tn(`cash-sessions/${enc(id)}`));
}

/** cashierId (+ cashierPin khi bật PIN, V43): người mở ca — bắt buộc ở màn quầy dùng chung (như người thu tiền, KT-09). */
export function openCashSession(openingCash: number, note: string, cashierId: string | null, cashierPin: string | null = null): Promise<CashSession> {
  return api.post<CashSession>(tn('cash-sessions'), { openingCash, note, cashierId, cashierPin });
}

export function closeCashSession(id: string, countedCash: number, note: string, cashierId: string | null, cashierPin: string | null = null): Promise<CashSession> {
  return api.post<CashSession>(tn(`cash-sessions/${enc(id)}/close`), { countedCash, note, cashierId, cashierPin });
}
