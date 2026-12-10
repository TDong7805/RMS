import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlarmClock, CircleCheck, ClipboardCheck, ClipboardList, ClipboardX, PackageMinus, PackagePlus, Truck } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError } from '@/components/common/EmptyState';
import { SearchInput, SelectInput, TextInput } from '@/components/common/Form';
import { DataTable, PageHeader, PageTabs, Pagination, TableSkeleton, Td, Th, Toolbar } from '@/components/common/PageParts';
import { BlockHead, HeadLink, KpiCell } from '@/features/dashboard/OverviewBlocks';
import { Segmented } from '@/components/common/Segmented';
import { Skeleton } from '@/components/common/Skeleton';
import { WAREHOUSE_PAGE_SIZE } from '@/api/warehouse-ingredients';
import { useStockSummary, useWarehouseDashboard } from '@/features/warehouse/queries';
import { formatQty, INGREDIENT_GROUP_KEYS, INGREDIENT_GROUPS, RECEIVE_STATUS } from '@/features/warehouse/labels';
import { dateKeyOffset, StockLevelBadge } from '@/features/warehouse/parts';
import { useDebounced } from '@/hooks/use-debounced';
import { cn } from '@/lib/cn';
import { formatCompactCurrency, formatCurrency } from '@/lib/format';
import { formatDateOnly } from '@/lib/labels';
import type { IngredientGroup, WarehouseDashboard, WarehousePeriod, WarehouseRange } from '@/types';

type Tab = 'overview' | 'summary';
const dayDiff = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);

/** Số lượng có dấu trừ chuẩn "−" (cùng kiểu với cột Xuất / Điều chỉnh). */
const signedQty = (n: number) => (n < 0 ? `−${formatQty(-n)}` : formatQty(n));

type MergedLoss = { ingredientId: string; name: string; unit: string; qty: number; value: number; sources: string };
function mergeLosses(rows: WarehouseDashboard['losses']): MergedLoss[] {
  const map = new Map<string, MergedLoss>();
  for (const l of rows) {
    const label = l.source === 'waste' ? 'Xuất hủy' : 'Kiểm kê';
    const cur = map.get(l.ingredientId);
    if (cur) {
      cur.qty += l.qty;
      cur.value += l.value;
      if (!cur.sources.includes(label)) cur.sources += ` + ${label.toLowerCase()}`;
    } else map.set(l.ingredientId, { ingredientId: l.ingredientId, name: l.name, unit: l.unit, qty: l.qty, value: l.value, sources: label });
  }
  return [...map.values()].sort((a, b) => b.value - a.value);
}

/** UC-KHO-01: Tổng quan kho — trang đầu tiên của khu Kho. */
export function WarehouseDashboardPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');
  const [range, setRange] = useState<WarehouseRange>({ period: 'last7', from: '', to: '' });
  const [customFrom, setCustomFrom] = useState(dateKeyOffset(-29));
  const [customTo, setCustomTo] = useState(dateKeyOffset(0));
  const [rangeError, setRangeError] = useState('');

  const choosePeriod = (period: WarehousePeriod) => {
    setRangeError('');
    if (period !== 'custom') setRange({ period, from: '', to: '' });
    else setRange((r) => ({ ...r, period: 'custom', from: customFrom, to: customTo }));
  };
  const applyCustom = () => {
    if (customFrom > customTo) return setRangeError('Khoảng thời gian không hợp lệ');
    if (dayDiff(customFrom, customTo) >= 366) return setRangeError('Chỉ xem tối đa 366 ngày');
    setRangeError('');
    setRange({ period: 'custom', from: customFrom, to: customTo });
  };

  return (
    <AppShell meta={{ label: 'Tổng quan' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Tổng quan kho"
          description="Tình hình kho hiện tại và nhập – xuất – hao hụt trong kỳ."
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" leadingIcon={<ClipboardList size={15} />} onClick={() => navigate('/kho/phieu-mua/them')}>Tạo phiếu mua</Button>
              <Button variant="outline" leadingIcon={<PackagePlus size={15} />} onClick={() => navigate('/kho/nhap-kho')}>Nhập kho</Button>
              <Button variant="outline" leadingIcon={<PackageMinus size={15} />} onClick={() => navigate('/kho/xuat-kho/them')}>Xuất kho</Button>
              <Button variant="outline" leadingIcon={<ClipboardCheck size={15} />} onClick={() => navigate('/kho/kiem-ke')}>Kiểm kê</Button>
            </div>
          }
        />
        {/* Tab và kỳ thống kê chung một hàng (kỳ áp cho cả hai tab), như Tổng quan Quản lý để kỳ ở góc phải. */}
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-[var(--border)] [&>[role=tablist]]:border-b-0">
          <PageTabs<Tab> ariaLabel="Tổng quan kho" value={tab} onChange={setTab} items={[{ value: 'overview', label: 'Tổng quan' }, { value: 'summary', label: 'Nhập – xuất – tồn' }]} />
          <div className="pb-2">
            <Segmented<WarehousePeriod>
              ariaLabel="Kỳ thống kê"
              value={range.period}
              onChange={choosePeriod}
              options={[
                { value: 'today', label: 'Hôm nay' },
                { value: 'last7', label: '7 ngày qua' },
                { value: 'thisMonth', label: 'Tháng này' },
                { value: 'custom', label: 'Tùy chọn' },
              ]}
            />
          </div>
        </div>
        {range.period === 'custom' || rangeError ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {range.period === 'custom' ? (
              <>
                <TextInput type="date" aria-label="Từ ngày" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="w-[150px]" />
                <span className="text-[var(--text-muted)]">–</span>
                <TextInput type="date" aria-label="Đến ngày" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="w-[150px]" />
                <Button size="sm" onClick={applyCustom}>Áp dụng</Button>
              </>
            ) : null}
            {rangeError ? <span role="alert" className="w-full text-right text-[12.5px] text-[var(--danger)]">{rangeError}</span> : null}
          </div>
        ) : null}
        {tab === 'overview' ? <Overview range={range} /> : <Summary range={range} />}
      </div>
    </AppShell>
  );
}

