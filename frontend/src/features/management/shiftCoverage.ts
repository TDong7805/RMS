import type { Employee, RoleKey, Shift, ShiftAssignment } from '@/types';

/** Bộ phận ca nào cũng phải có người (chốt 26/11/2026). Từ 08/12 tính theo giờ có mặt, không theo từng ca. */
export const MAIN_ROLES: RoleKey[] = ['waiter', 'kitchen', 'cashier'];

type Span = [number, number];

const toMin = (t: string) => {
  const [h, m] = t.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
};

/** Khoảng phút của ca tính từ 0h ngày làm; ca qua đêm kéo quá 1440. */
export function shiftSpan(s: Pick<Shift, 'startTime' | 'endTime'>): Span {
  const a = toMin(s.startTime);
  let b = toMin(s.endTime);
  if (b <= a) b += 1440;
  return [a, b];
}

/** Phút → "14" hoặc "14:30" (quá nửa đêm thì quay về 0h). */
export function minLabel(m: number): string {
  const v = ((m % 1440) + 1440) % 1440;
  const h = Math.floor(v / 60);
  const mm = v % 60;
  return mm ? `${h}:${String(mm).padStart(2, '0')}` : String(h);
}

/** Phần của `target` không nằm trong các khoảng `cover`. */
function subtract(target: Span, cover: Span[]): Span[] {
  let rest: Span[] = [target];
  for (const [c0, c1] of cover) {
    const next: Span[] = [];
    for (const [r0, r1] of rest) {
      if (c1 <= r0 || c0 >= r1) next.push([r0, r1]);
      else {
        if (c0 > r0) next.push([r0, c0]);
        if (c1 < r1) next.push([c1, r1]);
      }
    }
    rest = next;
  }
  return rest;
}

export interface RoleGap {
  role: RoleKey;
  /** Cả ca không có ai của bộ phận này. */
  whole: boolean;
  /** Các đoạn giờ hở, ví dụ [[840, 1020]] = 14–17. */
  spans: Span[];
}

function prevDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const x = new Date(y, m - 1, d - 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

/**
 * Bộ phận nào bị hở giờ trong ca `shift` ngày `date`: một bộ phận chỉ "thiếu" khi có đoạn giờ trong ca
 * mà không ai thuộc bộ phận đó có mặt, tính cả người ở ca khác cùng ngày và ca qua đêm hôm trước.
 * Ví dụ Ca gãy 10–14 không cần thu ngân riêng nếu Ca sáng 6–14 đã có thu ngân.
 */
export function roleGaps(
  shift: Shift,
  date: string,
  shifts: Shift[],
  assignments: ShiftAssignment[],
  empById: Map<string, Employee>,
): RoleGap[] {
  const shiftById = new Map(shifts.map((s) => [s.id, s]));
  const yesterday = prevDay(date);
  const target = shiftSpan(shift);
  const cover: Record<string, Span[]> = {};
  for (const a of assignments) {
    if (a.date !== date && a.date !== yesterday) continue;
    const s = shiftById.get(a.shiftId);
    const e = empById.get(a.employeeId);
    if (!s || !e) continue;
    let [s0, s1] = shiftSpan(s);
    if (a.date === yesterday) {
      if (s1 <= 1440) continue; // ca hôm qua không qua đêm thì không phủ sang hôm nay
      s0 -= 1440;
      s1 -= 1440;
    }
    (cover[e.role] ??= []).push([s0, s1]);
  }
  const gaps: RoleGap[] = [];
  for (const role of MAIN_ROLES) {
    const spans = subtract(target, cover[role] ?? []);
    if (!spans.length) continue;
    const whole = spans.length === 1 && spans[0][0] === target[0] && spans[0][1] === target[1];
    gaps.push({ role, whole, spans });
  }
  return gaps;
}

/** "14–17" hoặc "6–8, 12–14". */
export function spansLabel(spans: Span[]): string {
  return spans.map(([a, b]) => `${minLabel(a)}–${minLabel(b)}`).join(', ');
}
