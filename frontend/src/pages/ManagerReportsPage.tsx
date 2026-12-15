import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Ban, Eye, Lock, Percent } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Segmented } from '@/components/common/Segmented';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { Skeleton } from '@/components/common/Skeleton';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Field, SearchInput, SelectInput, TextArea, TextInput } from '@/components/common/Form';
import { ConfirmDialog } from '@/components/common/Modal';
import { DataTable, PageHeader, PageTabs, Pagination, TableSkeleton, Td, Th, Toolbar, rowLink } from '@/components/common/PageParts';
import { getCashSessions, getInvoices } from '@/api/ordering';
import { CashSessionDetailModal, CashSessionTable } from '@/features/ordering/CashSessionParts';
import { closePayroll, getAttendance, getPayroll, getPayrollPeriods } from '@/api/payroll';
import { getIngredients, WAREHOUSE_PAGE_SIZE } from '@/api/warehouse-ingredients';
import { getPurchaseOrders } from '@/api/warehouse-purchases';
import { getIssue, getIssues } from '@/api/warehouse-issues';
import { CancelIssueDialog, IssueCancelInfo } from '@/features/warehouse/IssueCancel';
import { discountInvoiceAsManager, getCancelledItems, voidPaidInvoice } from '@/api/manager-reports';
import { useApiMutation } from '@/hooks/use-api-mutation';
import type { InvoiceRow } from '@/types';
import { INVOICE_STATUS } from '@/features/ordering/cashierParts';
import { PAY_METHOD_LABEL } from '@/features/ordering/CashierDialogs';
import { formatQty, INGREDIENT_GROUPS, ISSUE_REASON, purchaseStatusLabel, PAYMENT_STATUS, STOCK_LEVEL } from '@/features/warehouse/labels';
import { useDebounced } from '@/hooks/use-debounced';
import { charHint, formatCurrency, formatNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { formatDateOnly, formatDateTime } from '@/lib/labels';
import { toDateKey, ValidationError } from '@/lib/common';

type Tab = 'invoices' | 'cash' | 'cancelled' | 'attendance' | 'payroll' | 'stock' | 'purchases' | 'issues';
const TABS: { value: Tab; label: string; gapBefore?: boolean }[] = [
  { value: 'invoices', label: 'Hóa đơn' },
  { value: 'cash', label: 'Kết ca' },
  { value: 'cancelled', label: 'Món hủy' },
  { value: 'attendance', label: 'Chấm công' },
  { value: 'payroll', label: 'Bảng lương' },
  // Nhóm kho tách khỏi nhóm quầy bằng một vạch ngăn.
  { value: 'stock', label: 'Tồn kho', gapBefore: true },
  { value: 'purchases', label: 'Phiếu mua' },
  { value: 'issues', label: 'Phiếu xuất' },
];

/** Khoảng ngày tối đa máy chủ nhận (tính cả hai đầu): InvoiceService 31, CashSessionService 62, AttendanceService 62, CancelledItemsController 62. */
const MAX_DAYS: Partial<Record<Tab, number>> = { invoices: 31, cash: 62, cancelled: 62, attendance: 62 };

/**
 * #13 — /quan-ly/so-lieu: Quản lý CHỈ XEM số liệu của thu ngân và kho (hóa đơn, kết ca két (V40), món hủy, chấm công, bảng lương, tồn kho,
 * phiếu mua, phiếu xuất). Không có nút thêm / sửa / xóa; máy chủ cũng chỉ mở GET cho Quản lý (SecurityConfig).
 * Ngoại lệ #9: Quản lý HỦY được phiếu xuất kho (thủ kho chỉ hủy phiếu mình lập trong hạn giờ).
 */
export default function ManagerReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'invoices') as Tab;
  // Khoảng ngày dùng chung cho mọi tab: chuyển tab không mất lựa chọn. Tab có giới hạn ngắn hơn thì tự thu lại.
  const [picked, setPicked] = useState<Range>(() => ({ from: daysAgo(6), to: today() }));
  const max = MAX_DAYS[tab];
  const range = fitRange(picked, max);
  const bar = <RangeBar value={range} max={max} onChange={setPicked} />;
  return (
    <AppShell meta={{ label: 'Xem số liệu', parent: 'Vận hành' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader title="Xem số liệu" description="Số liệu của quầy và kho. Ở đây Quản lý hủy được hóa đơn đã thu, hủy phiếu xuất và chốt lương; việc sửa khác nhờ người phụ trách." />
        <PageTabs ariaLabel="Loại số liệu" items={TABS} value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} />
        {tab === 'invoices' ? <InvoicesTab range={range} bar={bar} /> : null}
        {tab === 'cash' ? <CashTab range={range} bar={bar} /> : null}
        {tab === 'cancelled' ? <CancelledTab range={range} bar={bar} /> : null}
        {tab === 'attendance' ? <AttendanceTab range={range} bar={bar} /> : null}
        {tab === 'payroll' ? <PayrollTab /> : null}
        {tab === 'stock' ? <StockTab /> : null}
        {tab === 'purchases' ? <PurchasesTab range={range} bar={bar} /> : null}
        {tab === 'issues' ? <IssuesTab range={range} bar={bar} /> : null}
      </div>
    </AppShell>
  );
}

/* ---------------------------------------------------------------- Khoảng ngày */

type Range = { from: string; to: string };
type RangeProps = { range: Range; bar: ReactNode };