function Overview({ range }: { range: WarehouseRange }) {
  const q = useWarehouseDashboard(range);
  if (q.isError) return <BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  if (!q.data) {
    return (
      <div className="space-y-4 sm:space-y-5" aria-busy>
        <Skeleton className="h-[220px] rounded-card" />
        <div className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Skeleton className="h-[340px] rounded-card" />
          <Skeleton className="h-[340px] rounded-card" />
        </div>
      </div>
    );
  }
  return <OverviewBody d={q.data} fetching={q.isFetching} periodLabel={periodText(range)} />;
}

const ddmm = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;
/** Tên kỳ đang xem, ghi ở nhãn hàng "Trong kỳ" của dải số liệu. */
function periodText(range: WarehouseRange) {
  if (range.period === 'today') return 'hôm nay';
  if (range.period === 'last7') return '7 ngày qua';
  if (range.period === 'thisMonth') return 'tháng này';
  return range.from && range.to ? `${ddmm(range.from)} – ${ddmm(range.to)}` : 'tùy chọn';
}

/**
 * Bố cục theo Tổng quan Quản lý (chủ dự án duyệt 09/12/2026): dải số liệu liền → biểu đồ + Cần xem →
 * bảng cần nhập + (phiếu mua chờ nhận, hao hụt). Từ 1280px chia lưới 12 cột (8|4 rồi 7|5).
 * Dưới 1280px xếp theo việc cần làm trước: Cần xem → bảng cần nhập → phiếu mua + hao hụt (2 cột) → biểu đồ.
 */
