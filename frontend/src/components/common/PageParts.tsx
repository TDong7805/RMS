import { Fragment, useEffect, useRef, useState, type ReactNode, type ThHTMLAttributes, type TdHTMLAttributes } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Skeleton } from './Skeleton';

/* ---------------------------------------------------------------- PageHeader */

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      {/* Khung chữ cần tối thiểu ~24rem; hẹp hơn (vd 1024px nhiều nút) thì nút xuống dòng dưới, tiêu đề không bị cắt. */}
      <div className="min-w-0 flex-[1_1_24rem]">
        <h1 className="rm-display line-clamp-2 text-[32px] text-[var(--text-primary)] sm:text-[40px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 text-[14px] text-[var(--text-secondary)] [text-wrap:pretty]">{description}</p>
        ) : null}
      </div>
      {/* max-w-full: màn hẹp (390) nút tự xuống dòng thay vì đẩy trang tràn ngang. */}
      {actions ? <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* ---------------------------------------------------------------- Toolbar */

export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-4 py-3 sm:px-5',
        className,
      )}
    >
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------- Table */

export function DataTable({ children, minWidth = 720 }: { children: ReactNode; minWidth?: number }) {
  // Bảng rộng hơn khung thì khung cuộn nhận phím (Tab tới rồi dùng mũi tên trái/phải); vừa khung thì không thêm điểm dừng Tab.
  const boxRef = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const check = () => setScrolls(box.scrollWidth > box.clientWidth + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={boxRef}
      className="relative overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color-mix(in_srgb,var(--accent)_45%,transparent)]"
      {...(scrolls ? { tabIndex: 0, role: 'region', 'aria-label': 'Bảng, cuộn ngang để xem thêm cột' } : {})}
    >
      <table className="w-full border-collapse text-left text-[13.5px]" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

/**
 * #38: cả dòng bấm được để mở chi tiết — dùng: <tr {...rowLink(() => navigate(url))}>. Bấm vào nút / link / ô nhập / menu
 * bên trong dòng thì vẫn chạy việc riêng của nó. Bàn phím vẫn dùng link chính trong dòng.
 */
export function rowLink(go: () => void) {
  return {
    onClick: (e: { target: EventTarget }) => {
      if ((e.target as HTMLElement).closest('a, button, input, select, textarea, label, [role="menuitem"], [role="menu"]')) return;
      go();
    },
    className: 'group cursor-pointer hover:bg-[var(--bg-subtle)]',
  };
}

/**
 * #38: tiêu đề cột bấm để sắp xếp. sort dạng "field" (tăng) / "-field" (giảm); bấm lần nữa đảo chiều.
 */
export function SortTh({ field, sort, onSort, children, className }: {
  field: string;
  sort: string;
  onSort: (next: string) => void;
  children: ReactNode;
  className?: string;
}) {
  const active = sort === field || sort === `-${field}`;
  const desc = sort === `-${field}`;
  return (
    <Th className={className} aria-sort={active ? (desc ? 'descending' : 'ascending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(active && !desc ? `-${field}` : field)}
        className={cn('inline-flex items-center gap-1 uppercase hover:text-[var(--text-primary)]', active && 'text-[var(--text-primary)]')}
      >
        {children}
        <span aria-hidden className="text-[12px]">{active ? (desc ? '▼' : '▲') : '↕'}</span>
      </button>
    </Th>
  );
}

export function Th({ className, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        'whitespace-nowrap border-b border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 text-[11.5px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)] first:pl-5 last:pr-5',
        className,
      )}
      {...rest}
    />
  );
}

export function Td({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        'border-b border-[var(--border)] px-4 py-3 align-middle text-[var(--text-primary)] first:pl-5 last:pr-5',
        className,
      )}
      {...rest}
    />
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-[var(--border)]">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-5 py-3.5">
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className={cn('h-3 rounded-full', c === 0 ? 'w-16' : 'flex-1')} />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Pagination */

export interface PaginationProps {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
  unit?: string;
  /** Dòng tổng của bảng (vd. "Tổng giá trị …"), ghép chung một hàng với phân trang thay vì một thanh riêng. */
  summary?: ReactNode;
}

export function Pagination({ page, pageCount, total, pageSize, onChange, unit = 'bản ghi', summary }: PaginationProps) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  const pages: (number | '…')[] = [];
  for (let p = 1; p <= pageCount; p += 1) {
    if (p === 1 || p === pageCount || Math.abs(p - page) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
      <p className="text-[12.5px] text-[var(--text-muted)]">
        Hiển thị <span className="font-mono font-semibold text-[var(--text-primary)]">{from}–{to}</span> trên{' '}
        <span className="font-mono font-semibold text-[var(--text-primary)]">{total}</span> {unit}
        {summary ? <span className="text-[var(--text-secondary)]"><span aria-hidden className="mx-2 text-[var(--text-muted)]">·</span>{summary}</span> : null}
      </p>
      {pageCount > 1 ? (
        <nav aria-label="Phân trang" className="flex items-center gap-1">
          <PageButton disabled={page <= 1} onClick={() => onChange(page - 1)} label="Trang trước">
            <ChevronLeft size={15} />
          </PageButton>
          {pages.map((p, i) =>
            p === '…' ? (
              <span key={`gap-${i}`} className="px-1 text-[12px] text-[var(--text-muted)]">
                …
              </span>
            ) : (
              <PageButton key={p} active={p === page} onClick={() => onChange(p)} label={`Trang ${p}`}>
                {p}
              </PageButton>
            ),
          )}
          <PageButton disabled={page >= pageCount} onClick={() => onChange(page + 1)} label="Trang sau">
            <ChevronRight size={15} />
          </PageButton>
        </nav>
      ) : null}
    </div>
  );
}

function PageButton({
  children,
  active,
  disabled,
  onClick,
  label,
}: {
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'grid h-8 min-w-8 place-items-center rounded-[9px] px-2 font-mono text-[12.5px] font-semibold transition-colors disabled:opacity-40',
        active
          ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
      )}
    >
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------- Tabs */

export interface TabItem<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  /** Vạch ngăn nhỏ trước tab này để tách nhóm (VD nhóm quầy / nhóm kho). */
  gapBefore?: boolean;
}

export function PageTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <Fragment key={item.value}>
          {item.gapBefore ? <span aria-hidden className="mx-2 my-2.5 w-px shrink-0 bg-[var(--border-strong,var(--border))]" /> : null}
          <button
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              '-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-[14px] font-semibold transition-colors',
              active
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            {/* Dưới 1280 ẩn biểu tượng để đủ chỗ cho chữ (thanh tab không phải cuộn ngang ở 1024). */}
            {item.icon ? <span aria-hidden className="hidden xl:inline-flex">{item.icon}</span> : null}
            {item.label}
          </button>
          </Fragment>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- Detail list */

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_minmax(0,1fr)] gap-3 border-b border-[var(--border)] py-2.5 last:border-b-0 sm:grid-cols-[160px_minmax(0,1fr)]">
      <dt className="text-[13px] text-[var(--text-muted)]">{label}</dt>
      <dd className="min-w-0 break-words text-[14px] text-[var(--text-primary)]">{children}</dd>
    </div>
  );
}

/* ---------------------------------------------------------------- Stat tile */

export function StatTile({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'default' | 'warning' | 'danger' | 'accent';
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-item border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3.5 shadow-[var(--shadow-card)]',
        'before:absolute before:inset-x-0 before:top-0 before:h-[3px]',
        tone === 'warning' && 'before:bg-[var(--warning)]',
        tone === 'danger' && 'before:bg-[var(--danger)]',
        tone === 'accent' && 'before:bg-[var(--accent)]',
        tone === 'default' && 'before:bg-[var(--ember,var(--accent))] before:opacity-70',
      )}
    >
      <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">{label}</p>
      <p
        className={cn(
          'rm-display-num mt-1.5 text-[30px]',
          tone === 'warning' && 'text-[var(--warning)]',
          tone === 'danger' && 'text-[var(--danger)]',
          tone === 'accent' && 'text-[var(--accent)]',
          tone === 'default' && 'text-[var(--text-primary)]',
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">{hint}</p> : null}
    </div>
  );
}