const DAY = 86_400_000;
const today = () => toDateKey(new Date());
const daysAgo = (n: number) => toDateKey(new Date(Date.now() - n * DAY));
const addDays = (iso: string, n: number) => toDateKey(new Date(new Date(`${iso}T00:00:00`).getTime() + n * DAY));
/** Số ngày tính cả hai đầu. */
const spanDays = (r: Range) => Math.round((new Date(`${r.to}T00:00:00`).getTime() - new Date(`${r.from}T00:00:00`).getTime()) / DAY) + 1;
/** Quá giới hạn thì giữ "Đến ngày", dời "Từ ngày" lên. */
const fitRange = (r: Range, max?: number): Range => (max && spanDays(r) > max ? { from: addDays(r.to, -(max - 1)), to: r.to } : r);

type Quick = 'today' | 'week' | 'month';
const quickRange = (k: Quick): Range => {
  const t = today();
  return { from: k === 'today' ? t : k === 'week' ? daysAgo(6) : `${t.slice(0, 8)}01`, to: t };
};
const QUICK: { value: Quick; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'week', label: '7 ngày' },
  { value: 'month', label: 'Tháng này' },
];

function RangeBar({ value, max, onChange }: { value: Range; max?: number; onChange: (r: Range) => void }) {
  const quick = QUICK.find((o) => {
    const r = quickRange(o.value);
    return r.from === value.from && r.to === value.to;
  })?.value;
  // Đổi một đầu mà vượt giới hạn thì đầu kia tự đi theo — không bao giờ gửi khoảng máy chủ từ chối.
  const setFrom = (from: string) => {
    if (!from) return;
    let to = value.to < from ? from : value.to;
    if (max && spanDays({ from, to }) > max) to = addDays(from, max - 1);
    onChange({ from, to: to > today() ? today() : to });
  };
  const setTo = (to: string) => {
    if (!to) return;
    let from = value.from > to ? to : value.from;
    if (max && spanDays({ from, to }) > max) from = addDays(to, -(max - 1));
    onChange({ from, to });
  };
  return (
    <>
      <Segmented ariaLabel="Chọn nhanh khoảng ngày" options={QUICK} value={quick ?? ('' as Quick)} onChange={(k) => onChange(quickRange(k))} />
      <div className="flex items-center gap-2">
        <TextInput type="date" aria-label="Từ ngày" value={value.from} max={today()} onChange={(e) => setFrom(e.target.value)} className="w-[150px]" />
        <span className="text-[var(--text-secondary)]">–</span>
        <TextInput type="date" aria-label="Đến ngày" value={value.to} max={today()} onChange={(e) => setTo(e.target.value)} className="w-[150px]" />
      </div>
      {max ? <span className="text-[12.5px] text-[var(--text-muted)]">Tối đa {max} ngày</span> : null}
    </>
  );
}

/* ---------------------------------------------------------------- Khung chung */

function Panel({ q, toolbar, summary, empty, cols, children }: {
  q: { isError: boolean; error?: unknown; data?: unknown; refetch: () => unknown; isFetching: boolean };
  toolbar?: ReactNode;
  summary?: ReactNode;
  empty: boolean;
  cols: number;
  children: ReactNode;
}) {
  // Máy chủ từ chối bộ lọc (VD khoảng ngày) thì nói đúng lý do, không đổ cho đường truyền.
  const reason = q.error instanceof ValidationError ? Object.values(q.error.fields)[0] : undefined;
  return (
    <Card className="overflow-hidden">
      {toolbar ? <Toolbar>{toolbar}</Toolbar> : null}
      {summary ? <div className="border-b border-[var(--border)] px-5 py-3 text-[13.5px] text-[var(--text-secondary)]">{summary}</div> : null}
      {q.isError ? (
        <div className="p-5"><BlockError message={reason} onRetry={() => void q.refetch()} retrying={q.isFetching} /></div>
      ) : !q.data ? (
        <TableSkeleton cols={cols} />
      ) : empty ? (
        <div className="p-5"><EmptyState icon={Eye} title="Không có dữ liệu trong khoảng này" description="Chọn khoảng ngày khác ở phía trên, ví dụ Tháng này." /></div>
      ) : (
        children
      )}
    </Card>
  );
}

const money = (n: number) => <span className="font-mono tabular-nums">{formatCurrency(n)}</span>;
/** Con số chính của dòng tổng. */
const Big = ({ children }: { children: ReactNode }) => (
  <b className="font-mono text-[16px] font-semibold tabular-nums text-[var(--text-primary)]">{children}</b>
);

/** Chia trang ngay trên trình duyệt cho danh sách máy chủ trả một lần (hóa đơn, chấm công). */
const LIST_PAGE = 20;
function usePaged<T>(items: T[] | undefined, resetKey: string) {
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const page = state.key === resetKey ? state.page : 1;
  const total = items?.length ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / LIST_PAGE));
  const cur = Math.min(page, pageCount);
  return {
    rows: items?.slice((cur - 1) * LIST_PAGE, cur * LIST_PAGE) ?? [],
    pager: (unit: string) => <Pagination page={cur} pageCount={pageCount} total={total} pageSize={LIST_PAGE} onChange={(p) => setState({ key: resetKey, page: p })} unit={unit} />,
  };
}

/* ---------------------------------------------------------------- Kết ca két (V40) */

