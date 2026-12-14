import type { ReactNode } from 'react';
import { Ban } from 'lucide-react';
import { Badge } from '@/components/common/Badge';
import { toDateKey } from '@/lib/common';
import { formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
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

// Ô tiền dùng chung cả app (đã dời sang lib/format.ts); giữ export ở đây để các trang Kho cũ không phải đổi import.
export { formatMoneyInput, parseMoney } from '@/lib/format';

export interface ReceiptSummaryLine {
  key: string;
  name: string;
  qty: string;
  amount: number;
  /** Dòng nhận dư / giá khác phiếu mua: tô màu cảnh báo. */
  flag?: string;
}

/** Nội dung hộp xác nhận nhập / xuất kho: nguồn + tối đa 6 dòng nguyên liệu để đối chiếu, tổng và câu nhắc cuối. */
export function ReceiptSummary({
  source,
  lines,
  total,
  footer = 'Sau khi nhập kho, phiếu nhập không sửa hay xóa được.',
}: {
  source: ReactNode;
  lines: ReceiptSummaryLine[];
  total: number;
  footer?: ReactNode;
}) {
  const shown = lines.slice(0, 6);
  return (
    <div className="space-y-3">
      <p className="text-[var(--text-primary)]">{source}</p>
      <ul className="divide-y divide-[var(--border)] rounded-item border border-[var(--border)] text-[13px]">
        {shown.map((l) => (
          <li key={l.key} className="flex items-start justify-between gap-3 px-3 py-2">
            <span className="min-w-0">
              <span className="font-medium text-[var(--text-primary)]">{l.name}</span>
              <span className="text-[var(--text-secondary)]"> — {l.qty}</span>
              {l.flag ? <span className="block text-[12px] text-[var(--warning)]">{l.flag}</span> : null}
            </span>
            <span className="shrink-0 font-mono text-[var(--text-primary)]">{formatCurrency(l.amount)}</span>
          </li>
        ))}
        {lines.length > shown.length ? <li className="px-3 py-2 text-[var(--text-muted)]">+{lines.length - shown.length} nguyên liệu khác</li> : null}
      </ul>
      <p className="flex justify-between text-[var(--text-primary)]"><span>Tổng giá trị</span><b className="font-mono">{formatCurrency(total)}</b></p>
      <p>{footer}</p>
    </div>
  );
}

export { focusFirstError } from '@/lib/focusFirstError';

export { RowError } from '@/components/common/Form';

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

/** Khung "Đã hủy" dùng chung cho chi tiết phiếu nhập / phiếu xuất: nền đỏ nhạt, câu nói rõ tồn đã trả lại, lý do, người hủy + giờ. */
export function CancelledNote({ title, reason, by, at }: { title: string; reason?: string | null; by?: string | null; at?: string | null }) {
  return (
    <div role="note" className="flex gap-3 rounded-card border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-soft)] px-4 py-3">
      <Ban size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--danger)]" />
      <div className="min-w-0 text-[13.5px]">
        <p className="font-semibold text-[var(--danger)]">{title}</p>
        {reason ? <p className="mt-0.5 break-words text-[var(--text-primary)]">Lý do: {reason}</p> : null}
        <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
          {by ?? '—'}{at ? ` · ${formatDateTime(at)}` : ''}
        </p>
      </div>
    </div>
  );
}
