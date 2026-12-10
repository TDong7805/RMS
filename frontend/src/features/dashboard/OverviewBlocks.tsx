import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'motion/react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Info, Minus } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { CountUp } from '@/components/common/CountUp';
import { EmptyState } from '@/components/common/EmptyState';
import { Segmented } from '@/components/common/Segmented';
import { getCancelledItems } from '@/api/manager-reports';
import { cn } from '@/lib/cn';
import { formatCompactCurrency, formatCurrency, formatNumber, formatPercent, formatQuantity } from '@/lib/format';
import type { DayStat, DishKind, DishStat, HourLoad, InventoryResponse, Kpi, OverviewResponse, PeriodKey, Slice } from '@/types';
import { LineChart } from './LineChart';
import { periodRange } from './period';

/*
 * Các khung Tổng quan Quản lý theo cách thể hiện của bản mẫu v3 (chốt 08/12/2026,
 * docs/ke-hoach/2026-12-08-quan-ly-mau-cham.md): dải số liệu liền, doanh thu theo giờ + dải giờ đông khách,
 * bảng món bán nhiều nhất, thanh doanh thu theo nhóm món + ô thanh toán, kho sắp hết.
 */

/** Câu "so với …" theo kỳ đang xem. */
const COMPARE_LABEL: Record<PeriodKey, string> = {
  today: 'so với hôm qua',
  yesterday: 'so với hôm kia',
  last7: 'so với 7 ngày trước đó',
  last30: 'so với 30 ngày trước đó',
  thisMonth: 'so với cùng kỳ tháng trước',
  lastMonth: 'so với tháng trước nữa',
};

/** Tiêu đề khung gọn kiểu v3: chữ đậm, chữ phụ xám, liên kết bên phải. */
export function BlockHead({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <div className="flex min-w-0 items-baseline gap-2">
        <h2 className="truncate text-[15.5px] font-semibold text-[var(--text-primary)]">{title}</h2>
        {sub ? <span className="truncate text-[12.5px] text-[var(--text-muted)]">{sub}</span> : null}
      </div>
      {action}
    </div>
  );
}

export function HeadLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-[var(--accent)] hover:underline">
      {children} <ArrowRight size={13} aria-hidden />
    </Link>
  );
}

/* ------------------------------------------------------------------ 1. Dải số liệu */

function Change({ change, compare, title }: { change: number | null; compare: string; title?: string }) {
  if (change === null) return <span className="text-[var(--text-muted)]">Kỳ trước chưa có</span>;
  const dir = change > 0.05 ? 'up' : change < -0.05 ? 'down' : 'flat';
  const Icon = dir === 'up' ? ArrowUpRight : dir === 'down' ? ArrowDownRight : Minus;
  return (
    <span className="inline-flex min-w-0 items-center gap-1" title={title}>
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-0.5 font-mono font-semibold tabular-nums',
          dir === 'up' && 'text-[var(--success)]',
          dir === 'down' && 'text-[var(--danger)]',
          dir === 'flat' && 'text-[var(--text-muted)]',
        )}
      >
        <Icon size={13} strokeWidth={2.4} aria-hidden />
        {formatPercent(change)}
      </span>
      <span className="truncate text-[var(--text-muted)]">{compare}</span>
    </span>
  );
}

type DayKey = 'revenue' | 'orders' | 'avgOrder' | 'guests' | 'cancelled';

