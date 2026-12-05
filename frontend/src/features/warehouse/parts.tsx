import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { Badge } from '@/components/common/Badge';
import { toDateKey } from '@/lib/mock';
import { STOCK_LEVEL } from './labels';
import type { StockLevel } from '@/types';

/** "2026-11-12" của ngày lệch offset ngày so với hôm nay (giờ địa phương). */
export function dateKeyOffset(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toDateKey(d);
}

export function StockLevelBadge({ level }: { level: StockLevel | null }) {
  if (!level) return <span className="text-[12.5px] text-[var(--text-muted)]">—</span>;
  return <Badge variant={STOCK_LEVEL[level].variant}>{STOCK_LEVEL[level].label}</Badge>;
}

export function ActiveBadge({ active, activeLabel, inactiveLabel }: { active: boolean; activeLabel: string; inactiveLabel: string }) {
  return <Badge variant={active ? 'accent' : 'neutral'}>{active ? activeLabel : inactiveLabel}</Badge>;
}

/** "1.250.000" / "1250000" → 1250000; rỗng hoặc sai → NaN. */
export function parseMoney(text: string): number {
  const raw = text.replace(/[.\s₫đ]/g, '').trim();
  if (!raw) return NaN;
  return /^\d+$/.test(raw) ? Number(raw) : NaN;
}

/** "2,5" / "2.5" → 2.5; rỗng hoặc sai → NaN. */
export function parseQty(text: string): number {
  const raw = text.replace(/\s/g, '').replace(',', '.');
  if (!raw) return NaN;
  return /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : NaN;
}

/** Số lượng đúng quy ước: không âm, tối đa 3 chữ số thập phân. */
export const isQty = (n: number) => Number.isFinite(n) && n >= 0 && Math.abs(Math.round(n * 1000) - n * 1000) < 1e-6;

/** Ô thông tin nhỏ trong trang chi tiết. */
export function InfoItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] font-medium text-[var(--text-muted)]">{label}</p>
      <div className="mt-0.5 break-words text-[14px] text-[var(--text-primary)]">{children}</div>
    </div>
  );
}

/**
 * Enter ở ô số lượng → sang ô cùng nhóm ở dòng dưới (bảng nhập kho / xuất kho / phiếu mua / kiểm kê).
 * Ô đánh dấu bằng data-enter-group="<nhóm>". Trả về true nếu đã chuyển (dòng cuối thì false).
 */
export function moveToNextInput(e: KeyboardEvent<HTMLInputElement>, group: string): boolean {
  if (e.key !== 'Enter') return false;
  e.preventDefault();
  const all = Array.from(document.querySelectorAll<HTMLInputElement>(`input[data-enter-group="${group}"]:not(:disabled)`));
  const next = all[all.indexOf(e.currentTarget) + 1];
  next?.focus();
  next?.select();
  return Boolean(next);
}

/**
 * Bấm vào bất kỳ đâu trên dòng bảng danh sách → mở trang chi tiết (thống nhất mọi bảng kho; trước chỗ mở được, chỗ không).
 * Bỏ qua khi bấm vào link / nút / ô nhập / mục menu trong dòng (kể cả menu thao tác mở ra ngoài dòng — sự kiện React
 * vẫn đi qua dòng). Dùng: <tr {...rowClick(() => navigate(...))}>
 */
export function rowClick(open: () => void) {
  return {
    className: 'cursor-pointer hover:bg-[var(--bg-subtle)]',
    onClick: (e: MouseEvent<HTMLTableRowElement>) => {
      if ((e.target as HTMLElement).closest('a, button, input, select, textarea, label, [role="menuitem"], [role="menu"], [role="dialog"]')) return;
      if (window.getSelection()?.toString()) return; // đang bôi đen chữ để chép
      open();
    },
  };
}
