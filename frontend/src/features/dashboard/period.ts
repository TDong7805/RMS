import { toDateKey } from '@/lib/common';
import type { PeriodKey } from '@/types';

/** Kỳ của bộ lọc Tổng quan → khoảng ngày (YYYY-MM-DD), khớp cách backend tính kỳ. */
export function periodRange(period: PeriodKey, now = new Date()): { from: string; to: string } {
  const day = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return toDateKey(d);
  };
  switch (period) {
    case 'today':
      return { from: day(0), to: day(0) };
    case 'yesterday':
      return { from: day(-1), to: day(-1) };
    case 'last7':
      return { from: day(-6), to: day(0) };
    case 'last30':
      return { from: day(-29), to: day(0) };
    case 'thisMonth':
      return { from: toDateKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: day(0) };
    case 'lastMonth':
      return {
        from: toDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: toDateKey(new Date(now.getFullYear(), now.getMonth(), 0)),
      };
  }
}
