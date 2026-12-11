import { api } from '@/lib/http';
import type {
  Paged,
  Reservation,
  ReservationFilter,
  ReservationFormConfig,
} from '@/types';

export const RESERVATION_PAGE_SIZE = 10;

/** Tìm theo tên khách / SĐT / mã đặt; lọc theo ngày, khu vực, trạng thái. */
export const getReservations = (filter: ReservationFilter) =>
  api.get<Paged<Reservation>>('/api/reservations', { ...filter });

/** Máy chủ trả 404 "Nội dung này không còn tồn tại" nếu bản ghi đã bị xóa. */
export const getReservation = (id: string) => api.get<Reservation>(`/api/reservations/${id}`);

/* Quản lý chỉ xem (chốt 09/12): không còn API sửa lịch / đổi trạng thái ở đây — thu ngân dùng /api/thu-ngan/reservations. */

/** Thống kê nhanh đầu trang: lịch hôm nay, chờ xác nhận (từ hôm nay), số khách hôm nay, lịch quá hạn còn chờ. */
export const getReservationSummary = () =>
  api.get<{ today: number; pending: number; guestsToday: number; overdue: number }>('/api/reservations/summary');

/* ------------------------------------------------------------ Cấu hình form đặt bàn */

export const getReservationFormConfig = () => api.get<ReservationFormConfig>('/api/reservations/form-config');

export const updateReservationFormConfig = (input: Omit<ReservationFormConfig, 'updatedAt'>) =>
  api.put<ReservationFormConfig>('/api/reservations/form-config', input);
