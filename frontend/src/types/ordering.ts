/* Kiểu dữ liệu Đặt món (khách tại bàn), Bếp, Thu ngân (DacTa_UC_DatMon_Bep_ThuNgan). */

/** unconfirmed = khách gửi qua QR, chờ nhân viên phục vụ xác nhận (bếp chưa thấy) — từ V22. */
export type OrderItemStatus = 'unconfirmed' | 'pending' | 'cooking' | 'done' | 'served' | 'cancelled';
export type OrderStatus = 'open' | 'completed' | 'cancelled';
export type CancelSource = 'customer' | 'cashier' | 'kitchen' | 'waiter';

export interface OrderItem {
  id: string;
  dishId: string;
  name: string;
  price: number;
  qty: number;
  note: string;
  status: OrderItemStatus;
  batchNo: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  servedAt: string | null;
  cancelSource: CancelSource | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  /** Món con của một set khách gọi (null = món gọi lẻ); price của món con là phần giá set đã chia. */
  setId: string | null;
  setName: string | null;
  /** Người xác nhận món (phục vụ xác nhận đơn khách, hoặc người gọi hộ) — người chịu trách nhiệm. */
  confirmedBy: string | null;
  confirmedAt: string | null;
  /** V41: món hủy lúc bếp đang làm / đã xong (không cộng lại kho); null = hủy trước khi làm. */
  cancelStage: 'cooking' | 'done' | null;
}

/** Set khách đã gọi trong đơn: price = giá set lúc gọi; activeTotal = tổng món con chưa hủy. */
export interface OrderSetLine {
  id: string;
  name: string;
  price: number;
  activeTotal: number;
}

export interface OrderView {
  id: string;
  code: string;
  tableId: string;
  tableCode: string;
  areaName: string;
  status: OrderStatus;
  /** Đang có hóa đơn chưa thanh toán: không gọi thêm, không hủy món. */
  locked: boolean;
  createdAt: string;
  subtotal: number;
  pendingCount: number;
  readyCount: number;
  items: OrderItem[];
  sets: OrderSetLine[];
  /** Số món khách gửi đang chờ phục vụ xác nhận. */
  unconfirmedCount: number;
}

/* ---------------------------------------------------------------- Trang đặt món (QR) */

export interface QrTableInfo {
  tableId: string;
  tableCode: string;
  areaName: string;
  restaurantName: string;
  restaurantPhone: string;
  /** Ảnh bìa đầu trang (Quản lý tải ở Cấu hình hệ thống), null nếu chưa có. */
  coverImage: string | null;
  openNow: boolean;
  /** Ngoài giờ: lần mở cửa kế tiếp (ISO), không có thì null. */
  reopenAt: string | null;
  order: OrderView | null;
  /** Nhắn nhà hàng (V37): khung tin nhắn đang mở của bàn. */
  chat: CustomerChat;
  /** Yêu cầu thanh toán đang chờ. */
  payment: CustomerRequest | null;
  /** Hóa đơn chưa thanh toán (đơn đã khóa). */
  invoice: QrInvoice | null;
  /** Vừa thanh toán xong (15 phút, bàn chưa có đơn mới). */
  paid: { code: string; total: number; paidAt: string } | null;
  /** V39: nhà hàng bật "Khách nhập mã bàn" và bàn đang có lượt khách — hỏi mã 4 số trước khi gửi món / nhắn / thanh toán. */
  tableCodeRequired: boolean;
  /** order.require_confirm: món khách gửi phải chờ nhân viên xác nhận (tắt thì vào thẳng bếp) — để nói đúng luồng (BUG-019). */
  requireConfirm: boolean;
}

export interface MenuCategory {
  id: string;
  name: string;
  /** Ảnh minh họa danh mục (món tách nền); null = hiện chữ cái đầu. */
  image: string | null;
}

export interface MenuDish {
  id: string;
  name: string;
  categoryId: string;
  price: number;
  description: string;
  image: string | null;
  ingredients: string;
  allergens: string[];
  spicyLevel: number;
  tags: string[];
  soldOut: boolean;
  /** Món thuộc nhóm (vd. Nước ngọt có ga) → hiện chung một thẻ; variantLabel = tên ở khung chọn loại. */
  groupId: string | null;
  variantLabel: string | null;
}

/** Nhóm món: một thẻ trên thực đơn, bấm vào chọn loại. dishIds theo thứ tự hiển thị. */
export interface QrMenuGroup {
  id: string;
  name: string;
  categoryId: string;
  description: string;
  image: string | null;
  dishIds: string[];
}

export interface MenuSetItem {
  /** Món mặc định (món cho đổi loại: loại đang còn hàng). */
  dishId: string;
  name: string;
  qty: number;
  /** Khách được đổi sang loại khác cùng nhóm (vd. nước ngọt). */
  allowVariant: boolean;
  groupId: string | null;
}

