import { toast } from 'sonner';

/**
 * Thông báo nhỏ của trang QR: cùng màu than / khói của trang (lớp .qr-toast trong qr-theme.css), không phải ô trắng mặc định
 * của trang quản lý — Toaster chung nằm ngoài vùng .qr-theme nên phải gắn lớp riêng cho từng thông báo.
 */
const QR = { className: 'qr-toast' };

export const qrToast = {
  success: (message: string) => toast.success(message, QR),
  error: (message: string) => toast.error(message, QR),
  info: (message: string) => toast(message, QR),
};
