import { api } from '@/lib/http';

/** Người chọn được ở màn thu ngân dùng chung: thu ngân đứng máy hoặc quản lý duyệt. */
export interface Person {
  id: string;
  fullName: string;
}

/** GET /api/thu-ngan/operators — thu ngân có tài khoản riêng, đang làm, đã đặt mã PIN. */
export function getOperators(): Promise<Person[]> {
  return api.get<Person[]>('/api/thu-ngan/operators');
}

/** GET /api/thu-ngan/operator — người đang đứng máy, null nếu chưa chọn. */
export async function getOperator(): Promise<Person | null> {
  return (await api.get<Person | null>('/api/thu-ngan/operator')) || null;
}

/** POST /api/thu-ngan/operator — chọn người đứng máy bằng PIN. PIN sai: ValidationError (pin); sai 5 lần: lỗi 423. */
export function setOperator(userId: string, pin: string): Promise<Person> {
  return api.post<Person>('/api/thu-ngan/operator', { userId, pin });
}

/** DELETE /api/thu-ngan/operator — rời máy để người khác chọn. */
export function clearOperator(): Promise<void> {
  return api.delete('/api/thu-ngan/operator');
}

/** GET /api/thu-ngan/managers — quản lý đã đặt PIN, để duyệt tại quầy (giảm giá lớn, hoàn tiền, khách bỏ về). */
export function getManagers(): Promise<Person[]> {
  return api.get<Person[]>('/api/thu-ngan/managers');
}