/** Set đang bán được lúc này (đang bật, trong giờ bán, mọi món còn phục vụ). */
export interface MenuSet {
  id: string;
  name: string;
  description: string;
  image: string | null;
  price: number;
  /** Tổng giá gọi lẻ. */
  originalPrice: number;
  sellFrom: string | null;
  sellTo: string | null;
  items: MenuSetItem[];
}

export interface QrMenu {
  categories: MenuCategory[];
  dishes: MenuDish[];
  groups: QrMenuGroup[];
  sets: MenuSet[];
  /** Bán chạy 7 ngày qua, nhiều nhất trước, tối đa 10: id món, hoặc "g" + id nhóm (cộng chung các loại). */
  bestSellers: string[];
}

/** Một món con của set trong giỏ (đã chọn loại, độ chín…). */
export interface CartSetPart {
  dishId: string;
  name: string;
  qty: number;
  note: string;
}

export interface CartLine {
  key: string;
  /** Món lẻ: id món. Set: id món đầu tiên (chỉ để hiển thị) — dùng setId để phân biệt. */
  dishId: string;
  name: string;
  price: number;
  image: string | null;
  qty: number;
  note: string;
  /** Có giá trị khi dòng là set. */
  setId?: string;
  parts?: CartSetPart[];
}

/* ---------------------------------------------------------------- Bếp */

export interface KitchenItem {
  id: string;
  orderId: string;
  orderCode: string;
  tableId: string;
  tableCode: string;
  areaName: string;
  batchNo: number;
  dishId: string;
  dishName: string;
  categoryId: string;
  categoryName: string;
  qty: number;
  note: string;
  status: OrderItemStatus;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  /** Bếp hoàn tác "Đã xong" → món quay lại hàng chờ (nhãn GỌI LẠI). */
  recalledAt: string | null;
  cancelSource: 'customer' | 'cashier' | 'kitchen' | null;
  cancelledAt: string | null;
  /** Món con của set (bếp vẫn làm từng món) — hiện nhãn tên set. */
  setName: string | null;
}

export interface KitchenQueue {
  items: KitchenItem[];
  recent: KitchenItem[];
  /** Món khách / thu ngân vừa hủy (10 phút) — nhãn ĐÃ ĐỔI. */
  changed: KitchenItem[];
  pendingCount: number;
  cookingCount: number;
  doneToday: number;
  soldOutCount: number;
  /** Thời gian ra món trung bình hôm nay (phút), chưa có món xong thì null. */
  avgMinutesToday: number | null;
  categories: { id: string; name: string }[];
}

export type KitchenCancelReason = 'out_of_stock' | 'bad_quality' | 'made_wrong' | 'other';

export interface SoldOutDish {
  id: string;
  name: string;
  categoryName: string;
  soldOut: boolean;
  soldOutBy: string | null;
  pendingCount: number;
}

/* ---------------------------------------------------------------- Thu ngân */

export interface FloorTable {
  id: string;
  code: string;
  areaId: string;
  seats: number;
  shape: 'square' | 'round' | 'rect';
  x: number;
  y: number;
  status: 'available' | 'reserved' | 'occupied' | 'inactive';
  order: { id: string; code: string; openedAt: string; subtotal: number; pendingCount: number; readyCount: number; locked: boolean; guests: number | null; lateCount: number; unconfirmedCount: number } | null;
  reservation: { id: string; time: string; customerName: string; guests: number } | null;
  /** Số tin của khách thu ngân chưa đọc ("Khách nhắn"); sơ đồ phục vụ luôn 0. */
  unreadMessages: number;
  paymentRequest: boolean;
}

export interface ReadyItem {
  id: string;
  orderId: string;
  tableId: string;
  tableCode: string;
  dishName: string;
  qty: number;
  note: string | null;
  completedAt: string;
}

export interface FloorReservation {
  id: string;
  time: string;
  customerName: string;
  phone: string;
  guests: number;
  tableCode: string | null;
  status: 'pending' | 'confirmed' | 'seated';
}

export interface CashierFloor {
  floors: import('./management').Floor[];
  areas: { id: string; name: string; floorId: string; zone: import('./management').Zone | null }[];
  tables: FloorTable[];
  ready: ReadyItem[];
  occupiedCount: number;
  tableCount: number;
  revenueToday: number;
  requestCount: number;
  /** Số bàn có tin nhắn chưa đọc. */
  messageCount: number;
  unpaidCount: number;
  reservations: FloorReservation[];
  /** Món chờ quá số phút này → bàn "Quá giờ". */
  lateMinutes: number;
}

/* ---------------------------------------------------------------- Nhắn nhà hàng (V37) */

