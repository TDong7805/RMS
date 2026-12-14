import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Ban, Layers, PackageMinus, PackageSearch, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState, FilteredEmpty } from '@/components/common/EmptyState';
import { FilterChips } from '@/components/common/FilterChips';
import { StickySaveBar } from '@/components/common/StickySaveBar';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import { Field, SearchInput, SelectInput, TextArea, TextInput } from '@/components/common/Form';
import { ConfirmDialog } from '@/components/common/Modal';
import { DataTable, PageHeader, Pagination, StatTile, TableSkeleton, Td, Th, Toolbar, rowLink } from '@/components/common/PageParts';
import { Skeleton } from '@/components/common/Skeleton';
import { WAREHOUSE_PAGE_SIZE } from '@/api/warehouse-ingredients';
import { createIssue } from '@/api/warehouse-issues';
import { useIngredientOptions, useIssue, useIssues, useWarehouseEmployees, wk } from '@/features/warehouse/queries';
import { formatQty, ISSUE_REASON, ISSUE_REASON_NEW, ISSUE_WASTE, STOCK_LOCATION } from '@/features/warehouse/labels';
import { dateKeyOffset, focusFirstError, InfoItem, isQty, parseQty, ReceiptSummary, RowError } from '@/features/warehouse/parts';
import { CancelIssueDialog, IssueCancelInfo } from '@/features/warehouse/IssueCancel';
import { useUnsavedGuard } from '@/hooks/use-unsaved-guard';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useDebounced } from '@/hooks/use-debounced';
import { charHint, formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
import { enterNext } from '@/lib/enterNext';
import { BusinessError } from '@/lib/common';
import type { IngredientOption, IssueInput, IssueReason, StockLocation } from '@/types';

// Bộ lọc: lý do lập mới trước, "Xuất cho bếp" (phiếu cũ trước khi tách 2 nơi giữ hàng) cuối cùng.
const REASONS: IssueReason[] = [...ISSUE_REASON_NEW, 'kitchen'];
const dayDiff = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);

function StatusBadge({ status }: { status: 'posted' | 'cancelled' }) {
  return <Badge variant={status === 'posted' ? 'accent' : 'danger'}>{status === 'posted' ? 'Đã xuất kho' : 'Đã hủy'}</Badge>;
}