function CashTab({ range: { from, to }, bar }: RangeProps) {
  const [params, setParams] = useSearchParams();
  const openId = params.get('id') ?? '';
  const q = useQuery({ queryKey: ['quan-ly', 'cash-sessions', from, to], queryFn: () => getCashSessions({ from, to }) });
  const d = q.data;
  const { rows, pager } = usePaged(d?.items, `${from}|${to}`);
  return (
    <>
      <Panel
        q={q}
        cols={6}
        empty={!d?.items.length && !d?.outsideCash}
        toolbar={bar}
        summary={d ? (
          <>
            {formatNumber(d.count)} ca két · thiếu <Big>{formatCurrency(d.totalShort)}</Big> · thừa <Big>{formatCurrency(d.totalOver)}</Big>
            {d.outsideCash ? <> · <span className="text-[var(--marigold-text)]">tiền mặt thu ngoài ca {formatCurrency(d.outsideCash)}</span></> : null}
          </>
        ) : null}
      >
        {rows.length ? (
          <>
            <CashSessionTable items={rows} onOpen={(id) => setParams({ tab: 'cash', id }, { replace: true })} />
            {pager('ca két')}
          </>
        ) : (
          <p className="p-5 text-[13.5px] text-[var(--text-secondary)]">Không có ca két nào trong khoảng này, nhưng có tiền mặt thu lúc chưa mở ca.</p>
        )}
      </Panel>
      <CashSessionDetailModal id={openId} onClose={() => setParams({ tab: 'cash' }, { replace: true })} />
    </>
  );
}

/* ---------------------------------------------------------------- Hóa đơn */

/** Cột chỉ hiện ở màn rộng (≥1280px); màn hẹp hơn gộp vào cột bên cạnh để bảng không phải cuộn ngang. */
const WIDE = 'hidden xl:table-cell';
/** Cột "Lập lúc" cần màn rộng hơn nữa (≥1536px); hẹp hơn thì hiện thành dòng phụ dưới "Thu lúc". */
const WIDEST = 'hidden 2xl:table-cell';
const SUB = 'mt-0.5 block text-[12.5px] text-[var(--text-secondary)]';
/** Dòng phụ chỉ hiện ở màn hẹp. */
const NARROW_SUB = `${SUB} xl:hidden`;
/** Nút việc nặng trong dòng: mờ khi để yên (máy có chuột), rõ khi rê vào dòng hoặc đi tới bằng bàn phím. */
/** Giờ phút của một thời điểm, theo giờ máy (cùng cách formatDateTime hiện). */
const formatTime = (iso: string) => formatDateTime(iso).split(' · ')[0];
const sameDay = (a: string, b: string | null) => Boolean(b) && formatDateTime(a).split(' · ')[1] === formatDateTime(b ?? a).split(' · ')[1];
// Nút phụ trong dòng: chữ xám phụ khi chưa rê chuột (không làm mờ cả nút: mờ 60% chỉ còn 2,9:1, audit 09/12).
const QUIET_ACTION = '[@media(hover:hover)]:text-[var(--text-muted)] group-hover:text-[var(--text-primary)] focus-visible:text-[var(--text-primary)]';

function InvoicesTab({ range: { from, to }, bar }: RangeProps) {
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword, 300);
  const q = useQuery({ queryKey: ['quan-ly', 'invoices', kw, from, to], queryFn: () => getInvoices({ keyword: kw, from, to }) });
  const d = q.data;
  const { rows, pager } = usePaged(d?.items, `${kw}|${from}|${to}`);
  const [voiding, setVoiding] = useState<InvoiceRow | null>(null);
  const [discounting, setDiscounting] = useState<InvoiceRow | null>(null);
  return (
    <>
    <Panel
      q={q}
      cols={9}
      empty={!d?.items.length}
      toolbar={<>{bar}<SearchInput value={keyword} onChange={setKeyword} placeholder="Tìm mã hóa đơn, bàn…" className="w-full sm:w-[240px]" /></>}
      summary={d ? <>{formatNumber(d.count)} hóa đơn · đã thu <Big>{formatCurrency(d.paidTotal)}</Big></> : null}
    >
      {/* Màn hẹp: bớt khoảng đệm giữa các ô để đủ chỗ cho cột Tổng và nút. */}
      <div className="max-xl:[&_td]:px-2.5 max-xl:[&_th]:px-2.5 max-xl:[&_td:first-child]:pl-4 max-xl:[&_th:first-child]:pl-4 max-xl:[&_td:last-child]:pr-3 max-xl:[&_th:last-child]:pr-3">
      <DataTable minWidth={600}>
        <thead><tr><Th>Mã</Th><Th className={WIDE}>Bàn · đơn</Th><Th className={WIDEST}>Lập lúc</Th><Th>Thu lúc</Th><Th>Hình thức</Th><Th className={WIDE}>Thu ngân</Th><Th className="text-right">Tổng</Th><Th>Trạng thái</Th><Th><span className="sr-only">Thao tác</span></Th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="group">
              <Td className="whitespace-nowrap font-mono">
                {r.code}
                <span className={cn(NARROW_SUB, 'font-sans')}>{r.tableCode} · {r.orderCode}</span>
              </Td>
              <Td className={cn(WIDE, 'whitespace-nowrap')}>{r.tableCode} · <span className="font-mono text-[var(--text-secondary)]">{r.orderCode}</span></Td>
              <Td className={cn(WIDEST, 'whitespace-nowrap')}>{formatDateTime(r.createdAt)}</Td>
              <Td className="whitespace-nowrap">
                {r.paidAt ? formatDateTime(r.paidAt) : '—'}
                <span className={cn(SUB, '2xl:hidden')}>Lập {sameDay(r.createdAt, r.paidAt) ? formatTime(r.createdAt) : formatDateTime(r.createdAt)}</span>
              </Td>
              <Td>
                {r.methods.length ? r.methods.map((m, i) => <Fragment key={m}>{i ? ', ' : ''}<span className="whitespace-nowrap">{PAY_METHOD_LABEL[m]}</span></Fragment>) : '—'}
                {r.cashierName ? <span className={cn(NARROW_SUB, 'whitespace-nowrap')}>{r.cashierName}</span> : null}
              </Td>
              <Td className={cn(WIDE, 'whitespace-nowrap')}>{r.cashierName ?? '—'}</Td>
              <Td className="text-right">
                {money(r.total)}
                {r.discount > 0 ? (
                  <span className={cn(SUB, 'whitespace-nowrap')} title={r.discountApprovedBy ? `Quản lý duyệt: ${r.discountApprovedBy}` : 'Thu ngân tự giảm trong mức cho phép'}>
                    Giảm {money(r.discount)}{r.discountApprovedBy ? <> · duyệt: {r.discountApprovedBy}</> : null}
                  </span>
                ) : null}
              </Td>
              <Td className="whitespace-nowrap"><Badge variant={INVOICE_STATUS[r.status].variant}>{INVOICE_STATUS[r.status].label}</Badge></Td>
              <Td className="text-right">
                {r.status === 'paid' ? (
                  <Button size="sm" variant="ghost" className={QUIET_ACTION} aria-label={`Hủy hóa đơn ${r.code}`} leadingIcon={<Ban size={14} />} onClick={() => setVoiding(r)}><span className="hidden xl:inline">Hủy</span></Button>
                ) : r.status === 'unpaid' ? (
                  <Button size="sm" variant="ghost" aria-label={`Giảm giá hóa đơn ${r.code}`} leadingIcon={<Percent size={14} />} onClick={() => setDiscounting(r)}><span className="hidden xl:inline">Giảm giá</span></Button>
                ) : null}
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      </div>
      {pager('hóa đơn')}
    </Panel>
    {voiding ? <VoidInvoiceDialog invoice={voiding} onClose={() => setVoiding(null)} /> : null}
    {discounting ? <DiscountInvoiceDialog invoice={discounting} onClose={() => setDiscounting(null)} /> : null}
    </>
  );
}

