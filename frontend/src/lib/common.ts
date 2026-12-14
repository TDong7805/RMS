/**
 * Tiện ích dùng chung của giao diện (trước 14/12/2026 tên là lib/mock.ts — bàn giao 4.1 đổi tên vì không còn dữ liệu giả):
 * lớp lỗi ValidationError / BusinessError (lib/http.ts đổi HTTP 422 → ValidationError để form báo lỗi dưới từng ô),
 * ngày giờ địa phương, kiểm tra SĐT / email, tải file, kiểm tra ảnh tải lên.
 */

/** Lỗi nghiệp vụ có chỉ rõ trường sai — dùng cho luồng "Thông tin không hợp lệ". */
export class ValidationError extends Error {
  fields: Record<string, string>;

  constructor(fields: Record<string, string>, message = 'Thông tin chưa hợp lệ') {
    super(message);
    this.name = 'ValidationError';
    this.fields = fields;
  }
}

/** Lỗi nghiệp vụ chung (không gắn với trường cụ thể), ví dụ "Không thể xóa ca làm việc này". */
export class BusinessError extends Error {
  /** Mã HTTP khi lỗi đến từ backend (vd. 401, 403, 409); không có với lỗi kiểm tra ở giao diện. */
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'BusinessError';
    this.status = status;
  }
}

export function isValidationError(error: unknown): error is ValidationError {
  return error instanceof ValidationError;
}

export function errorMessage(error: unknown, fallback = 'Đã có lỗi xảy ra, vui lòng thử lại'): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** "2026-11-11" theo giờ địa phương. */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** "2026-11-11" -> Date (00:00 giờ địa phương), tránh lệch ngày do parse theo UTC. */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "08:30" -> 510 */
export function timeToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(total: number): string {
  const t = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export const PHONE_RE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Tải một chuỗi thành file về máy (dùng cho xuất CSV, tải bản sao lưu). */
export function downloadText(filename: string, content: string, mime = 'text/plain'): void {
  downloadBlob(filename, new Blob([content], { type: `${mime};charset=utf-8` }));
}

/** Lưu một Blob (vd. file sao lưu .zip tải từ máy chủ) xuống máy người dùng. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** Kiểm tra ảnh tải lên: JPG/PNG/WebP, tối đa 2MB. Trả về thông báo lỗi hoặc null. */
export function validateImageFile(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return 'Chỉ chấp nhận ảnh JPG, PNG hoặc WebP';
  if (file.size > MAX_IMAGE_BYTES) return 'Ảnh vượt quá dung lượng cho phép (2 MB)';
  return null;
}
