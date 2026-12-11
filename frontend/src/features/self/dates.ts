import { useEffect, useState } from 'react';

/*
 * Hàm ngày giờ dùng chung của Cổng nhân viên (trước 10/12 bị chép lại ở 4–5 file). Ngày theo giờ máy = giờ nhà hàng.
 */

export const pad = (n: number) => String(n).padStart(2, '0');
/** Date → "2026-12-10". */
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "2026-12-10" → Date (0 giờ); chuỗi sai dạng → null. */
export const parseYmd = (s: string | null | undefined) => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
/** Date → "10/12". */
export const dm = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
/** "2026-12-10" → "10/12/2026". */
export const dmyOf = (s: string) => s.split('-').reverse().join('/');
/** Giờ:phút của một thời điểm. */
export const hhmm = (t: string | number | Date) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Thứ Hai của tuần chứa ngày d. */
export const monday = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
/** "Thứ Năm". */
export const weekday = (d: Date) => { const w = d.toLocaleDateString('vi-VN', { weekday: 'long' }); return w.charAt(0).toUpperCase() + w.slice(1); };
export const hoursText = (h: number) => h.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

/** Máy tính / máy tính bảng (≥ 768px) dùng bố cục rộng; điện thoại dùng bản dọc. */
export function useWide() {
  const q = '(min-width: 768px)';
  const [wide, setWide] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

/** Giờ hiện tại, cập nhật mỗi 30 giây. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(id); }, []);
  return now;
}
