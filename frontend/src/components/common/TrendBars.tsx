import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';

export interface TrendPoint {
  key: string;
  /** Chữ dưới cột (vd. "T4"). */
  tick: string;
  /** Ngày trong ô số liệu (vd. "T4 09/12"). */
  title: string;
  value: number;
  /** Số đã định dạng (vd. "3.250.000 ₫"). */
  valueText: string;
}

/**
 * Cột nhỏ theo ngày dưới con số ở dải số liệu (Tổng quan Quản lý + Kho, 11/12/2026). Cột cuối tô đậm. Rê chuột / chạm / dùng
 * phím mũi tên vào cột → cột đó đậm lên và hiện NGAY ô nhỏ "T4 09/12 · 3.250.000 ₫" (trước đây chỉ có title của trình duyệt:
 * chậm ~1 giây, cột 22px khó trúng, cảm ứng không hiện). Cả dải là một điểm dừng Tab; vùng rê = cả cột lẫn chữ bên dưới.
 */
export function TrendBars({ points, label, lastClass = 'bg-[var(--chart-line)]' }: {
  points: TrendPoint[];
  /** Tên dải cho trình đọc màn hình (vd. "Doanh thu 7 ngày"). */
  label: string;
  /** Màu cột cuối. */
  lastClass?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  if (points.length < 2) return null;
  const max = Math.max(0, ...points.map((p) => p.value));
  const lastIdx = points.length - 1;

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    setActive(Math.max(0, Math.min(lastIdx, Math.floor(((e.clientX - r.left) / r.width) * points.length))));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      setActive((a) => Math.max(0, Math.min(lastIdx, (a ?? lastIdx) + (e.key === 'ArrowLeft' ? -1 : 1))));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      setActive(e.key === 'Home' ? 0 : lastIdx);
    } else if (e.key === 'Escape') setActive(null);
  };
  const cur = active === null ? null : points[active];
  const leftPct = active === null ? 0 : ((active + 0.5) / points.length) * 100;

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={0}
      aria-label={`${label}. Dùng phím mũi tên trái phải để xem từng ngày.`}
      onPointerMove={pick}
      onPointerDown={pick}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }}
      onFocus={() => setActive((a) => a ?? lastIdx)}
      onBlur={() => setActive(null)}
      onKeyDown={onKey}
      className="relative mt-2 cursor-default touch-pan-y select-none rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
    >
      {cur ? (
        <span
          className="pointer-events-none absolute bottom-full z-10 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-[5px] bg-[var(--text-primary)] px-2 py-1 font-mono text-[12px] font-semibold leading-4 text-[var(--bg-surface)] shadow-[var(--shadow-soft)]"
          style={{ left: `clamp(60px, ${leftPct}%, calc(100% - 60px))` }}
        >
          {cur.title} · {cur.valueText}
        </span>
      ) : null}
      <span className="sr-only" aria-live="polite">{cur ? `${cur.title}: ${cur.valueText}` : ''}</span>
      <div className="flex h-[22px] items-end gap-[3px]" aria-hidden>
        {points.map((p, i) => {
          const h = max > 0 ? Math.max(p.value > 0 ? 12 : 4, (p.value * 100) / max) : 4;
          return (
            <span
              key={p.key}
              className={cn(
                'min-w-0 flex-1 rounded-[2px] transition-[background-color,opacity] duration-100',
                i === active ? 'bg-[var(--text-primary)]' : i === lastIdx ? lastClass : 'bg-[var(--chart-bar)]',
                active !== null && i !== active && 'opacity-60',
              )}
              style={{ height: `${h}%` }}
            />
          );
        })}
      </div>
      <div className="mt-0.5 flex gap-[3px]" aria-hidden>
        {points.map((p, i) => (
          <span
            key={p.key}
            className={cn('min-w-0 flex-1 truncate text-center font-mono text-[12px] leading-4',
              i === active || (active === null && i === lastIdx) ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-muted)]')}
          >
            {p.tick}
          </span>
        ))}
      </div>
    </div>
  );
}