/** Cột nhỏ 7 ngày dưới con số (ngày cuối tô đậm), nhãn thứ bên dưới. Chỉ để nhìn xu hướng, số chính xác ở chú thích. */
function MiniBars({ days, field, format }: { days: DayStat[]; field: DayKey; format: (n: number) => string }) {
  if (!days?.length) return null;
  const max = Math.max(0, ...days.map((d) => d[field]));
  return (
    <div className="mt-2" aria-hidden>
      <div className="flex h-[22px] items-end gap-[3px]">
        {days.map((d, i) => {
          const last = i === days.length - 1;
          const h = max > 0 ? Math.max(d[field] > 0 ? 12 : 4, (d[field] * 100) / max) : 4;
          return (
            <span
              key={d.date}
              title={`${d.label} ${d.date.slice(8, 10)}/${d.date.slice(5, 7)}: ${format(d[field])}`}
              className={cn('min-w-0 flex-1 rounded-[2px]', last ? 'bg-[var(--chart-line)]' : 'bg-[var(--chart-bar)]')}
              style={{ height: `${h}%` }}
            />
          );
        })}
      </div>
      <div className="mt-0.5 flex gap-[3px]">
        {days.map((d, i) => (
          <span
            key={d.date}
            className={cn(
              'min-w-0 flex-1 text-center font-mono text-[12px] leading-4',
              i === days.length - 1 ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
            )}
          >
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function KpiCell({ label, children, foot, note, bars }: {
  label: string; children: React.ReactNode; foot: React.ReactNode; note?: string; bars?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 bg-[var(--bg-surface)] px-4 py-3.5 sm:px-5">
      <p className="flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)]">
        {label}
        {note ? (
          <span title={note} aria-label={note} className="cursor-help text-[var(--text-muted)]">
            <Info size={13} strokeWidth={1.9} />
          </span>
        ) : null}
      </p>
      <p className="mt-1 truncate font-mono text-[21px] font-semibold leading-tight tabular-nums tracking-[-0.01em] text-[var(--text-primary)] 2xl:text-[25px]">
        {children}
      </p>
      {bars}
      <p className="mt-1.5 truncate text-[12.5px]">{foot}</p>
    </div>
  );
}

export function KpiStrip({ data, period }: { data: OverviewResponse; period: PeriodKey }) {
  // Ô hẹp: chỉ ghi "so kỳ trước", câu đầy đủ ("so với 30 ngày trước đó") để ở chú thích khi rê chuột.
  const cmp = 'so kỳ trước';
  const range = periodRange(period);
  const cancelled = useQuery({
    queryKey: ['quan-ly', 'cancelled', range.from, range.to],
    queryFn: () => getCancelledItems(range),
    staleTime: 60_000,
  });
  const noGuests = data.guestsMissing > 0 && data.guests.value === 0;
  const kpi = (k: Kpi, format: (n: number) => string) => <CountUp value={k.value} format={format} />;

  return (
    <Card className="overflow-hidden">
      <div className="grid min-w-0 grid-cols-2 gap-px bg-[var(--border)] sm:grid-cols-3 xl:grid-cols-5">
        <KpiCell label="Doanh thu" bars={<MiniBars days={data.days} field="revenue" format={formatCurrency} />} foot={<Change change={data.revenue.change} compare={cmp} title={COMPARE_LABEL[period]} />}>
          {kpi(data.revenue, formatCurrency)}
        </KpiCell>
        <KpiCell label="Hóa đơn đã thu" bars={<MiniBars days={data.days} field="orders" format={formatNumber} />} foot={<Change change={data.orders.change} compare={cmp} title={COMPARE_LABEL[period]} />}>
          {kpi(data.orders, formatNumber)}
        </KpiCell>
        <KpiCell label="Bình quân / đơn" bars={<MiniBars days={data.days} field="avgOrder" format={formatCurrency} />} foot={<Change change={data.avgOrder.change} compare={cmp} title={COMPARE_LABEL[period]} />}>
          {kpi(data.avgOrder, formatCurrency)}
        </KpiCell>
        <KpiCell
          label="Khách"
          bars={<MiniBars days={data.days} field="guests" format={formatNumber} />}
          note={data.guestsMissing > 0 ? 'Chỉ đếm đơn có ghi số khách (nhập khi mở bàn hoặc ở trang đơn của thu ngân).' : undefined}
          foot={
            data.guestsMissing > 0 ? (
              <span className="text-[var(--text-secondary)]">
                {formatNumber(data.guestsMissing)}/{formatNumber(data.orders.value)} đơn chưa ghi số khách
              </span>
            ) : (
              <Change change={data.guests.change} compare={cmp} title={COMPARE_LABEL[period]} />
            )
          }
        >
          {noGuests ? <span className="font-sans text-[var(--text-secondary)]">Chưa ghi</span> : kpi(data.guests, formatNumber)}
        </KpiCell>
        <KpiCell
          label="Món bị hủy"
          bars={<MiniBars days={data.days} field="cancelled" format={formatNumber} />}
          foot={
            cancelled.data && cancelled.data.count > 0 ? (
              <Link to="/quan-ly/so-lieu?tab=cancelled" className="text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline">
                trị giá {formatCompactCurrency(cancelled.data.totalAmount)} · xem chi tiết
              </Link>
            ) : (
              <span className="text-[var(--text-muted)]">{cancelled.isLoading ? 'Đang tải…' : 'Không có món nào bị hủy'}</span>
            )
          }
        >
          {cancelled.data ? formatNumber(cancelled.data.count) : '–'}
        </KpiCell>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ 2. Doanh thu theo giờ + dải giờ đông khách */

type LoadMode = 'orders' | 'guests';

function HeatStrip({ hours }: { hours: HourLoad[] }) {
  const [mode, setMode] = useState<LoadMode>('orders');
  const max = Math.max(0, ...hours.map((h) => h[mode]));
  const busiest = hours.find((h) => max > 0 && h[mode] === max);
  return (
    <div className="mt-4 border-t border-[var(--border)] pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px]">
          <span className="font-semibold text-[var(--text-primary)]">Giờ đông khách</span>
          <span className="ml-2 text-[var(--text-muted)]">
            {busiest
              ? `đông nhất ${String(busiest.hour).padStart(2, '0')}:00–${String(busiest.hour + 1).padStart(2, '0')}:00`
              : mode === 'guests' ? 'các đơn chưa ghi số khách' : 'chưa có đơn'}
          </span>
        </p>
        <Segmented<LoadMode>
          ariaLabel="Đếm theo"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'orders', label: 'Số đơn' },
            { value: 'guests', label: 'Số khách' },
          ]}
        />
      </div>
      <ol className="mt-2.5 flex gap-1" aria-label={`Số ${mode === 'orders' ? 'đơn' : 'khách'} theo giờ`}>
        {hours.map((h) => {
          const v = h[mode];
          const ratio = max > 0 ? v / max : 0;
          return (
            <li key={h.hour} className="min-w-0 flex-1 text-center">
              <span
                title={`${String(h.hour).padStart(2, '0')}:00 · ${formatNumber(h.orders)} đơn · ${formatNumber(h.guests)} khách`}
                className={cn(
                  'grid h-9 place-items-center rounded-[4px] font-mono text-[12.5px] font-semibold tabular-nums',
                  v === 0 && 'border border-dashed border-[var(--border-strong)] text-transparent',
                  v > 0 && ratio > 0.55 ? 'text-[var(--accent-contrast)]' : 'text-[var(--text-primary)]',
                )}
                style={v > 0 ? { background: `color-mix(in srgb, var(--chart-line) ${Math.round(14 + ratio * 80)}%, var(--bg-surface))` } : undefined}
              >
                {v > 0 ? formatNumber(v) : '·'}
              </span>
              <span className="mt-1 block font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {h.hour % 2 === 0 ? `${h.hour}h` : ' '}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const hourText = (label: string) => (/^\d{2}:00$/.test(label) ? `${Number(label.slice(0, 2))}h` : label);

export function RevenueBlock({ data, period, comparing }: { data: OverviewResponse; period: PeriodKey; comparing: boolean }) {
  const reduce = useReducedMotion();
  const byHour = period === 'today' || period === 'yesterday';
  // Hôm nay: đường dừng ở giờ hiện tại (không vẽ các giờ chưa tới về 0), ghi nhãn số của giờ đó.
  const nowIndex = useMemo(() => {
    if (period !== 'today') return undefined;
    const hour = new Date().getHours();
    let idx = -1;
    data.series.forEach((p, i) => { if (Number(p.label.slice(0, 2)) <= hour) idx = i; });
    return idx;
  }, [data.series, period]);
  const peakIndex = data.series.reduce((best, p, i, arr) => (p.current > arr[best].current ? i : best), 0);
  const markIndex = nowIndex !== undefined && nowIndex >= 0 ? nowIndex : peakIndex;
  const markPoint = data.series[markIndex];
  const marker = markPoint && markPoint.current > 0
    ? { index: markIndex, text: `${hourText(markPoint.label)} · ${formatCompactCurrency(markPoint.current)}` }
    : null;

  return (
    <Card padded className="flex min-w-0 flex-col">
      <BlockHead
        title={byHour ? 'Doanh thu theo giờ' : 'Doanh thu theo ngày'}
        action={
          <div className="flex items-center gap-4 text-[12.5px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[2px] w-5 rounded-full bg-[var(--chart-line)]" aria-hidden />
              Kỳ này
            </span>
            {comparing ? (
              <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                <span
                  className="h-[2px] w-5"
                  style={{ backgroundImage: 'repeating-linear-gradient(90deg, var(--chart-line-previous) 0 4px, transparent 4px 7px)' }}
                  aria-hidden
                />
                Kỳ trước
              </span>
            ) : null}
          </div>
        }
      />
      <div className="mt-2 min-h-[248px] min-w-0 flex-1">
        <LineChart
          data={data.series}
          comparing={comparing}
          dense={data.series.length > 8}
          animate={!reduce}
          fill
          lastIndex={nowIndex !== undefined && nowIndex >= 0 ? nowIndex : undefined}
          marker={marker}
        />
      </div>
      <HeatStrip hours={data.peakHours} />
    </Card>
  );
}

/* ------------------------------------------------------------------ 3. Kho sắp hết */

export function StockBlock({ data }: { data: InventoryResponse | undefined }) {
  const need = data ? data.lowStockCount + data.outOfStockCount : 0;
  return (
    <Card padded className="flex min-w-0 flex-col">
      <BlockHead
        title="Kho sắp hết"
        sub={data ? (need > 0 ? `${formatNumber(need)} nguyên liệu` : 'đủ hàng') : undefined}
        action={<HeadLink to="/quan-ly/so-lieu?tab=stock">Xem kho</HeadLink>}
      />
      {!data ? (
        <p className="mt-6 text-center text-[13px] text-[var(--text-muted)]">Đang tải…</p>
      ) : (
        <>
          {data.lowStock.length === 0 ? (
            <p className="mt-4 flex-1 text-[13px] text-[var(--text-muted)]">Nguyên liệu nào cũng còn đủ.</p>
          ) : (
            <ul className="mt-2 flex-1 space-y-2.5">
              {data.lowStock.slice(0, 5).map((item) => {
                const ratio = item.minLevel > 0 ? Math.min(1, item.onHand / item.minLevel) : 0;
                return (
                  <li key={item.id} className="min-w-0">
                    <div className="flex min-w-0 items-baseline justify-between gap-2 text-[13.5px]">
                      <span className="truncate text-[var(--text-primary)]">{item.name}</span>
                      <span className="shrink-0 font-mono text-[12.5px] tabular-nums text-[var(--text-secondary)]">
                        {item.status === 'out' ? <b className="font-semibold text-[var(--danger)]">Hết · </b> : null}
                        {formatQuantity(item.onHand, item.unit)} / {formatQuantity(item.minLevel, item.unit)}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]" role="presentation">
                      <div
                        className={cn('h-full rounded-full', item.status === 'out' ? 'bg-[var(--danger)]' : 'bg-[var(--chart-2)]')}
                        style={{ width: `${Math.max(item.status === 'out' ? 100 : 6, ratio * 100)}%`, opacity: item.status === 'out' ? 0.35 : 1 }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-3 space-y-1 border-t border-[var(--border)] pt-2.5 text-[13px] text-[var(--text-secondary)]">
            <p>
              Phiếu mua chờ nhận hàng: <b className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">{formatNumber(data.pendingReceipts)}</b>
            </p>
            <p>
              Nợ nhà cung cấp:{' '}
              <Link to="/quan-ly/cong-no" className="font-mono font-semibold tabular-nums text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline">
                {formatCompactCurrency(data.supplierDebt)}
              </Link>
            </p>
          </div>
        </>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ 4. Món bán nhiều nhất (bảng) */

type DishTab = 'best' | 'slow';
type DishScope = 'food' | 'drink' | 'all';

const inScope = (d: DishStat, scope: DishScope) => scope === 'all' || d.kind === (scope as DishKind);

function rankDishes(dishes: DishStat[], scope: DishScope) {
  const list = dishes.filter((d) => inScope(d, scope));
  const best = list
    .filter((d) => d.quantity > 0)
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 5);
  const bestIds = new Set(best.map((d) => d.id));
  // Bán chậm: món đang bán có số phần thấp nhất (kể cả chưa bán được phần nào), không trùng nhóm bán chạy.
  const slow = list
    .filter((d) => d.selling && !bestIds.has(d.id))
    .sort((a, b) => a.quantity - b.quantity || a.name.localeCompare(b.name, 'vi'))
    .slice(0, 5);
  return { best, slow };
}

/** Cột "so kỳ trước": chênh số phần (thay cho khung "Món đang lên / xuống" cũ). */
function QtyDiff({ dish }: { dish: DishStat }) {
  if (dish.prevQuantity === 0 && dish.quantity > 0) return <span className="text-[var(--success)]">mới bán</span>;
  const diff = dish.quantity - dish.prevQuantity;
  if (diff === 0) return <span className="text-[var(--text-muted)]">như cũ</span>;
  return (
    <span className={cn('font-mono font-semibold tabular-nums', diff > 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]')}>
      {diff > 0 ? '+' : '−'}{formatNumber(Math.abs(diff))}
    </span>
  );
}

export function DishTable({ dishes }: { dishes: DishStat[] }) {
  const [tab, setTab] = useState<DishTab>('best');
  const [scope, setScope] = useState<DishScope>('food');
  const { best, slow } = useMemo(() => rankDishes(dishes, scope), [dishes, scope]);
  const rows = tab === 'best' ? best : slow;

  return (
    <Card padded className="flex min-w-0 flex-col">
      <BlockHead title={tab === 'best' ? 'Món bán nhiều nhất' : 'Món bán ít nhất'} action={<HeadLink to="/quan-ly/mon-an">Cả thực đơn</HeadLink>} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented<DishTab>
          ariaLabel="Bán nhiều hay bán ít"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'best', label: 'Bán chạy' },
            { value: 'slow', label: 'Bán chậm' },
          ]}
        />
        <Segmented<DishScope>
          ariaLabel="Loại món"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'food', label: 'Món ăn' },
            { value: 'drink', label: 'Đồ uống' },
            { value: 'all', label: 'Tất cả' },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <p className="mt-6 text-center text-[13px] text-[var(--text-muted)]">
          {tab === 'best' ? 'Chưa bán được món nào thuộc loại này trong kỳ.' : 'Không có món nào để xếp.'}
        </p>
      ) : (
        <table className="mt-3 w-full table-fixed text-[13.5px]">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-[12px] text-[var(--text-muted)]">
              <th className="w-8 pb-1.5 font-medium" aria-label="Hạng" />
              <th className="pb-1.5 font-medium">Món</th>
              <th className="w-14 pb-1.5 text-right font-medium">Phần</th>
              <th className="w-[92px] pb-1.5 text-right font-medium">Doanh thu</th>
              <th className="w-[84px] pb-1.5 text-right font-medium">So kỳ trước</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {rows.map((d, i) => (
              <tr key={d.id}>
                <td className="py-2.5">
                  <span
                    className={cn(
                      'grid h-6 w-6 place-items-center rounded-[4px] font-mono text-[12px] font-semibold tabular-nums',
                      tab === 'best' && i === 0 ? 'bg-[var(--accent)] text-[var(--accent-contrast)]' : 'bg-[var(--accent-soft)] text-[var(--accent)]',
                    )}
                  >
                    {i + 1}
                  </span>
                </td>
                <td className="truncate py-2.5 pr-2 text-[var(--text-primary)]" title={d.name}>{d.name}</td>
                <td className="py-2.5 text-right font-mono tabular-nums text-[var(--text-primary)]">
                  {d.quantity === 0 ? <span className="font-sans text-[12.5px] font-semibold text-[var(--danger)]">chưa bán</span> : formatNumber(d.quantity)}
                </td>
                <td className="py-2.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">{formatCompactCurrency(d.revenue)}</td>
                <td className="py-2.5 text-right text-[12.5px]"><QtyDiff dish={d} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ 5. Doanh thu theo nhóm món + Thanh toán */

/** Tối đa 4 nhóm lớn nhất, còn lại gộp thành "Còn lại". */
function topSlices(slices: Slice[], keep = 4): Slice[] {
  const sorted = [...slices].filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  if (sorted.length <= keep + 1) return sorted;
  const rest = sorted.slice(keep).reduce((sum, s) => sum + s.value, 0);
  return [...sorted.slice(0, keep), { key: 'other', label: 'Còn lại', value: rest }];
}

const PAY_TONE = [
  'bg-[var(--accent-soft)] text-[var(--accent)]',
  'bg-[var(--warning-soft)] text-[var(--warning)]',
  'bg-[var(--success-soft)] text-[var(--success)]',
  'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
];

export function CategoryBlock({ data }: { data: OverviewResponse }) {
  const cats = useMemo(() => topSlices(data.byCategory), [data.byCategory]);
  const pays = useMemo(() => [...data.byPayment].filter((s) => s.value > 0).sort((a, b) => b.value - a.value).slice(0, 4), [data.byPayment]);
  const total = cats.reduce((s, c) => s + c.value, 0);
  const payTotal = pays.reduce((s, c) => s + c.value, 0);
  const max = Math.max(0, ...cats.map((c) => c.value));

  return (
    <Card padded className="flex min-w-0 flex-col">
      <BlockHead title="Doanh thu theo nhóm món" />
      {total <= 0 ? (
        <p className="mt-6 text-center text-[13px] text-[var(--text-muted)]">Chưa có số liệu để chia.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {cats.map((c) => (
            <li key={c.key} className="grid min-w-0 grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto_2.75rem] items-center gap-3 text-[13.5px]">
              <span className="truncate text-[var(--text-primary)]" title={c.label}>{c.label}</span>
              <span className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]" role="presentation">
                <span
                  className={cn('block h-full rounded-full', c.key === 'other' ? 'bg-[var(--chart-4)]' : 'bg-[var(--chart-line)]')}
                  style={{ width: `${Math.max(3, (c.value * 100) / max)}%` }}
                />
              </span>
              <span className="text-right font-mono text-[12.5px] tabular-nums text-[var(--text-secondary)]">{formatNumber(c.value)}</span>
              <span className="text-right font-mono font-semibold tabular-nums text-[var(--text-primary)]">{Math.round((c.value * 100) / total)}%</span>
            </li>
          ))}
        </ul>
      )}
      {payTotal > 0 ? (
        <div className="mt-auto pt-5">
          <p className="text-[14px] font-semibold text-[var(--text-primary)]">Thanh toán</p>
          <div className={cn('mt-2 grid gap-2', pays.length > 2 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2')}>
            {pays.map((p, i) => (
              <div key={p.key} className={cn('min-w-0 rounded-item px-3 py-2.5', PAY_TONE[i % PAY_TONE.length])}>
                <p className="truncate font-mono text-[16px] font-semibold tabular-nums">{formatNumber(p.value)}</p>
                {/* Dòng nhãn dùng chữ phụ (đủ tương phản trên nền nhạt); chữ cuối dính với % nên % không rớt xuống dòng một mình. */}
                <p className="text-[12px] leading-4 text-[var(--text-secondary)]">
                  {p.label.split(' ').slice(0, -1).join(' ')}{p.label.includes(' ') ? ' ' : ''}
                  <span className="whitespace-nowrap">{p.label.split(' ').slice(-1)[0]} · {Math.round((p.value * 100) / payTotal)}%</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

export function NoSalesState() {
  return (
    <EmptyState
      title="Kỳ này chưa có hóa đơn nào được thanh toán"
      description="Số liệu sẽ hiện khi thu ngân thanh toán hóa đơn. Thử chọn khoảng thời gian khác ở góc trên."
    />
  );
}