function OverviewBody({ d, fetching, periodLabel }: { d: WarehouseDashboard; fetching: boolean; periodLabel: string }) {
  const navigate = useNavigate();
  // Tick chọn nhiều nguyên liệu cần nhập → một nút "Tạo phiếu mua" (form gợi ý nhà cung cấp bán được nhiều nhất).
  const [picked, setPicked] = useState<string[]>([]);
  const restockIds = d.needRestock.map((r) => r.id);
  const pickedNow = picked.filter((id) => restockIds.includes(id));
  const allPicked = restockIds.length > 0 && pickedNow.length === restockIds.length;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <div className={cn('min-w-0 space-y-4 transition-opacity duration-200 sm:space-y-5', fetching && 'opacity-60')} aria-busy={fetching}>
      <KpiBand d={d} periodLabel={periodLabel} />

      <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-12">
        <Card padded className="order-4 flex min-w-0 flex-col xl:order-none xl:col-span-8">
          <BlockHead title="Giá trị nhập và xuất theo ngày" />
          <div className="mt-3 min-h-[260px] w-full min-w-0 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.series} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} barGap={2}>
                <CartesianGrid strokeDasharray="3 4" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={12} tick={{ fill: 'var(--text-muted)', fontSize: 12, fontFamily: 'Inter Variable, Inter, sans-serif' }} />
                <YAxis tickLine={false} axisLine={false} width={58} tickFormatter={(v: number) => formatCompactCurrency(v)} tick={{ fill: 'var(--text-muted)', fontSize: 12, fontFamily: 'Inter Variable, Inter, sans-serif' }} />
                <Tooltip
                  cursor={{ fill: 'var(--bg-subtle)' }}
                  formatter={(value: number, name: string) => [formatCurrency(value), name]}
                  contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 12.5 }}
                />
                {/* Chữ chú giải màu chữ phụ (màu cột chỉ ở chấm tròn) cho đủ tương phản. */}
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12.5 }} formatter={(value: string) => <span className="text-[var(--text-secondary)]">{value}</span>} />
                {/* Xuất dùng chàm nhạt (không mang nghĩa cảnh báo), Nhập chàm đậm. */}
                <Bar dataKey="inValue" name="Nhập" fill="var(--chart-line)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="outValue" name="Xuất" fill="var(--chart-4)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <div className="order-1 min-w-0 xl:order-none xl:col-span-4">
          <WarehouseAttention d={d} />
        </div>

        <Card className="order-2 flex min-w-0 flex-col overflow-hidden xl:order-none xl:col-span-7">
          <div className="px-5 pb-2 pt-4">
            <BlockHead
              title="Nguyên liệu cần nhập"
              sub={d.needRestock.length ? `${d.lowCount} sắp hết · ${d.outCount} hết hàng` : undefined}
              action={
                <div className="flex items-center gap-3">
                  <HeadLink to="/kho/nguyen-lieu?stock=low">Xem tất cả</HeadLink>
                  {/* Khác nút "Tạo phiếu mua" đầu trang (phiếu trống): nút này đặt mua đúng các món đã chọn. Chưa chọn thì để dạng viền. */}
                  <Button
                    size="sm"
                    variant={pickedNow.length ? 'primary' : 'outline'}
                    leadingIcon={<ClipboardList size={14} />}
                    disabled={pickedNow.length === 0}
                    onClick={() => navigate(`/kho/phieu-mua/them?nl=${pickedNow.join(',')}`)}
                  >
                    Đặt mua các món đã chọn{pickedNow.length ? ` (${pickedNow.length})` : ''}
                  </Button>
                </div>
              }
            />
          </div>
          {d.needRestock.length === 0 ? (
            <p className="px-5 pb-5 text-[13px] text-[var(--text-muted)]">Không có nguyên liệu nào sắp hết.</p>
          ) : (
            <>
              <p className="px-5 pb-2 text-[12.5px] text-[var(--text-muted)]">Chọn các nguyên liệu muốn mua rồi bấm “Đặt mua các món đã chọn”.</p>
              <DataTable minWidth={460}>
                <thead>
                  <tr>
                    <Th className="w-12">
                      <label className="-m-2 grid h-8 w-8 cursor-pointer place-items-center">
                        <input
                          type="checkbox"
                          aria-label="Chọn tất cả nguyên liệu cần nhập"
                          checked={allPicked}
                          onChange={() => setPicked(allPicked ? [] : restockIds)}
                          className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
                        />
                      </label>
                    </Th>
                    <Th>Nguyên liệu</Th>
                    <Th className="text-right">Tồn</Th>
                    <Th className="text-right">Tối thiểu</Th>
                    <Th>Tình trạng</Th>
                  </tr>
                </thead>
                <tbody>
                  {d.needRestock.map((r) => (
                    <tr key={r.id} className={pickedNow.includes(r.id) ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-subtle)]'}>
                      <Td>
                        <label className="-m-2 grid h-8 w-8 cursor-pointer place-items-center">
                          <input type="checkbox" aria-label={`Chọn ${r.name}`} checked={pickedNow.includes(r.id)} onChange={() => toggle(r.id)} className="h-4 w-4 cursor-pointer accent-[var(--accent)]" />
                        </label>
                      </Td>
                      {/* Tên + mã một dòng cho bảng gọn. */}
                      <Td>
                        <Link to={`/kho/nguyen-lieu/${r.id}`} className="font-semibold hover:text-[var(--accent)]">{r.name}</Link>
                        <span className="ml-2 font-mono text-[12px] text-[var(--text-muted)]">{r.code}</span>
                      </Td>
                      <Td className="whitespace-nowrap text-right font-mono">{formatQty(r.onHand, r.unit)}</Td>
                      <Td className="whitespace-nowrap text-right font-mono text-[var(--text-secondary)]">{formatQty(r.minLevel, r.unit)}</Td>
                      <Td><StockLevelBadge level={r.level} /></Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </>
          )}
        </Card>
        {/* Dưới 1280px: phiếu mua + hao hụt cạnh nhau (từ 768px). Từ 1280px: xếp dọc, hao hụt giãn cho bằng bảng bên trái. */}
        <div className="order-3 grid min-w-0 grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:order-none xl:col-span-5 xl:flex xl:flex-col xl:[&>*:last-child]:flex-1">
          <PendingPurchases d={d} />
          <LossBlock d={d} />
        </div>
      </div>
    </div>
  );
}