/** KT-08: Quản lý giảm giá hóa đơn chưa thanh toán — không giới hạn %, bắt buộc lý do (thu ngân chỉ tự giảm tới mức cấu hình). */
function DiscountInvoiceDialog({ invoice, onClose }: { invoice: InvoiceRow; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const value = Number(amount.replace(/\D/g, '')) || 0;
  const mutation = useApiMutation(() => discountInvoiceAsManager(invoice.id, value, reason), {
    invalidate: [['quan-ly', 'invoices']],
    success: (r) => (r.discount > 0 ? `Đã giảm ${formatCurrency(r.discount)} — ${r.code} còn ${formatCurrency(r.total)}` : `Đã bỏ giảm giá ${r.code}`),
    onFieldErrors: setErrors,
    onSuccess: onClose,
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Giảm giá hóa đơn ${invoice.code}`}
      description={`Bàn ${invoice.tableCode} · tổng hiện tại ${formatCurrency(invoice.total)}. Số tiền giảm tính trên tạm tính (thay mức giảm cũ nếu có); nhập 0 để bỏ giảm giá.`}
      cancelLabel="Đóng"
      confirmLabel="Áp dụng"
      loading={mutation.isPending}
      onConfirm={() => {
        if (value > 0 && reason.trim().length < 5) {
          setErrors({ reason: 'Vui lòng nhập lý do giảm giá (ít nhất 5 ký tự)' });
          return;
        }
        mutation.mutate(undefined);
      }}
    >
      <div className="space-y-3">
        <Field label="Số tiền giảm" htmlFor="inv-discount" required error={errors.amount}>
          <TextInput
            id="inv-discount"
            inputMode="numeric"
            value={value ? value.toLocaleString('vi-VN') : amount === '0' ? '0' : ''}
            invalid={Boolean(errors.amount)}
            onChange={(e) => {
              setAmount(e.target.value.replace(/\D/g, '') || '');
              setErrors({});
            }}
          />
        </Field>
        <Field label="Lý do" htmlFor="inv-discount-reason" required error={errors.reason}>
          <TextInput
            id="inv-discount-reason"
            maxLength={250}
            value={reason}
            invalid={Boolean(errors.reason)}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors({});
            }}
            placeholder="VD: Khách VIP, sự cố phục vụ"
          />
        </Field>
      </div>
    </ConfirmDialog>
  );
}

/** KT-03: Quản lý hủy hóa đơn đã thanh toán — bắt buộc lý do; đơn mở lại để thu ngân lập hóa đơn đúng rồi thu lại. */
function VoidInvoiceDialog({ invoice, onClose }: { invoice: InvoiceRow; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    setReason('');
    setError('');
  }, [invoice.id]);
  const mutation = useApiMutation(() => voidPaidInvoice(invoice.id, reason), {
    invalidate: [['quan-ly', 'invoices']],
    success: () => `Đã hủy hóa đơn ${invoice.code}. Thu ngân đã được báo để thu lại.`,
    onFieldErrors: (f) => setError(f.reason ?? Object.values(f)[0] ?? ''),
    onSuccess: onClose,
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Hủy hóa đơn ${invoice.code}?`}
      description={`Hóa đơn ${formatCurrency(invoice.total)} của bàn ${invoice.tableCode} đã thanh toán sẽ chuyển sang "Đã hủy" và không còn tính vào doanh thu. Đơn mở lại để thu ngân lập hóa đơn đúng rồi thu lại. Bàn đang có khách khác thì không hủy được.`}
      cancelLabel="Đóng"
      confirmLabel="Hủy hóa đơn"
      loading={mutation.isPending}
      onConfirm={() => {
        if (reason.trim().length < 5) {
          setError('Vui lòng nhập lý do hủy (ít nhất 5 ký tự)');
          return;
        }
        mutation.mutate(undefined);
      }}
    >
      <Field label="Lý do hủy" htmlFor="inv-void" required error={error} hint={charHint(reason.length, 300)}>
        <TextArea
          id="inv-void"
          rows={2}
          maxLength={300}
          value={reason}
          invalid={Boolean(error)}
          onChange={(e) => {
            setReason(e.target.value);
            setError('');
          }}
          placeholder="VD: Thu nhầm hình thức (chuyển khoản ghi thành tiền mặt)"
        />
      </Field>
    </ConfirmDialog>
  );
}

/* ---------------------------------------------------------------- Món hủy */

const CANCEL_SOURCE: Record<string, string> = { customer: 'Khách', cashier: 'Thu ngân', kitchen: 'Bếp', waiter: 'Phục vụ' };

function CancelledTab({ range: { from, to }, bar }: RangeProps) {
  const q = useQuery({ queryKey: ['quan-ly', 'cancelled', from, to], queryFn: () => getCancelledItems({ from, to }) });
  const d = q.data;
  return (
    <Panel
      q={q}
      cols={7}
      empty={!d?.items.length}
      toolbar={bar}
      summary={d ? (
        <>
          {formatNumber(d.count)} món hủy · trị giá <Big>{formatCurrency(d.totalAmount)}</Big>
          {d.afterStartCount ? (
            <> · <span className="text-[var(--danger)]">hủy sau khi bếp làm: {formatNumber(d.afterStartCount)} món ({formatCurrency(d.afterStartAmount)}), nguyên liệu hao hụt <b className="font-mono">{formatCurrency(d.wasteCost)}</b></span></>
          ) : null}
        </>
      ) : null}
    >
      <DataTable minWidth={600}>
        <thead><tr><Th>Hủy lúc</Th><Th className={WIDE}>Bàn · đơn</Th><Th>Món</Th><Th className="text-right">SL</Th><Th className="text-right">Tiền</Th><Th className={WIDE}>Ai hủy</Th><Th>Lý do</Th></tr></thead>
        <tbody>
          {d?.items.map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap">
                {formatDateTime(r.cancelledAt)}
                <span className={NARROW_SUB}>{r.tableCode} · <span className="font-mono">{r.orderCode}</span></span>
              </Td>
              <Td className={cn(WIDE, 'whitespace-nowrap')}>{r.tableCode} · <span className="font-mono text-[var(--text-secondary)]">{r.orderCode}</span></Td>
              <Td className="font-medium">
                {r.dishName}
                {r.stage ? (
                  <span className="mt-0.5 block text-[12.5px] font-normal text-[var(--danger)]">
                    {r.stage === 'cooking' ? 'Hủy lúc bếp đang làm' : 'Hủy sau khi bếp làm xong'}{r.wasteCost ? ` · hao hụt ${formatCurrency(r.wasteCost)}` : ''}
                  </span>
                ) : null}
              </Td>
              <Td className="text-right font-mono">{r.quantity}</Td>
              <Td className="text-right">{money(r.amount)}</Td>
              <Td className={WIDE}>{CANCEL_SOURCE[r.source ?? ''] ?? '—'}{r.cancelledBy ? <span className="text-[var(--text-secondary)]"> · {r.cancelledBy}</span> : null}</Td>
              <Td className="max-w-[220px] xl:max-w-[280px]">
                <span className="block truncate" title={r.reason}>{r.reason || '—'}</span>
                <span className={cn(NARROW_SUB, 'truncate')}>{CANCEL_SOURCE[r.source ?? ''] ?? '—'}{r.cancelledBy ? ` · ${r.cancelledBy}` : ''}</span>
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Panel>
  );
}

/* ---------------------------------------------------------------- Chấm công */

function AttendanceTab({ range: { from, to }, bar }: RangeProps) {
  const q = useQuery({ queryKey: ['quan-ly', 'attendance', from, to], queryFn: () => getAttendance({ from, to }) });
  const d = q.data;
  const { rows, pager } = usePaged(d?.items, `${from}|${to}`);
  return (
    <Panel
      q={q}
      cols={7}
      empty={!d?.items.length}
      toolbar={bar}
      summary={d ? <>Tổng <Big>{formatNumber(d.totalHours)}</Big> giờ công{d.missingOutCount ? <span className="text-[var(--warning)]"> · {d.missingOutCount} lượt thiếu giờ ra</span> : null}</> : null}
    >
      <DataTable minWidth={600}>
        <thead><tr><Th>Ngày</Th><Th>Nhân viên</Th><Th>Vào</Th><Th>Ra</Th><Th className="text-right">Giờ</Th><Th className={WIDE}>Nguồn</Th><Th>Ghi chú</Th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap">
                {formatDateOnly(r.date)}
                <span className={NARROW_SUB}>{r.source === 'camera' ? 'Khuôn mặt' : r.source === 'excel' ? 'File Excel' : 'Nhập tay'}</span>
              </Td>
              <Td>
                <span className="whitespace-nowrap">{r.userName}</span>
                <span className="block text-[12.5px] text-[var(--text-secondary)] xl:inline xl:text-[length:inherit]"><span className="hidden xl:inline"> · </span>{r.roleName}</span>
              </Td>
              <Td className="font-mono">{r.checkIn}</Td>
              <Td className="font-mono">{r.checkOut ?? <span className="text-[var(--warning)]">Thiếu</span>}</Td>
              <Td className="text-right font-mono">{formatNumber(r.hours)}</Td>
              <Td className={WIDE}>{r.source === 'camera' ? 'Khuôn mặt' : r.source === 'excel' ? 'File Excel' : 'Nhập tay'}</Td>
              <Td className="max-w-[160px] truncate xl:max-w-[240px]" title={r.note}>{r.note || '—'}</Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      {pager('lượt chấm công')}
    </Panel>
  );
}

/* ---------------------------------------------------------------- Bảng lương */

function PayrollTab() {
  const periods = useQuery({ queryKey: ['quan-ly', 'payroll'], queryFn: getPayrollPeriods });
  const [picked, setPicked] = useState('');
  const id = picked || periods.data?.[0]?.id || '';
  const q = useQuery({ queryKey: ['quan-ly', 'payroll', id], queryFn: () => getPayroll(id), enabled: Boolean(id) });
  const d = q.data;
  const [confirmClose, setConfirmClose] = useState(false);
  // KT-07: chỉ Quản lý chốt kỳ lương (thu ngân lập, tính, nhập phụ cấp / khấu trừ).
  const close = useApiMutation(() => closePayroll(id), {
    invalidate: [['quan-ly', 'payroll']],
    success: (r) => `Đã chốt bảng lương ${r.period.name}`,
    onSuccess: () => setConfirmClose(false),
  });
  if (periods.data && periods.data.length === 0) {
    return <Card padded><EmptyState icon={Eye} title="Chưa có kỳ lương nào" description="Thu ngân tạo kỳ lương ở Cổng nhân viên → Bảng lương." /></Card>;
  }
  return (
    <Panel
      q={periods.isError ? periods : { ...q, data: id ? q.data : undefined }}
      cols={8}
      empty={!d?.lines.length}
      toolbar={
        <>
          <SelectInput
            aria-label="Kỳ lương"
            value={id}
            onChange={(e) => setPicked(e.target.value)}
            options={(periods.data ?? []).map((p) => ({ value: p.id, label: `${p.name}${p.status === 'closed' ? ' · đã chốt' : ' · nháp'}` }))}
            className="w-full sm:w-[280px]"
          />
          {d?.period.status === 'draft' ? (
            <Button leadingIcon={<Lock size={15} />} onClick={() => setConfirmClose(true)}>Chốt kỳ lương</Button>
          ) : null}
          <ConfirmDialog
            open={confirmClose}
            onOpenChange={setConfirmClose}
            tone="primary"
            title={d ? `Chốt bảng lương ${d.period.name}?` : 'Chốt bảng lương?'}
            description={d ? <>{d.lines.length} nhân viên · thực lĩnh <b>{formatCurrency(d.total)}</b>. Sau khi chốt, bảng lương và chấm công từ <b>{formatDateOnly(d.period.startDate)}</b> đến <b>{formatDateOnly(d.period.endDate)}</b> không sửa được.</> : null}
            confirmLabel="Chốt"
            loading={close.isPending}
            onConfirm={() => close.mutate(undefined)}
          />
        </>
      }
      summary={d ? <>{d.lines.length} nhân viên · {formatNumber(d.totalHours)} giờ · thực lĩnh <Big>{formatCurrency(d.total)}</Big>{d.period.status === 'draft' ? <span className="text-[var(--warning)]"> · kỳ chưa chốt, số liệu có thể đổi</span> : null}</> : null}
    >
      <DataTable minWidth={600}>
        <thead><tr><Th>Nhân viên</Th><Th className="text-right">Giờ</Th><Th className={cn(WIDE, 'text-right')}>Lương giờ</Th><Th className="text-right">Lương cơ bản</Th><Th className="text-right">Phụ cấp</Th><Th className="text-right">Khấu trừ</Th><Th className="text-right">Thực lĩnh</Th><Th className={WIDE}>Ghi chú</Th></tr></thead>
        <tbody>
          {d?.lines.map((l) => (
            <tr key={l.userId}>
              <Td>
                <span>{l.userName}</span>
                <span className="block text-[12.5px] text-[var(--text-secondary)] xl:inline xl:text-[length:inherit]"><span className="hidden xl:inline"> · </span>{l.roleName ?? '—'}</span>
                {l.note ? <span className={cn(NARROW_SUB, 'max-w-[140px] truncate')} title={l.note}>{l.note}</span> : null}
              </Td>
              <Td className="whitespace-nowrap text-right font-mono">
                {formatNumber(l.hours)}
                <span className={cn(NARROW_SUB, 'font-sans')}>× {money(l.hourlyRate)}</span>
              </Td>
              <Td className={cn(WIDE, 'text-right')}>{money(l.hourlyRate)}</Td>
              <Td className="text-right">{money(l.baseSalary)}</Td>
              <Td className="text-right">{money(l.allowance)}</Td>
              <Td className="text-right">{money(l.deduction)}</Td>
              <Td className="text-right font-semibold">{money(l.total)}</Td>
              <Td className={cn(WIDE, 'max-w-[220px] truncate')} title={l.note}>{l.note || '—'}</Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Panel>
  );
}

/* ---------------------------------------------------------------- Tồn kho */

function StockTab() {
  const [keyword, setKeyword] = useState('');
  const [stock, setStock] = useState<'all' | 'low' | 'out'>('all');
  const [page, setPage] = useState(1);
  const kw = useDebounced(keyword, 300);
  const q = useQuery({
    queryKey: ['quan-ly', 'stock', kw, stock, page],
    queryFn: () => getIngredients({ keyword: kw, group: '', status: 'active', stock, page }),
  });
  const d = q.data;
  return (
    <Panel
      q={q}
      cols={7}
      empty={!d?.items.length}
      toolbar={
        <>
          <SearchInput value={keyword} onChange={(v) => { setKeyword(v); setPage(1); }} placeholder="Tìm nguyên liệu…" className="w-full sm:w-[260px]" />
          <SelectInput aria-label="Tình trạng tồn" value={stock} onChange={(e) => { setStock(e.target.value as typeof stock); setPage(1); }} options={[{ value: 'all', label: 'Mọi tình trạng' }, { value: 'low', label: 'Sắp hết' }, { value: 'out', label: 'Hết hàng' }]} className="w-full sm:w-[180px]" />
        </>
      }
    >
      <DataTable minWidth={600}>
        <thead><tr><Th className={WIDE}>Mã</Th><Th>Nguyên liệu</Th><Th className={WIDE}>Nhóm</Th><Th className="text-right">Tồn</Th><Th className="text-right">Mức tối thiểu</Th><Th className="text-right">Giá vốn / đơn vị</Th><Th>Tình trạng</Th></tr></thead>
        <tbody>
          {d?.items.map((i) => (
            <tr key={i.id}>
              <Td className={cn(WIDE, 'font-mono')}>{i.code}</Td>
              <Td className="font-medium">
                {i.name}
                <span className={cn(NARROW_SUB, 'font-normal')}><span className="font-mono">{i.code}</span> · {INGREDIENT_GROUPS[i.group]}</span>
              </Td>
              <Td className={WIDE}>{INGREDIENT_GROUPS[i.group]}</Td>
              <Td className="text-right font-mono">{formatNumber(i.onHand)} {i.unit}</Td>
              <Td className="text-right font-mono">{formatNumber(i.minLevel)} {i.unit}</Td>
              <Td className="text-right">{i.avgCost == null ? '—' : money(i.avgCost)}</Td>
              <Td>{i.stockLevel ? <Badge variant={STOCK_LEVEL[i.stockLevel].variant}>{STOCK_LEVEL[i.stockLevel].label}</Badge> : '—'}</Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      {d ? <Pagination page={d.page} pageCount={d.pageCount} total={d.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="nguyên liệu" /> : null}
    </Panel>
  );
}

/* ---------------------------------------------------------------- Phiếu mua */

function PurchasesTab({ range: { from, to }, bar }: RangeProps) {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['quan-ly', 'purchases', from, to, page],
    queryFn: () => getPurchaseOrders({ keyword: '', supplierId: '', status: 'all', payment: 'all', from, to, page }),
  });
  const d = q.data;
  return (
    <Panel
      q={q}
      cols={8}
      empty={!d?.items.length}
      toolbar={bar}
      summary={d ? <>{formatNumber(d.total)} phiếu mua · tổng <Big>{formatCurrency(d.totalValue)}</Big> · còn nợ nhà cung cấp <Big>{formatCurrency(d.totalDebt)}</Big> <span className="text-[12.5px] text-[var(--text-muted)]">(không tính phiếu nháp và đã hủy)</span></> : null}
    >
      <DataTable minWidth={600}>
        <thead><tr><Th>Mã</Th><Th>Nhà cung cấp</Th><Th className={WIDE}>Ngày đặt</Th><Th>Dự kiến nhận</Th><Th className="text-right">Tổng</Th><Th className={cn(WIDE, 'text-right')}>Còn nợ</Th><Th>Trạng thái</Th><Th className={WIDE}>Thanh toán</Th></tr></thead>
        <tbody>
          {d?.items.map((p) => {
            const st = purchaseStatusLabel(p.status, p.receiveStatus);
            return (
              <tr key={p.id}>
                <Td className="whitespace-nowrap font-mono">
                  {p.code}
                  <span className={cn(NARROW_SUB, 'font-sans')}>Đặt {p.orderDate ? formatDateOnly(p.orderDate) : '—'}</span>
                </Td>
                <Td>{p.supplierName}</Td>
                <Td className={cn(WIDE, 'whitespace-nowrap')}>{p.orderDate ? formatDateOnly(p.orderDate) : '—'}</Td>
                <Td className={cn('whitespace-nowrap', p.late && 'font-semibold text-[var(--danger)]')}>{p.expectedDate ? formatDateOnly(p.expectedDate) : '—'}{p.late ? ' · trễ' : ''}</Td>
                <Td className="text-right">
                  {money(p.total)}
                  {p.debt > 0 ? <span className={NARROW_SUB}>nợ {money(p.debt)}</span> : null}
                </Td>
                <Td className={cn(WIDE, 'text-right')}>{money(p.debt)}</Td>
                <Td>
                  <Badge variant={st.variant}>{st.label}</Badge>
                  {p.paymentStatus ? <span className="mt-1 block xl:hidden"><Badge variant={PAYMENT_STATUS[p.paymentStatus].variant}>{PAYMENT_STATUS[p.paymentStatus].label}</Badge></span> : null}
                </Td>
                <Td className={WIDE}>{p.paymentStatus ? <Badge variant={PAYMENT_STATUS[p.paymentStatus].variant}>{PAYMENT_STATUS[p.paymentStatus].label}</Badge> : '—'}</Td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      {d ? <Pagination page={d.page} pageCount={d.pageCount} total={d.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="phiếu" /> : null}
    </Panel>
  );
}

/* ---------------------------------------------------------------- Phiếu xuất (#9: Quản lý hủy được) */

function IssuesTab({ range: { from, to }, bar }: RangeProps) {
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['quan-ly', 'issues', from, to, page],
    queryFn: () => getIssues({ keyword: '', reason: 'all', from, to, page }),
  });
  const d = q.data;
  return (
    <Panel
      q={q}
      cols={6}
      empty={!d?.items.length}
      toolbar={bar}
      summary={d ? <>{formatNumber(d.total)} phiếu xuất · giá trị <Big>{formatCurrency(d.totalValue)}</Big> <span className="text-[12.5px] text-[var(--text-muted)]">(không tính phiếu đã hủy)</span></> : null}
    >
      <DataTable minWidth={600}>
        <thead><tr><Th>Mã<span className="xl:hidden"> · thời điểm</span></Th><Th className={WIDE}>Thời điểm</Th><Th>Lý do</Th><Th>Nguyên liệu</Th><Th className="text-right">Giá trị</Th><Th className={WIDE}>Người xuất</Th></tr></thead>
        <tbody>
          {d?.items.map((r) => (
            <tr key={r.id} {...rowLink(() => setOpenId(r.id))} className={cn('cursor-pointer transition-colors hover:bg-[var(--bg-hover)]', r.status === 'cancelled' && 'opacity-60')}>
              <Td className="whitespace-nowrap">
                {/* Bấm cả dòng để xem (như Lịch đặt bàn); mã phiếu là nút cho người dùng bàn phím. */}
                <button
                  type="button"
                  onClick={() => setOpenId(r.id)}
                  aria-label={`Xem phiếu xuất ${r.code}`}
                  className="rounded-[4px] font-mono font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                >
                  {r.code}
                </button>
                <span className={NARROW_SUB}>{formatDateTime(r.at)}</span>
              </Td>
              <Td className={cn(WIDE, 'whitespace-nowrap')}>{formatDateTime(r.at)}</Td>
              <Td>
                <Badge variant={ISSUE_REASON[r.reason].variant}>{ISSUE_REASON[r.reason].label}</Badge>
                {r.status === 'cancelled' ? <> <Badge variant="neutral">Đã hủy</Badge></> : null}
              </Td>
              <Td className="max-w-[200px] xl:max-w-[260px]">
                <span className="block truncate" title={r.itemNames}>{r.itemNames}</span>
                <span className={NARROW_SUB}>{r.by}</span>
              </Td>
              <Td className={`text-right${r.status === 'cancelled' ? ' line-through' : ''}`}>{money(r.value)}</Td>
              <Td className={cn(WIDE, 'whitespace-nowrap')}>{r.by}</Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      {d ? <Pagination page={d.page} pageCount={d.pageCount} total={d.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="phiếu" /> : null}
      <IssueModal id={openId} onClose={() => setOpenId(null)} />
    </Panel>
  );
}

function IssueModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  const q = useQuery({ queryKey: ['quan-ly', 'issues', 'detail', id], queryFn: () => getIssue(id!), enabled: Boolean(id), retry: false });
  const r = q.data;
  const [cancelOpen, setCancelOpen] = useState(false);
  return (
    <>
      <Modal
        open={Boolean(id) && !cancelOpen}
        onOpenChange={(o) => !o && onClose()}
        size="lg"
        title={r ? `Phiếu xuất ${r.code}` : 'Phiếu xuất'}
        footer={
          r && r.status === 'posted' && r.canCancel ? (
            <Button variant="danger" leadingIcon={<Ban size={15} />} onClick={() => setCancelOpen(true)}>Hủy phiếu xuất</Button>
          ) : null
        }
      >
        {q.isError ? (
          <BlockError message="Không tải được phiếu xuất" onRetry={() => void q.refetch()} />
        ) : !r ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="space-y-3 text-[13.5px]">
            <p className="text-[var(--text-secondary)]">
              {ISSUE_REASON[r.reason].label} · {formatDateTime(r.at)} · {r.by}{r.receiver ? ` · nhận: ${r.receiver}` : ''}{r.note ? ` · ${r.note}` : ''}
            </p>
            <IssueCancelInfo issue={r} />
            <DataTable minWidth={520}>
              <thead><tr><Th>Nguyên liệu</Th><Th className="text-right">Số lượng</Th><Th className="text-right">Giá trị</Th></tr></thead>
              <tbody>
                {r.lines.map((l) => (
                  <tr key={l.id}>
                    <Td>{l.ingredientName}</Td>
                    <Td className="text-right font-mono">{formatQty(l.qty, l.unit)}</Td>
                    <Td className="text-right">{money(l.value)}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        )}
      </Modal>
      {r ? (
        <CancelIssueDialog
          issue={r}
          open={cancelOpen}
          onClose={() => setCancelOpen(false)}
          invalidate={[['quan-ly', 'issues'], ['quan-ly', 'stock'], ['kho']]}
        />
      ) : null}
    </>
  );
}
