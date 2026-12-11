import { ChefHat, HandPlatter, LayoutDashboard, ReceiptText, Warehouse, type LucideIcon } from 'lucide-react';
import type { StaffRole } from '@/api/auth';

export interface StaffRoleInfo {
  /** Tên vị trí, ngắn (giống tên khu trên menu). */
  name: string;
  icon: LucideIcon;
  /** Việc chính, một dòng. */
  jobs: string;
  /** Trang đến sau khi đăng nhập. */
  destination: string;
}

/** Giới thiệu từng vị trí ở mảng bên phải trang đăng nhập / đổi mật khẩu (chỉ để đọc). */
export const STAFF_ROLES: Record<StaffRole, StaffRoleInfo> = {
  manager: {
    name: 'Quản lý',
    icon: LayoutDashboard,
    jobs: 'Doanh thu, thực đơn, bàn, ca làm và tài khoản nhân viên',
    destination: 'Tổng quan',
  },
  cashier: {
    name: 'Thu ngân',
    icon: ReceiptText,
    jobs: 'Mở bàn, tính tiền, trả lời tin nhắn khách, chấm công và tính lương',
    destination: 'Sơ đồ bàn',
  },
  waiter: {
    name: 'Phục vụ',
    icon: HandPlatter,
    jobs: 'Trên điện thoại: xác nhận món gọi qua QR, gọi món hộ khách',
    destination: 'Việc cần làm trong khu của bạn',
  },
  kitchen: {
    name: 'Bếp',
    icon: ChefHat,
    jobs: 'Nhận món, làm món, báo xong; nhập và xem công thức món',
    destination: 'Màn hình bếp',
  },
  warehouse: {
    name: 'Kho',
    icon: Warehouse,
    jobs: 'Nhập, xuất, kiểm kê nguyên liệu; nhà cung cấp và công nợ',
    destination: 'Tổng quan kho',
  },
};

export const STAFF_ROLE_ORDER: StaffRole[] = ['manager', 'cashier', 'waiter', 'kitchen', 'warehouse'];