/** customer = khách · staff = thu ngân · auto = nhà hàng tự trả lời · system = dòng hệ thống. read = bên kia đã xem. */
export interface TableChatMessage {
  id: string;
  sender: 'customer' | 'staff' | 'auto' | 'system';
  body: string;
  staffName: string | null;
  createdAt: string;
  read: boolean;
}

/** canType = bàn đang mở (gõ tự do); chưa mở chỉ có nút "Nhờ mở bàn". left = số tin còn gửi được. */
export interface CustomerChat {
  messages: TableChatMessage[];
  unread: number;
  canType: boolean;
  left: number;
}

export interface StaffChat {
  tableId: string;
  tableCode: string;
  areaName: string;
  messages: TableChatMessage[];
  unread: number;
}

export interface ChatThread {
  tableId: string;
  tableCode: string;
  areaName: string;
  lastBody: string | null;
  lastSender: TableChatMessage['sender'] | null;
  lastAt: string;
  unread: number;
}

/* ---------------------------------------------------------------- Đợt 2: yêu cầu, hóa đơn, thanh toán */

/** Từ V37 chỉ còn yêu cầu thanh toán ("Gọi nhân viên" thành "Nhắn nhà hàng"); V38 bỏ trạng thái "Đã báo NV". */
export type RequestType = 'payment';
export type RequestStatus = 'new' | 'done' | 'cancelled';
export type PayMethod = 'cash' | 'card' | 'transfer' | 'ewallet';
export type InvoiceStatus = 'unpaid' | 'paid' | 'cancelled';

/** Mã QR chuyển khoản VietQR (payload dựng thành ảnh QR ở trình duyệt). */
export interface TransferQr {
  bankName: string;
  accountNo: string;
  accountName: string;
  amount: number;
  content: string;
  payload: string;
}

export interface InvoiceLine {
  name: string;
  price: number;
  qty: number;
  amount: number;
  /** Dòng set: danh sách món trong set; null = món gọi lẻ. */
  detail: string | null;
}

export interface CustomerRequest {
  id: string;
  type: RequestType;
  content: string;
  status: RequestStatus;
  createdAt: string;
  paymentMethod: PayMethod | null;
}

export interface QrInvoice {
  id: string;
  code: string;
  lines: InvoiceLine[];
  total: number;
  transfer: TransferQr | null;
}

export interface ServiceRequest {
  id: string;
  tableId: string;
  tableCode: string;
  areaName: string;
  orderId: string | null;
  orderCode: string | null;
  type: RequestType;
  content: string;
  paymentMethod: PayMethod | null;
  vatCompany: string;
  vatTaxCode: string;
  status: RequestStatus;
  receivedName: string | null;
  createdAt: string;
  doneAt: string | null;
  cancelledAt: string | null;
  invoiceId: string | null;
}

export interface RequestList {
  items: ServiceRequest[];
  waitingCount: number;
}

export interface CashierOrderDetail {
  order: OrderView;
  closedAt: string | null;
  requests: ServiceRequest[];
  invoice: { id: string; code: string; status: InvoiceStatus; total: number } | null;
  /** Số khách thu ngân nhập (null = chưa nhập). */
  guests: number | null;
  /** V39: mã bàn 4 số của lượt khách — chỉ có khi đơn đang mở và nhà hàng bật "Khách nhập mã bàn". */
  tablePin: string | null;
}

export type CashierCancelReason = 'changed_mind' | 'wrong_order' | 'left' | 'other';

export interface MoveTarget {
  id: string;
  code: string;
  areaId: string;
  areaName: string;
  seats: number;
  status: 'available' | 'reserved' | 'occupied';
  reservation: { id: string; time: string; customerName: string; guests: number } | null;
}

export type OrderListStatus = '' | 'open' | 'awaiting_payment' | 'completed' | 'cancelled';

export interface OrderRow {
  id: string;
  code: string;
  tableCode: string;
  areaName: string;
  openedAt: string;
  closedAt: string | null;
  itemCount: number;
  total: number;
  status: 'open' | 'awaiting_payment' | 'completed' | 'cancelled';
  invoiceId: string | null;
  invoiceCode: string | null;
}

export interface OrderList {
  items: OrderRow[];
  count: number;
  completedTotal: number;
}

export interface InvoicePreview {
  orderId: string;
  orderCode: string;
  tableCode: string;
  lines: InvoiceLine[];
  total: number;
  vatCompany: string;
  vatTaxCode: string;
  requestedMethod: PayMethod | null;
  /** Món còn Chờ / Đang chế biến (chặn lập hóa đơn). */
  blockers: string[];
}

export interface InvoicePayment {
  method: PayMethod;
  amount: number;
  cashGiven: number | null;
  change: number | null;
  transactionRef: string | null;
  paidAt: string;
  receivedBy: string | null;
}

