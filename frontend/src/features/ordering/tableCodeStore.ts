/**
 * Nơi nhớ mã bàn khách đã nhập (V39, KT-14): localStorage theo mã QR, kèm id đơn đang mở lúc nhập.
 * Tách riêng để api/ordering.ts đọc mã gửi kèm header X-Table-Code mà không kéo theo phần giao diện.
 */
const KEY = (token: string) => `rms.qr.ma-ban.${token}`;
type Saved = { orderId: string; code: string };

export function readTableCode(token: string): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY(token)) ?? 'null') as Saved | null;
  } catch {
    return null;
  }
}

/** Mã gửi kèm lệnh của khách (rỗng nếu chưa nhập). */
export function tableCodeFor(token: string): string {
  return readTableCode(token)?.code ?? '';
}

export function saveTableCode(token: string, orderId: string, code: string) {
  localStorage.setItem(KEY(token), JSON.stringify({ orderId, code }));
}

export function forgetTableCode(token: string) {
  localStorage.removeItem(KEY(token));
}