/** UC-KHO-21: lịch sử xuất kho — trang chính của menu Xuất kho. */
export function IssuesPage() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [filters, setFilters] = useState<Record<string, string | undefined>>({});
  const reason = (filters.reason ?? 'all') as IssueReason | 'all';
  const DEFAULT_FROM = dateKeyOffset(-29);
  const DEFAULT_TO = dateKeyOffset(0);
  const [from, setFrom] = useState(DEFAULT_FROM);
  const [to, setTo] = useState(DEFAULT_TO);
  const [page, setPage] = useState(1);
  const debounced = useDebounced(keyword);
  const rangeError = !from || !to ? 'Vui lòng chọn khoảng thời gian' : from > to ? 'Khoảng thời gian không hợp lệ' : dayDiff(from, to) >= 366 ? 'Khoảng thời gian tối đa 366 ngày' : '';
  // Đổi bộ lọc → về trang 1 ngay trong lúc vẽ (không chờ useEffect, tránh gọi trang cũ với bộ lọc mới).
  const filterKey = `${debounced}|${reason}|${from}|${to}`;
  const [prevKey, setPrevKey] = useState(filterKey);
  if (filterKey !== prevKey) {
    setPrevKey(filterKey);
    setPage(1);
  }
  const list = useIssues({ keyword: debounced, reason, from, to, page: filterKey !== prevKey ? 1 : page }, !rangeError);
  const hasFilter = Boolean(keyword || reason !== 'all' || from !== DEFAULT_FROM || to !== DEFAULT_TO);
  const clearFilters = () => {
    setKeyword('');
    setFilters({});
    setFrom(DEFAULT_FROM);
    setTo(DEFAULT_TO);
  };

  return (
    <AppShell meta={{ label: 'Xuất kho' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Xuất kho"
          description="Lịch sử phiếu xuất: cho bếp, xuất hủy, lý do khác. Phiếu xuất không sửa, không xóa; xuất nhầm thì hủy phiếu."
          actions={<Button leadingIcon={<PackageMinus size={15} />} onClick={() => navigate('/kho/xuat-kho/them')}>Tạo phiếu xuất</Button>}
        />
        <Card className="overflow-hidden">
          <Toolbar>
            <SearchInput value={keyword} onChange={setKeyword} placeholder="Mã phiếu xuất, tên nguyên liệu…" className="w-full sm:w-[260px]" />
            <div className="flex items-center gap-2">
              <TextInput type="date" aria-label="Từ ngày" value={from} onChange={(e) => setFrom(e.target.value)} invalid={Boolean(rangeError)} className="w-[150px]" />
              <span className="text-[var(--text-muted)]">–</span>
              <TextInput type="date" aria-label="Đến ngày" value={to} onChange={(e) => setTo(e.target.value)} invalid={Boolean(rangeError)} className="w-[150px]" />
            </div>
            <FilterChips
              value={filters}
              onChange={setFilters}
              fields={[{ key: 'reason', label: 'Lý do', icon: <Layers size={14} />, options: REASONS.map((x) => ({ value: x, label: ISSUE_REASON[x].label })) }]}
            />
          </Toolbar>
          {rangeError ? <p role="alert" className="px-5 pb-2 text-[12.5px] text-[var(--danger)]">{rangeError}</p> : null}
          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} retrying={list.isFetching} /></div>
          ) : rangeError ? null : list.isLoading || !list.data ? (
            <TableSkeleton cols={6} />
          ) : list.data.items.length === 0 ? (
            hasFilter ? (
              <FilteredEmpty title="Không có phiếu xuất phù hợp" unit="phiếu xuất" onClear={clearFilters} />
            ) : (
              <div className="p-5"><EmptyState icon={PackageMinus} title="Chưa có phiếu xuất nào trong khoảng thời gian này" /></div>
            )
          ) : (
            <div className={list.isFetching ? 'opacity-60 transition-opacity' : ''}>
              {/* 1024: 5 cột (lý do dưới mã, người xuất dưới thời điểm, người nhận dưới nguyên liệu); từ 1280 tách cột Người nhận. */}
              <DataTable minWidth={640}>
                <thead>
                  <tr>
                    <Th>Phiếu xuất</Th>
                    <Th>Thời điểm</Th>
                    <Th>Nguyên liệu</Th>
                    <Th className="hidden xl:table-cell">Người nhận</Th>
                    <Th className="text-right">Giá trị</Th>
                    <Th>Trạng thái</Th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((r) => (
                    <tr key={r.id} {...rowLink(() => navigate(`/kho/xuat-kho/${r.id}`))}>
                      <Td className="whitespace-nowrap">
                        <Link to={`/kho/xuat-kho/${r.id}`} className="font-mono text-[12.5px] font-semibold hover:text-[var(--accent)]">{r.code}</Link>
                        <p className="mt-1"><Badge variant={ISSUE_REASON[r.reason].variant}>{ISSUE_REASON[r.reason].label}</Badge>{r.location ? <span className="mt-0.5 block text-[12px] text-[var(--text-muted)] xl:ml-1.5 xl:mt-0 xl:inline">{STOCK_LOCATION[r.location]}</span> : null}</p>
                      </Td>
                      <Td className="whitespace-nowrap text-[13px]">
                        {formatDateTime(r.at)}
                        <p className="text-[12.5px] text-[var(--text-muted)]">{r.by}</p>
                      </Td>
                      <Td className="min-w-[160px] max-w-[280px] text-[13px]">
                        <span className="line-clamp-2">{r.itemNames}</span>
                        {r.receiver ? <p className="text-[12.5px] text-[var(--text-muted)] xl:hidden">Nhận: {r.receiver}</p> : null}
                      </Td>
                      <Td className="hidden whitespace-nowrap text-[13px] xl:table-cell">{r.receiver || '—'}</Td>
                      <Td className={`whitespace-nowrap text-right font-mono font-semibold ${r.status === 'cancelled' ? 'text-[var(--text-muted)] line-through' : ''}`}>{formatCurrency(r.value)}</Td>
                      <Td className="whitespace-nowrap"><StatusBadge status={r.status} /></Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <Pagination page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="phiếu xuất"
                summary={<>Tổng giá trị xuất (không tính phiếu đã hủy): <b className="font-mono text-[var(--text-primary)]">{formatCurrency(list.data.totalValue)}</b></>} />
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}

/** UC-KHO-21: chi tiết phiếu xuất; #9: hủy phiếu xuất (không xóa). */
export function IssueDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = useIssue(id);
  const r = detail.data;
  const [cancelOpen, setCancelOpen] = useState(false);
  const notFound = detail.error instanceof BusinessError && detail.error.status === 404;
  const cancelled = r?.status === 'cancelled';
  return (
    <AppShell meta={{ label: r ? r.code : 'Chi tiết phiếu xuất', parent: 'Xuất kho', parentTo: '/kho/xuat-kho' }}>
      <div className="min-w-0 space-y-4">
        {detail.isError ? (
          <>
            <SubPageHeader title="Chi tiết phiếu xuất" backTo="/kho/xuat-kho" />
            {notFound ? (
              <EmptyState
                icon={PackageSearch}
                title="Không tìm thấy phiếu xuất"
                description="Phiếu này không có trong lịch sử xuất kho. Kiểm tra lại mã phiếu."
                action={<Button variant="outline" onClick={() => navigate('/kho/xuat-kho')}>Về danh sách xuất kho</Button>}
              />
            ) : (
              <BlockError onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
            )}
          </>
        ) : !r ? (
          <div className="space-y-4">
            <Skeleton className="h-16" />
            <div className="grid gap-3 sm:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
            <Skeleton className="h-64" />
          </div>
        ) : (
          <>
            <SubPageHeader
              title={`Phiếu xuất ${r.code}`}
              badge={
                <span className="flex gap-1.5">
                  <Badge variant={ISSUE_REASON[r.reason].variant}>{ISSUE_REASON[r.reason].label}</Badge>
                  {r.location ? <Badge variant="neutral">{STOCK_LOCATION[r.location]}</Badge> : null}
                  {cancelled ? <Badge variant="danger">Đã hủy</Badge> : null}
                </span>
              }
              description={`${formatDateTime(r.at)} · ${r.by}`}
              backTo="/kho/xuat-kho"
              actions={
                r.status === 'posted' && r.canCancel ? (
                  <Button variant="danger" leadingIcon={<Ban size={15} />} onClick={() => setCancelOpen(true)}>Hủy phiếu xuất</Button>
                ) : null
              }
            />
            <IssueCancelInfo issue={r} />
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile label="Người xuất" value={<span className="font-sans text-[18px]">{r.by}</span>} hint={formatDateTime(r.at)} />
              <StatTile
                label="Giá trị (theo giá vốn lúc xuất)"
                value={cancelled ? <span className="text-[var(--text-muted)] line-through">{formatCurrency(r.value)}</span> : formatCurrency(r.value)}
                hint={cancelled ? `${r.lines.length} nguyên liệu · đã cộng trả lại kho` : `${r.lines.length} nguyên liệu`}
              />
              <StatTile label="Người nhận" value={<span className="font-sans text-[16px]">{r.receiver || '—'}</span>} />
            </div>
            {r.note ? <Card padded><InfoItem label="Ghi chú">{r.note}</InfoItem></Card> : null}
            <Card className="overflow-hidden">
              <div className="p-5 pb-3"><CardHeader title="Nguyên liệu" /></div>
              {/* 1024: giá vốn thành dòng nhỏ dưới số lượng; từ 1280 tách cột riêng. */}
              <DataTable minWidth={600}>
                <thead><tr><Th>Nguyên liệu</Th><Th className="text-right">Số lượng</Th><Th className="hidden text-right xl:table-cell">Giá vốn</Th><Th className="text-right">Giá trị</Th></tr></thead>
                <tbody>
                  {r.lines.map((l) => {
                    const cost = l.unitCost === null ? '—' : `${formatCurrency(l.unitCost)} / ${l.unit}`;
                    return (
                      <tr key={l.id}>
                        <Td><Link to={`/kho/nguyen-lieu/${l.ingredientId}`} className="font-semibold hover:text-[var(--accent)]">{l.ingredientName}</Link><p className="font-mono text-[12px] text-[var(--text-muted)]">{l.ingredientCode}</p></Td>
                        <Td className="whitespace-nowrap text-right font-mono">
                          {formatQty(l.qty, l.unit)}
                          <p className="text-[12px] text-[var(--text-muted)] xl:hidden">giá vốn {cost}</p>
                        </Td>
                        <Td className="hidden whitespace-nowrap text-right font-mono xl:table-cell">{cost}</Td>
                        <Td className="whitespace-nowrap text-right font-mono font-semibold">{formatCurrency(l.value)}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </Card>
          </>
        )}
      </div>
      {r ? <CancelIssueDialog issue={r} open={cancelOpen} onClose={() => setCancelOpen(false)} invalidate={[wk.all]} /> : null}
    </AppShell>
  );
}

interface Row {
  key: number;
  ingredientId: string;
  qty: string;
}
let seq = 0;

/** UC-KHO-20: Tạo phiếu xuất kho. */
export function IssueFormPage() {
  const navigate = useNavigate();
  // ?nl=12: mở từ thông báo "sắp hết tại bếp" → phiếu chuyển vào bếp có sẵn dòng nguyên liệu đó.
  const [params] = useSearchParams();
  const presetId = params.get('nl') ?? '';
  const { data: options = [] } = useIngredientOptions();
  const { data: employees = [] } = useWarehouseEmployees();
  const [reason, setReason] = useState<IssueReason>('transfer');
  const [location, setLocation] = useState<StockLocation>('main');
  const [receiverId, setReceiverId] = useState('');
  const [note, setNote] = useState('');
  const [rows, setRows] = useState<Row[]>(() => (presetId ? [{ key: ++seq, ingredientId: presetId, qty: '' }] : []));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);

  const waste = ISSUE_WASTE.includes(reason);
  // Nơi bị lấy hàng ra: chuyển vào bếp lấy ở Kho chính, bếp trả về lấy ở bếp, phiếu hủy theo ô "Hủy hàng ở".
  const from: StockLocation = reason === 'transfer' ? 'main' : reason === 'return' ? 'kitchen' : location;
  const placeQty = (o: IngredientOption) => (from === 'kitchen' ? o.kitchenQty : Math.round((o.onHand - o.kitchenQty) * 1000) / 1000);
  const dirty = Boolean(rows.length || note || receiverId || reason !== 'transfer' || location !== 'main');
  const leave = useUnsavedGuard(dirty);
  const discard = () => {
    setReason('transfer');
    setLocation('main');
    setReceiverId('');
    setNote('');
    setRows([]);
    setErrors({});
  };

  // Nguyên liệu còn tồn > 0 ở nơi lấy hàng (hoặc đang chọn ở một dòng), kể cả đã ngừng sử dụng.
  const available = options.filter((o) => placeQty(o) > 0 || rows.some((r) => r.ingredientId === o.id));
  const option = (id: string) => options.find((o) => o.id === id);
  const chosen = new Set(rows.map((r) => r.ingredientId));
  const parsed = rows.map((r) => {
    const o = option(r.ingredientId);
    const qty = parseQty(r.qty);
    // Dòng sai (số lượng không hợp lệ hoặc vượt tồn) không cộng vào tổng.
    const valid = Boolean(o) && qty > 0 && isQty(qty) && qty <= (o ? placeQty(o) : 0);
    return { row: r, o, qty, value: valid && o?.avgCost ? Math.round(qty * o.avgCost) : 0 };
  });
  const total = parsed.reduce((s, p) => s + p.value, 0);

  const setRow = (i: number, patch: Partial<Row>) => {
    setRows((p) => p.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    setErrors((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith(`lines.${i}.`) && k !== 'lines')));
  };
  // Xóa dòng: lỗi đang gắn theo số thứ tự dòng → dời lỗi các dòng phía sau lên một bậc để không nhảy sang dòng khác.
  const removeRow = (index: number) => {
    setRows((p) => p.filter((_, j) => j !== index));
    setErrors((prev) => {
      const next: Record<string, string> = {};
      Object.entries(prev).forEach(([k, v]) => {
        const m = /^lines\.(\d+)\.(\w+)$/.exec(k);
        if (!m) next[k] = v;
        else if (Number(m[1]) < index) next[k] = v;
        else if (Number(m[1]) > index) next[`lines.${Number(m[1]) - 1}.${m[2]}`] = v;
      });
      return next;
    });
  };

  const mutation = useApiMutation((input: IssueInput) => createIssue(input), {
    invalidate: [wk.all],
    success: (r) => `Đã xuất kho phiếu ${r.code}`,
    onFieldErrors: (f) => {
      setErrors(f);
      setConfirming(false);
      focusFirstError();
    },
    onSuccess: (r) => {
      leave.allowLeave();
      navigate(`/kho/xuat-kho/${r.id}`);
    },
  });

  const validate = () => {
    const local: Record<string, string> = {};
    if (waste && !note.trim()) local.note = reason === 'other' ? 'Vui lòng nhập ghi chú' : 'Vui lòng nhập ghi chú cho phiếu xuất hủy';
    if (rows.length === 0) local.lines = 'Phiếu xuất cần ít nhất một nguyên liệu';
    parsed.forEach(({ row, o, qty }, i) => {
      if (!row.ingredientId || !o) local[`lines.${i}.ingredientId`] = 'Vui lòng chọn nguyên liệu';
      else if (!(qty > 0)) local[`lines.${i}.qty`] = 'Số lượng phải lớn hơn 0';
      else if (qty > placeQty(o)) local[`lines.${i}.qty`] = `${STOCK_LOCATION[from]} chỉ còn ${formatQty(placeQty(o), o.unit)}`;
    });
    setErrors(local);
    if (Object.keys(local).length) focusFirstError();
    return Object.keys(local).length === 0;
  };

  const receiverName = reason === 'transfer' ? employees.find((e) => e.id === receiverId)?.fullName : undefined;

  return (
    <AppShell meta={{ label: 'Tạo phiếu xuất', parent: 'Xuất kho', parentTo: '/kho/xuat-kho' }}>
      <div className="min-w-0 space-y-4">
        <SubPageHeader
          title="Tạo phiếu xuất"
          description="Phiếu chuyển chỉ đổi nơi giữ hàng, tổng tồn không đổi. Phiếu hủy làm giảm tồn ngay khi lưu; giá trị theo giá nhập trung bình lúc xuất."
          backTo="/kho/xuat-kho"
        />
        <Card padded>
          <CardHeader title="Thông tin phiếu" />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Lý do xuất" htmlFor="is-reason" required error={errors.reason}>
              <SelectInput id="is-reason" value={reason} onChange={(e) => { setReason(e.target.value as IssueReason); setErrors((p) => ({ ...p, note: '' })); }} options={ISSUE_REASON_NEW.map((r) => ({ value: r, label: ISSUE_REASON[r].label }))} />
            </Field>
            {waste ? (
              <Field label="Hủy hàng ở" htmlFor="is-location" required error={errors.location}>
                <SelectInput id="is-location" value={location} onChange={(e) => { setLocation(e.target.value as StockLocation); setErrors((p) => ({ ...p, location: '' })); }} options={(['main', 'kitchen'] as StockLocation[]).map((x) => ({ value: x, label: STOCK_LOCATION[x] }))} />
              </Field>
            ) : null}
            {reason === 'transfer' ? (
              <Field label="Người nhận" htmlFor="is-receiver" error={errors.receiverId}>
                <SelectInput id="is-receiver" value={receiverId} onChange={(e) => setReceiverId(e.target.value)} placeholder="— Không chọn —" options={employees.map((e) => ({ value: e.id, label: e.fullName }))} />
              </Field>
            ) : null}
            <Field label="Ghi chú" htmlFor="is-note" required={waste} error={errors.note} hint={charHint(note.length, 500, reason === 'damaged' || reason === 'expired' ? 'Tình trạng hư hỏng, hết hạn…' : undefined)} className="sm:col-span-2">
              <TextArea id="is-note" rows={2} maxLength={500} value={note} invalid={Boolean(errors.note)} onChange={(e) => { setNote(e.target.value); setErrors((p) => ({ ...p, note: '' })); }} />
            </Field>
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
            <CardHeader title="Nguyên liệu" description={`Số lượng theo đơn vị kho, lấy từ ${STOCK_LOCATION[from]}, không vượt tồn ở đó. Xuất được cả nguyên liệu đã ngừng sử dụng còn tồn.`} />
            <Button size="sm" variant="outline" leadingIcon={<Plus size={15} />} onClick={() => setRows((p) => [...p, { key: ++seq, ingredientId: '', qty: '' }])}>Thêm nguyên liệu</Button>
          </div>
          {errors.lines ? <p role="alert" className="px-5 pb-2 text-[12.5px] text-[var(--danger)]">{errors.lines}</p> : null}
          {rows.length === 0 ? (
            <p className="px-5 pb-5 text-[13px] text-[var(--text-muted)]">Chưa có dòng nào.</p>
          ) : (
            // 1024: giá vốn dưới tồn, giá trị dưới ô số lượng; từ 1280 tách cột riêng. Ô chữ đệm trên 22px để thẳng hàng với ô nhập.
            <DataTable minWidth={600}>
              <thead><tr><Th>Nguyên liệu</Th><Th className="text-right">Tồn ở {STOCK_LOCATION[from]}</Th><Th>Số lượng xuất</Th><Th className="hidden text-right xl:table-cell">Giá vốn</Th><Th className="hidden text-right xl:table-cell">Giá trị</Th><Th className="w-12"><span className="sr-only">Xóa</span></Th></tr></thead>
              <tbody>
                {parsed.map(({ row, o, value }, i) => {
                  const errId = (key: string) => (errors[`lines.${i}.${key}`] ? `is-line-${i}-${key}-err` : undefined);
                  const cost = o?.avgCost ? formatCurrency(o.avgCost) : '—';
                  const amount = value ? formatCurrency(value) : '—';
                  return (
                    <tr key={row.key}>
                      <Td className="min-w-[200px] align-top">
                        <SelectInput
                          aria-label={`Nguyên liệu dòng ${i + 1}`}
                          aria-describedby={errId('ingredientId')}
                          value={row.ingredientId}
                          invalid={Boolean(errors[`lines.${i}.ingredientId`])}
                          onChange={(e) => setRow(i, { ingredientId: e.target.value })}
                          placeholder="— Chọn nguyên liệu —"
                          options={available.filter((x) => x.id === row.ingredientId || !chosen.has(x.id)).map((x) => ({ value: x.id, label: `${x.name} (${x.code})${x.active ? '' : ' – ngừng sử dụng'}` }))}
                        />
                        <RowError id={errId('ingredientId')} text={errors[`lines.${i}.ingredientId`]} />
                      </Td>
                      <Td className="whitespace-nowrap pt-[22px] text-right align-top font-mono">
                        {o ? formatQty(placeQty(o), o.unit) : '—'}
                        {o ? <p className="mt-1 text-[12px] text-[var(--text-muted)] xl:hidden">giá vốn {cost}</p> : null}
                      </Td>
                      <Td className="w-[150px] align-top">
                        <TextInput aria-label={`Số lượng xuất dòng ${i + 1}`} aria-describedby={errId('qty')} data-nav="qty" onKeyDown={enterNext} inputMode="decimal" value={row.qty} invalid={Boolean(errors[`lines.${i}.qty`])} onChange={(e) => setRow(i, { qty: e.target.value })} />
                        {o ? (
                          <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                            {o.unit}
                            <span className="xl:hidden"> · giá trị <b className="font-mono text-[var(--text-primary)]">{amount}</b></span>
                          </p>
                        ) : null}
                        <RowError id={errId('qty')} text={errors[`lines.${i}.qty`]} />
                      </Td>
                      <Td className="hidden whitespace-nowrap pt-[22px] text-right align-top font-mono xl:table-cell">{cost}</Td>
                      <Td className="hidden whitespace-nowrap pt-[22px] text-right align-top font-mono font-semibold xl:table-cell">{amount}</Td>
                      <Td className="pt-[16px] text-right align-top"><Button size="sm" variant="ghost" aria-label={`Xóa dòng ${i + 1}`} onClick={() => removeRow(i)}><Trash2 size={14} /></Button></Td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          )}
        </Card>
        <StickySaveBar
          dirty={dirty}
          idleText="Chưa nhập gì"
          errorCount={Object.values(errors).filter(Boolean).length}
          summary={<>Tổng giá trị xuất <b className="font-mono text-[var(--text-primary)]">{formatCurrency(total)}</b></>}
          saveLabel="Xuất kho"
          saveIcon={<PackageMinus size={15} />}
          canSave={rows.length > 0}
          blockedText="Thêm ít nhất một nguyên liệu cần xuất"
          onDiscard={discard}
          onSave={() => validate() && setConfirming(true)}
        />
      </div>
      {leave.dialog}
      <ConfirmDialog
        open={confirming}
        onOpenChange={(o) => !o && setConfirming(false)}
        tone="primary"
        title="Xác nhận xuất kho?"
        description={
          <ReceiptSummary
            source={<>{ISSUE_REASON[reason].label}{waste ? ` · ${STOCK_LOCATION[location]}` : ''}{receiverName ? ` · người nhận ${receiverName}` : ''}</>}
            total={total}
            lines={parsed.map(({ row, o, qty, value }) => ({
              key: String(row.key),
              name: o?.name ?? '',
              qty: formatQty(qty, o?.unit ?? ''),
              amount: value,
            }))}
            footer="Sau khi xuất kho, phiếu xuất không sửa hay xóa được (xuất nhầm thì hủy phiếu)."
          />
        }
        confirmLabel="Xuất kho"
        loading={mutation.isPending}
        onConfirm={() => mutation.mutate({ reason, location: waste ? location : null, receiverId, note, lines: parsed.map(({ row, qty }) => ({ ingredientId: row.ingredientId, qty })) })}
      />
    </AppShell>
  );
}

export default IssuesPage;