/** Cột nhỏ theo ngày dưới con số (ngày cuối tô đậm), giống dải số liệu Quản lý. Lấy tối đa 7 ngày cuối của biểu đồ. */
function SeriesBars({ series, field, tone }: { series: WarehouseDashboard['series']; field: 'inValue' | 'outValue'; tone: 'in' | 'out' }) {
  const days = series.slice(-7);
  if (days.length < 2) return null;
  const max = Math.max(0, ...days.map((p) => p[field]));
  return (
    <div className="mt-2" aria-hidden>
      <div className="flex h-[22px] items-end gap-[3px]">
        {days.map((p, i) => {
          const last = i === days.length - 1;
          const h = max > 0 ? Math.max(p[field] > 0 ? 12 : 4, (p[field] * 100) / max) : 4;
          return (
            <span
              key={p.label}
              title={`${p.label}: ${formatCurrency(p[field])}`}
              className={cn('min-w-0 flex-1 rounded-[2px]', last ? (tone === 'in' ? 'bg-[var(--chart-line)]' : 'bg-[var(--chart-4)]') : 'bg-[var(--chart-bar)]')}
              style={{ height: `${h}%` }}
            />
          );
        })}
      </div>
      <div className="mt-0.5 flex gap-[3px]">
        {days.map((p, i) => (
          <span key={p.label} className={cn('min-w-0 flex-1 truncate text-center font-mono text-[12px] leading-4', i === days.length - 1 ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-muted)]')}>
            {p.label.slice(0, 2)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Nhãn hàng của dải số liệu (chữ thường, không in hoa giãn chữ). */
function BandRow({ children }: { children: React.ReactNode }) {
  return <p className="bg-[var(--bg-subtle)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--text-secondary)] sm:px-5">{children}</p>;
}

/**
 * Dải số liệu liền một khung, 2 hàng có nhãn (chủ dự án chọn 09/12/2026): "Hiện tại" (4 ô) và "Trong kỳ · <kỳ>" (3 ô).
 * Công nợ và hao hụt để màu chữ thường; chỉ việc cần làm (hết hàng, phiếu trễ) mới tô màu.
 */
function KpiBand({ d, periodLabel }: { d: WarehouseDashboard; periodLabel: string }) {
  const linkCell = 'block min-w-0 bg-[var(--bg-surface)] transition-colors hover:bg-[var(--bg-hover)] [&>div]:bg-transparent';
  return (
    <Card className="overflow-hidden">
      <BandRow>Hiện tại</BandRow>
      <div className="grid min-w-0 grid-cols-2 gap-px border-t border-[var(--border)] bg-[var(--border)] xl:grid-cols-4">
        <KpiCell label="Giá trị tồn kho" foot={<span className="text-[var(--text-muted)]">Tính theo giá vốn</span>}>
          {formatCurrency(d.stockValue)}
        </KpiCell>
        <KpiCell label="Nguyên liệu cần nhập" foot={<span className="text-[var(--text-muted)]">Dưới mức tối thiểu</span>}>
          <span className="inline-flex items-baseline gap-4">
            <Link to="/kho/nguyen-lieu?stock=low" className="text-[var(--warning)] hover:underline">{d.lowCount}<span className="ml-1 font-sans text-[12.5px] font-medium">sắp hết</span></Link>
            <Link to="/kho/nguyen-lieu?stock=out" className="text-[var(--danger)] hover:underline">{d.outCount}<span className="ml-1 font-sans text-[12.5px] font-medium">hết hàng</span></Link>
          </span>
        </KpiCell>
        <Link to="/kho/phieu-mua?status=waiting" className={linkCell}>
          <KpiCell
            label="Phiếu mua đang chờ nhận"
            foot={d.latePurchaseCount ? <span className="font-medium text-[var(--danger)]">{d.latePurchaseCount} phiếu trễ hạn</span> : <span className="text-[var(--text-muted)]">Không có phiếu trễ hạn</span>}
          >
            {d.pendingPurchaseCount}
          </KpiCell>
        </Link>
        <Link to="/kho/cong-no" className={linkCell}>
          <KpiCell label="Công nợ phải trả" foot={<span className="text-[var(--text-muted)]">Bấm để xem công nợ</span>}>
            {formatCurrency(d.debt)}
          </KpiCell>
        </Link>
      </div>
      <div className="border-t border-[var(--border)]">
        <BandRow>Trong kỳ · {periodLabel}</BandRow>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-px border-t border-[var(--border)] bg-[var(--border)] sm:grid-cols-3">
        <KpiCell label="Tổng tiền nhập" bars={<SeriesBars series={d.series} field="inValue" tone="in" />} foot={<span className="text-[var(--text-muted)]" title="Theo phiếu mua và nhập không phiếu">Phiếu mua + nhập không phiếu</span>}>
          {formatCurrency(d.purchaseTotal)}
        </KpiCell>
        <KpiCell label="Tổng giá trị xuất" bars={<SeriesBars series={d.series} field="outValue" tone="out" />} foot={<span className="text-[var(--text-muted)]">Theo giá vốn lúc xuất</span>}>
          {formatCurrency(d.issueValue)}
        </KpiCell>
        <KpiCell label="Giá trị hao hụt" foot={<span className="text-[var(--text-muted)]">Xuất hủy + kiểm kê giảm</span>}>
          {formatCurrency(d.lossValue)}
        </KpiCell>
      </div>
    </Card>
  );
}

interface AttentionItem { key: string; icon: React.ReactNode; title: string; sub: string; value: number; to: string; urgent?: boolean }

/** "Cần xem" của kho, cùng kiểu với Tổng quan Quản lý. Mục bằng 0 thì ẩn. */
function WarehouseAttention({ d }: { d: WarehouseDashboard }) {
  const today = dateKeyOffset(0);
  const late = d.pendingPurchases.filter((p) => p.due === 'late');
  const dueToday = d.pendingPurchases.filter((p) => p.due !== 'late' && p.expectedDate?.slice(0, 10) === today);
  const rejected = d.stocktakes.filter((s) => s.status === 'rejected');
  const pending = d.stocktakes.filter((s) => s.status === 'pending');
  const poSub = (list: typeof late) => list.slice(0, 2).map((p) => `${p.code} · ${p.supplierName}`).join(', ') + (list.length > 2 ? '…' : '');
  const items: AttentionItem[] = [];
  if (d.latePurchaseCount > 0) {
    items.push({ key: 'late', icon: <AlarmClock size={16} strokeWidth={1.9} />, title: 'Phiếu mua trễ hạn', sub: late.length ? poSub(late) : 'quá ngày dự kiến nhận', value: d.latePurchaseCount, to: '/kho/phieu-mua?status=late', urgent: true });
  }
  if (rejected.length > 0) {
    items.push({
      key: 'rejected',
      icon: <ClipboardX size={16} strokeWidth={1.9} />,
      title: 'Kiểm kê bị từ chối',
      sub: rejected.length === 1 ? `${rejected[0].code}: ${rejected[0].rejectReason || 'cần đếm lại'}` : rejected.map((s) => s.code).join(', '),
      value: rejected.length,
      to: rejected.length === 1 ? `/kho/kiem-ke/${rejected[0].id}` : '/kho/kiem-ke',
      urgent: true,
    });
  }
  if (dueToday.length > 0) {
    items.push({ key: 'today', icon: <Truck size={16} strokeWidth={1.9} />, title: 'Hàng dự kiến về hôm nay', sub: poSub(dueToday), value: dueToday.length, to: dueToday.length === 1 ? `/kho/phieu-mua/${dueToday[0].id}` : '/kho/phieu-mua?status=due_today' });
  }
  if (pending.length > 0) {
    items.push({
      key: 'pending',
      icon: <ClipboardCheck size={16} strokeWidth={1.9} />,
      title: 'Kiểm kê chờ quản lý duyệt',
      sub: pending.map((s) => s.code).join(', '),
      value: pending.length,
      to: pending.length === 1 ? `/kho/kiem-ke/${pending[0].id}` : '/kho/kiem-ke',
    });
  }
  return (
    <Card padded className="min-w-0">
      <BlockHead title="Cần xem" sub={items.length ? `${items.length} việc` : undefined} />
      {items.length === 0 ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)]">
          <CircleCheck size={15} strokeWidth={1.9} className="text-[var(--success)]" aria-hidden />
          Kho chưa có việc gì cần xem.
        </p>
      ) : (
        <ul className="mt-2 space-y-0.5">
          {items.map((i) => (
            <li key={i.key}>
              <Link to={i.to} className="-mx-2 flex min-w-0 items-center gap-3 rounded-item px-2 py-2 transition-colors hover:bg-[var(--bg-hover)]">
                <span aria-hidden className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-item', i.urgent ? 'bg-[var(--danger-soft)] text-[var(--danger)]' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]')}>
                  {i.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-[var(--text-primary)]">{i.title}</span>
                  <span className="block truncate text-[12.5px] text-[var(--text-muted)]" title={i.sub}>{i.sub}</span>
                </span>
                <span className={cn('shrink-0 font-mono text-[18px] font-semibold tabular-nums', i.urgent ? 'text-[var(--danger)]' : 'text-[var(--accent)]')}>{i.value}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Phiếu mua chờ nhận dạng danh sách gọn: mã + tình trạng nhận, nhà cung cấp, ngày dự kiến. Bấm cả dòng để mở phiếu. */
function PendingPurchases({ d }: { d: WarehouseDashboard }) {
  const today = dateKeyOffset(0);
  return (
    <Card padded className="min-w-0">
      <BlockHead title="Phiếu mua chờ nhận" sub={d.pendingPurchaseCount ? `${d.pendingPurchaseCount} phiếu` : undefined} action={<HeadLink to="/kho/phieu-mua?status=waiting">Xem tất cả</HeadLink>} />
      {d.pendingPurchases.length === 0 ? (
        <p className="mt-3 text-[13px] text-[var(--text-muted)]">Không có phiếu nào đang chờ nhận.</p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--border)]">
          {d.pendingPurchases.map((p) => (
            <li key={p.id}>
              <Link to={`/kho/phieu-mua/${p.id}`} className="-mx-2 flex min-w-0 items-center gap-3 rounded-item px-2 py-2.5 transition-colors hover:bg-[var(--bg-hover)]">
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono text-[12.5px] font-semibold text-[var(--text-primary)]">{p.code}</span>
                    <Badge variant={RECEIVE_STATUS[p.receiveStatus].variant}>{RECEIVE_STATUS[p.receiveStatus].label}</Badge>
                  </span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-[var(--text-muted)]">{p.supplierName}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-mono text-[12.5px] tabular-nums text-[var(--text-secondary)]">{p.expectedDate ? formatDateOnly(p.expectedDate) : '—'}</span>
                  {/* Trễ hạn đỏ, về hôm nay cam, sắp đến hạn xanh nhạt: ba mức khác màu. */}
                  {p.due === 'late' ? (
                    <Badge variant="danger">Trễ hạn</Badge>
                  ) : p.due === 'soon' ? (
                    p.expectedDate?.slice(0, 10) === today ? <Badge variant="warning">Hôm nay</Badge> : <Badge variant="info">Sắp đến hạn</Badge>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Hao hụt nhiều nhất dạng thanh ngang theo giá trị (giống "Doanh thu theo nhóm món"); gộp 1 dòng/nguyên liệu. */
function LossBlock({ d }: { d: WarehouseDashboard }) {
  const losses = mergeLosses(d.losses);
  const max = Math.max(0, ...losses.map((l) => l.value));
  return (
    <Card padded className="flex min-w-0 flex-col">
      <BlockHead title="Hao hụt nhiều nhất" sub="trong kỳ" />
      {losses.length === 0 ? (
        <p className="mt-3 text-[13px] text-[var(--text-muted)]">Kỳ này không có hao hụt.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {losses.map((l) => (
            <li key={l.ingredientId} className="min-w-0">
              <div className="flex min-w-0 items-baseline justify-between gap-3 text-[13.5px]">
                <Link to={`/kho/nguyen-lieu/${l.ingredientId}`} className="truncate text-[var(--text-primary)] hover:text-[var(--accent)]" title={l.name}>{l.name}</Link>
                <span className="shrink-0 font-mono font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(l.value)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]" role="presentation">
                <div className="h-full rounded-full bg-[var(--danger)] opacity-60" style={{ width: `${Math.max(3, (l.value * 100) / max)}%` }} />
              </div>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">{formatQty(l.qty, l.unit)} · {l.sources}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-auto border-t border-[var(--border)] pt-2.5 text-[13px] text-[var(--text-secondary)]">
        Tổng hao hụt: <b className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(d.lossValue)}</b>
      </p>
    </Card>
  );
}

function Summary({ range }: { range: WarehouseRange }) {
  const [keyword, setKeyword] = useState('');
  const [group, setGroup] = useState<IngredientGroup | ''>('');
  const [page, setPage] = useState(1);
  const debounced = useDebounced(keyword);
  // Đổi bộ lọc thì về trang 1 ngay trong lần vẽ này (không gửi thêm 1 lần tải với số trang cũ như khi dùng useEffect).
  const filterKey = `${debounced}|${group}|${range.period}|${range.from}|${range.to}`;
  const [prevKey, setPrevKey] = useState(filterKey);
  if (filterKey !== prevKey) {
    setPrevKey(filterKey);
    setPage(1);
  }
  const q = useStockSummary(range, { keyword: debounced, group, page: filterKey !== prevKey ? 1 : page }, true);
  return (
    <Card className="overflow-hidden">
      <Toolbar>
        <SearchInput value={keyword} onChange={setKeyword} placeholder="Tìm nguyên liệu…" className="w-full sm:w-[240px]" />
        <SelectInput aria-label="Lọc theo nhóm" value={group} onChange={(e) => setGroup(e.target.value as IngredientGroup | '')} placeholder="Tất cả nhóm" options={INGREDIENT_GROUP_KEYS.map((g) => ({ value: g, label: INGREDIENT_GROUPS[g] }))} className="w-full sm:w-[180px]" />
      </Toolbar>
      {q.isError ? (
        <div className="p-5"><BlockError onRetry={() => void q.refetch()} /></div>
      ) : !q.data ? (
        <TableSkeleton cols={7} />
      ) : q.data.items.length === 0 ? (
        <p className="p-5 text-[13px] text-[var(--text-muted)]">Chưa có dữ liệu.</p>
      ) : (
        <div className={q.isFetching ? 'opacity-60 transition-opacity' : ''}>
          <DataTable minWidth={680}>
            <thead><tr><Th>Nguyên liệu</Th><Th className="text-right">Tồn lúc đầu</Th><Th className="text-right">Nhập</Th><Th className="text-right">Xuất</Th><Th className="text-right">Điều chỉnh</Th><Th className="text-right">Tồn cuối kỳ</Th><Th className="text-right">Giá trị tồn cuối</Th></tr></thead>
            <tbody>
              {q.data.items.map((r) => (
                <tr key={r.id}>
                  <Td><Link to={`/kho/nguyen-lieu/${r.id}`} className="font-semibold hover:text-[var(--accent)]">{r.name}</Link><p className="text-[12px] text-[var(--text-muted)]"><span className="font-mono">{r.code}</span> · {r.unit}</p></Td>
                  <Td className="text-right font-mono">{signedQty(r.opening)}</Td>
                  <Td className="text-right font-mono text-[var(--accent)]">{r.inQty ? `+${formatQty(r.inQty)}` : '0'}</Td>
                  <Td className="text-right font-mono text-[var(--text-secondary)]">{r.outQty ? `−${formatQty(r.outQty)}` : '0'}</Td>
                  <Td className="text-right font-mono">{r.adjustQty > 0 ? `+${formatQty(r.adjustQty)}` : r.adjustQty < 0 ? `−${formatQty(-r.adjustQty)}` : '0'}</Td>
                  <Td className="text-right font-mono font-semibold">{signedQty(r.closing)}</Td>
                  <Td className="text-right font-mono">{formatCurrency(r.closingValue)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <Pagination page={q.data.page} pageCount={q.data.pageCount} total={q.data.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="nguyên liệu"
            summary={<>Tổng giá trị tồn cuối kỳ: <b className="font-mono text-[var(--text-primary)]">{formatCurrency(q.data.totalValue)}</b></>} />
        </div>
      )}
    </Card>
  );
}

export default WarehouseDashboardPage;