export interface Invoice {
  id: string;
  code: string;
  orderId: string;
  orderCode: string;
  tableId: string;
  tableCode: string;
  areaName: string;
  status: InvoiceStatus;
  lines: InvoiceLine[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  vatCompany: string;
  vatTaxCode: string;
  cashierName: string | null;
  createdAt: string;
  paidAt: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  cancelledAt: string | null;
  payments: InvoicePayment[];
  requestedMethod: PayMethod | null;
  transfer: TransferQr | null;
  restaurant: { name: string; address: string; phone: string; taxCode: string };
  /** KT-08: lý do giảm giá gần nhất (null khi không giảm). */
  discountReason: string | null;
  /** KT-08: giá bán đã gồm VAT vatPercent% — vatIncluded là phần thuế trong tổng (chỉ để in). */
  vatPercent: number;
  vatIncluded: number;
  /** V42: số tiền thu ngân tự giảm được (cashierMaxPercent% tạm tính); giảm hơn cần mã duyệt của Quản lý. */
  cashierMaxDiscount: number;
  cashierMaxPercent: number;
  /** V42: Quản lý đã duyệt mức giảm (bằng mã tại quầy, hoặc tự giảm ở Xem số liệu); null = thu ngân tự giảm / không giảm. */
  discountApprovedBy: string | null;
}

/** KT-09: thu ngân chọn làm người thu tiền ở màn quầy dùng chung. */
export interface CashierOption {
  id: string;
  name: string;
  onDuty: boolean;
  /** V43: đã đặt mã PIN đứng quầy. */
  hasPin: boolean;
}

export interface CashierChoice {
  /** true = tài khoản đang dùng là màn quầy dùng chung → bắt buộc chọn. */
  required: boolean;
  /** V43: bật "Thu ngân nhập mã PIN" → phải gửi kèm cashierPin của người được chọn. */
  pinRequired: boolean;
  items: CashierOption[];
}

export interface InvoiceRow {
  id: string;
  code: string;
  orderId: string;
  orderCode: string;
  tableCode: string;
  createdAt: string;
  paidAt: string | null;
  total: number;
  methods: PayMethod[];
  cashierName: string | null;
  status: InvoiceStatus;
  /** Số tiền đã giảm (0 = không giảm). */
  discount: number;
  /** V42: Quản lý duyệt giảm giá (nhập mã ở quầy, hoặc tự giảm ở Xem số liệu); null nếu thu ngân tự giảm trong mức. */
  discountApprovedBy: string | null;
}

export interface InvoiceList {
  items: InvoiceRow[];
  count: number;
  paidTotal: number;
  byMethod: Record<PayMethod, number>;
}

export interface PaymentLineInput {
  method: PayMethod;
  amount: number;
  cashGiven: number | null;
  transactionRef: string;
}

export interface BankAccount {
  bankBin: string;
  bankName: string;
  accountNo: string;
  accountName: string;
  configured: boolean;
}

/* ---------------------------------------------------------------- V40: kết ca, kiểm két */

export type CashSessionStatus = 'open' | 'closed';

export interface CashSession {
  id: string;
  code: string;
  status: CashSessionStatus;
  openedBy: string | null;
  openedAt: string;
  openingCash: number;
  openNote: string | null;
  closedBy: string | null;
  closedAt: string | null;
  /** Tiền mặt đã thu trong ca (ca đang mở: tính tới lúc này). */
  cashSales: number;
  /** Tiền phải có trong két = đầu ca + đã thu. */
  expectedCash: number;
  countedCash: number | null;
  /** Đếm được − phải có: âm = thiếu, dương = thừa. */
  difference: number | null;
  closeNote: string | null;
  paymentCount: number;
}

export interface CashSessionCurrent {
  session: CashSession | null;
  /** Số tiền đếm được lúc kết ca trước — gợi ý tiền đầu ca. */
  lastCounted: number | null;
  /** Tiền mặt thu hôm nay lúc chưa mở ca két. */
  outsideToday: number;
}

export interface CashSessionPayment {
  invoiceId: string;
  invoiceCode: string;
  tableCode: string;
  amount: number;
  cashGiven: number | null;
  paidAt: string;
  receivedBy: string | null;
  invoiceStatus: InvoiceStatus;
  /** Nằm trong tiền phải có: hóa đơn hủy trước lúc kết ca thì không; hủy sau khi kết ca thì số đã chốt vẫn tính. */
  counted: boolean;
}

export interface CashSessionDetail {
  session: CashSession;
  payments: CashSessionPayment[];
}

export interface CashSessionList {
  items: CashSession[];
  count: number;
  totalShort: number;
  totalOver: number;
  outsideCash: number;
}
