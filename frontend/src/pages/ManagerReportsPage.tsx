import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Ban, Eye, Lock, Percent } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { Skeleton } from '@/components/common/Skeleton';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Field, SearchInput, SelectInput, TextArea, TextInput } from '@/components/common/Form';
import { ConfirmDialog } from '@/components/common/Modal';
import { DataTable, PageHeader, PageTabs, Pagination, TableSkeleton, Td, Th, Toolbar } from '@/components/common/PageParts';
import { getInvoices } from '@/api/ordering';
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
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatDateOnly, formatDateTime } from '@/lib/labels';
import { toDateKey } from '@/lib/mock';

type Tab = 'invoices' | 'cancelled' | 'attendance' | 'payroll' | 'stock' | 'purchases' | 'issues';
const TABS: { value: Tab; label: string }[] = [
  { value: 'invoices', label: 'Hóa đơn' },
  { value: 'cancelled', label: 'Món hủy' },
  { value: 'attendance', label: 'Chấm công' },
  { value: 'payroll', label: 'Bảng lương' },
  { value: 'stock', label: 'Tồn kho' },
  { value: 'purchases', label: 'Phiếu mua' },
  { value: 'issues', label: 'Phiếu xuất' },
];

/**
 * #13 — /quan-ly/so-lieu: Quản lý CHỈ XEM số liệu của thu ngân và kho (hóa đơn, món hủy, chấm công, bảng lương, tồn kho,
 * phiếu mua, phiếu xuất). Không có nút thêm / sửa / xóa; máy chủ cũng chỉ mở GET cho Quản lý (SecurityConfig).
 * Ngoại lệ #9: Quản lý HỦY được phiếu xuất kho (thủ kho chỉ hủy phiếu mình lập trong hạn giờ).
 */
export default function ManagerReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'invoices') as Tab;
  return (
    <AppShell meta={{ label: 'Xem số liệu', parent: 'Vận hành' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader title="Xem số liệu" description="Chỉ xem — muốn sửa thì nhờ thu ngân (hóa đơn, chấm công, lương) hoặc quản lý kho (tồn kho, phiếu mua). Riêng phiếu xuất kho và hóa đơn đã thanh toán: Quản lý hủy được khi làm nhầm (kèm lý do)." />
        <PageTabs ariaLabel="Loại số liệu" items={TABS} value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} />
        {tab === 'invoices' ? <InvoicesTab /> : null}
        {tab === 'cancelled' ? <CancelledTab /> : null}
        {tab === 'attendance' ? <AttendanceTab /> : null}
        {tab === 'payroll' ? <PayrollTab /> : null}
        {tab === 'stock' ? <StockTab /> : null}
        {tab === 'purchases' ? <PurchasesTab /> : null}
        {tab === 'issues' ? <IssuesTab /> : null}
      </div>
    </AppShell>
  );
}

/* ---------------------------------------------------------------- Khung chung */

const daysAgo = (n: number) => toDateKey(new Date(Date.now() - n * 86_400_000));

function useRange(days: number) {
  const [from, setFrom] = useState(daysAgo(days - 1));
  const [to, setTo] = useState(daysAgo(0));
  const inputs = (
    <>
      <TextInput type="date" aria-label="Từ ngày" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="w-[150px]" />
      <span className="text-[var(--text-secondary)]">–</span>
      <TextInput type="date" aria-label="Đến ngày" value={to} min={from} max={daysAgo(0)} onChange={(e) => setTo(e.target.value)} className="w-[150px]" />
    </>
  );
  return { from, to, inputs };
}

function Panel({ q, toolbar, summary, empty, cols, children }: {
  q: { isError: boolean; data?: unknown; refetch: () => unknown; isFetching: boolean };
  toolbar?: ReactNode;
  summary?: ReactNode;
  empty: boolean;
  cols: number;
  children: ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      {toolbar ? <Toolbar>{toolbar}</Toolbar> : null}
      {summary ? <div className="border-b border-[var(--border)] px-5 py-2.5 text-[13.5px] text-[var(--text-secondary)]">{summary}</div> : null}
      {q.isError ? (
        <div className="p-5"><BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} /></div>
      ) : !q.data ? (
        <TableSkeleton cols={cols} />
      ) : empty ? (
        <div className="p-5"><EmptyState icon={Eye} title="Không có dữ liệu trong khoảng này" /></div>
      ) : (
        children
      )}
    </Card>
  );
}

const money = (n: number) => <span className="font-mono tabular-nums">{formatCurrency(n)}</span>;

/* ---------------------------------------------------------------- Hóa đơn */

function InvoicesTab() {
  const { from, to, inputs } = useRange(7);
  const [keyword, setKeyword] = useState('');
  const kw = useDebounced(keyword, 300);
  const q = useQuery({ queryKey: ['quan-ly', 'invoices', kw, from, to], queryFn: () => getInvoices({ keyword: kw, from, to }) });
  const d = q.data;
  const [voiding, setVoiding] = useState<InvoiceRow | null>(null);
  const [discounting, setDiscounting] = useState<InvoiceRow | null>(null);
  return (
    <>
    <Panel
      q={q}
      cols={9}
      empty={!d?.items.length}
      toolbar={<>{inputs}<SearchInput value={keyword} onChange={setKeyword} placeholder="Tìm mã hóa đơn, bàn…" className="w-full sm:w-[260px]" /></>}
      summary={d ? <>{formatNumber(d.count)} hóa đơn · đã thu <b className="text-[var(--text-primary)]">{formatCurrency(d.paidTotal)}</b></> : null}
    >
      <DataTable minWidth={940}>
        <thead><tr><Th>Mã</Th><Th>Bàn · đơn</Th><Th>Lập lúc</Th><Th>Thu lúc</Th><Th>Hình thức</Th><Th>Thu ngân</Th><Th className="text-right">Tổng</Th><Th>Trạng thái</Th><Th><span className="sr-only">Thao tác</span></Th></tr></thead>
        <tbody>
          {d?.items.map((r) => (
            <tr key={r.id}>
              <Td className="font-mono">{r.code}</Td>
              <Td>{r.tableCode} · <span className="font-mono text-[var(--text-secondary)]">{r.orderCode}</span></Td>
              <Td>{formatDateTime(r.createdAt)}</Td>
              <Td>{r.paidAt ? formatDateTime(r.paidAt) : '—'}</Td>
              <Td>{r.methods.map((m) => PAY_METHOD_LABEL[m]).join(', ') || '—'}</Td>
              <Td>{r.cashierName ?? '—'}</Td>
              <Td className="text-right">{money(r.total)}</Td>
              <Td><Badge variant={INVOICE_STATUS[r.status].variant}>{INVOICE_STATUS[r.status].label}</Badge></Td>
              <Td className="text-right">
                {r.status === 'paid' ? (
                  <Button size="sm" variant="ghost" leadingIcon={<Ban size={14} />} onClick={() => setVoiding(r)}>Hủy</Button>
                ) : r.status === 'unpaid' ? (
                  <Button size="sm" variant="ghost" leadingIcon={<Percent size={14} />} onClick={() => setDiscounting(r)}>Giảm giá</Button>
                ) : null}
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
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
      <Field label="Lý do hủy" htmlFor="inv-void" required error={error} hint={`${reason.length}/300 ký tự`}>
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

function CancelledTab() {
  const { from, to, inputs } = useRange(7);
  const q = useQuery({ queryKey: ['quan-ly', 'cancelled', from, to], queryFn: () => getCancelledItems({ from, to }) });
  const d = q.data;
  return (
    <Panel
      q={q}
      cols={7}
      empty={!d?.items.length}
      toolbar={inputs}
      summary={d ? <>{formatNumber(d.count)} món hủy · trị giá <b className="text-[var(--text-primary)]">{formatCurrency(d.totalAmount)}</b></> : null}
    >
      <DataTable minWidth={900}>
        <thead><tr><Th>Hủy lúc</Th><Th>Bàn · đơn</Th><Th>Món</Th><Th className="text-right">SL</Th><Th className="text-right">Tiền</Th><Th>Ai hủy</Th><Th>Lý do</Th></tr></thead>
        <tbody>
          {d?.items.map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap">{formatDateTime(r.cancelledAt)}</Td>
              <Td>{r.tableCode} · <span className="font-mono text-[var(--text-secondary)]">{r.orderCode}</span></Td>
              <Td className="font-medium">{r.dishName}</Td>
              <Td className="text-right font-mono">{r.quantity}</Td>
              <Td className="text-right">{money(r.amount)}</Td>
              <Td>{CANCEL_SOURCE[r.source ?? ''] ?? '—'}{r.cancelledBy ? <span className="text-[var(--text-secondary)]"> · {r.cancelledBy}</span> : null}</Td>
              <Td className="max-w-[280px] truncate" title={r.reason}>{r.reason || '—'}</Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Panel>
  );
}

/* ---------------------------------------------------------------- Chấm công */

function AttendanceTab() {
  const { from, to, inputs } = useRange(7);
  const q = useQuery({ queryKey: ['quan-ly', 'attendance', from, to], queryFn: () => getAttendance({ from, to }) });
  const d = q.data;
  return (
    <Panel
      q={q}
      cols={6}
      empty={!d?.items.length}
      toolbar={inputs}
      summary={d ? <>Tổng {formatNumber(d.totalHours)} giờ công{d.missingOutCount ? <span className="text-[var(--warning)]"> · {d.missingOutCount} lượt thiếu giờ ra</span> : null}</> : null}
    >
      <DataTable minWidth={820}>
        <thead><tr><Th>Ngày</Th><Th>Nhân viên</Th><Th>Vào</Th><Th>Ra</Th><Th className="text-right">Giờ</Th><Th>Nguồn</Th><Th>Ghi chú</Th></tr></thead>
        <tbody>
          {d?.items.map((r) => (
            <tr key={r.id}>
              <Td>{formatDateOnly(r.date)}</Td>
              <Td>{r.userName} <span className="text-[var(--text-secondary)]">· {r.roleName}</span></Td>
              <Td className="font-mono">{r.checkIn}</Td>
              <Td className="font-mono">{r.checkOut ?? <span className="text-[var(--warning)]">Thiếu</span>}</Td>
              <Td className="text-right font-mono">{formatNumber(r.hours)}</Td>
              <Td>{r.source === 'camera' ? 'Khuôn mặt' : r.source === 'excel' ? 'File Excel' : 'Nhập tay'}</Td>
              <Td className="max-w-[240px] truncate" title={r.note}>{r.note || '—'}</Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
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
      cols={7}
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
      summary={d ? <>{d.lines.length} nhân viên · {formatNumber(d.totalHours)} giờ · thực lĩnh <b className="text-[var(--text-primary)]">{formatCurrency(d.total)}</b>{d.period.status === 'draft' ? <span className="text-[var(--warning)]"> · kỳ chưa chốt, số liệu có thể đổi</span> : null}</> : null}
    >
      <DataTable minWidth={860}>
        <thead><tr><Th>Nhân viên</Th><Th className="text-right">Giờ</Th><Th className="text-right">Lương giờ</Th><Th className="text-right">Lương cơ bản</Th><Th className="text-right">Phụ cấp</Th><Th className="text-right">Khấu trừ</Th><Th className="text-right">Thực lĩnh</Th><Th>Ghi chú</Th></tr></thead>
        <tbody>
          {d?.lines.map((l) => (
            <tr key={l.userId}>
              <Td>{l.userName} <span className="text-[var(--text-secondary)]">· {l.roleName ?? '—'}</span></Td>
              <Td className="text-right font-mono">{formatNumber(l.hours)}</Td>
              <Td className="text-right">{money(l.hourlyRate)}</Td>
              <Td className="text-right">{money(l.baseSalary)}</Td>
              <Td className="text-right">{money(l.allowance)}</Td>
              <Td className="text-right">{money(l.deduction)}</Td>
              <Td className="text-right font-semibold">{money(l.total)}</Td>
              <Td className="max-w-[220px] truncate" title={l.note}>{l.note || '—'}</Td>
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
      cols={6}
      empty={!d?.items.length}
      toolbar={
        <>
          <SearchInput value={keyword} onChange={(v) => { setKeyword(v); setPage(1); }} placeholder="Tìm nguyên liệu…" className="w-full sm:w-[260px]" />
          <SelectInput aria-label="Tình trạng tồn" value={stock} onChange={(e) => { setStock(e.target.value as typeof stock); setPage(1); }} options={[{ value: 'all', label: 'Mọi tình trạng' }, { value: 'low', label: 'Sắp hết' }, { value: 'out', label: 'Hết hàng' }]} className="w-full sm:w-[180px]" />
        </>
      }
    >
      <DataTable minWidth={760}>
        <thead><tr><Th>Mã</Th><Th>Nguyên liệu</Th><Th>Nhóm</Th><Th className="text-right">Tồn</Th><Th className="text-right">Mức tối thiểu</Th><Th className="text-right">Giá vốn / đơn vị</Th><Th>Tình trạng</Th></tr></thead>
        <tbody>
          {d?.items.map((i) => (
            <tr key={i.id}>
              <Td className="font-mono">{i.code}</Td>
              <Td className="font-medium">{i.name}</Td>
              <Td>{INGREDIENT_GROUPS[i.group]}</Td>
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

function PurchasesTab() {
  const { from, to, inputs } = useRange(30);
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['quan-ly', 'purchases', from, to, page],
    queryFn: () => getPurchaseOrders({ keyword: '', supplierId: '', status: 'all', payment: 'all', from, to, page }),
  });
  const d = q.data;
  return (
    <Panel q={q} cols={7} empty={!d?.items.length} toolbar={inputs}>
      <DataTable minWidth={900}>
        <thead><tr><Th>Mã</Th><Th>Nhà cung cấp</Th><Th>Ngày đặt</Th><Th>Dự kiến nhận</Th><Th className="text-right">Tổng</Th><Th className="text-right">Còn nợ</Th><Th>Trạng thái</Th><Th>Thanh toán</Th></tr></thead>
        <tbody>
          {d?.items.map((p) => {
            const st = purchaseStatusLabel(p.status, p.receiveStatus);
            return (
              <tr key={p.id}>
                <Td className="font-mono">{p.code}</Td>
                <Td>{p.supplierName}</Td>
                <Td>{p.orderDate ? formatDateOnly(p.orderDate) : '—'}</Td>
                <Td className={p.late ? 'font-semibold text-[var(--danger)]' : undefined}>{p.expectedDate ? formatDateOnly(p.expectedDate) : '—'}{p.late ? ' · trễ' : ''}</Td>
                <Td className="text-right">{money(p.total)}</Td>
                <Td className="text-right">{money(p.debt)}</Td>
                <Td><Badge variant={st.variant}>{st.label}</Badge></Td>
                <Td>{p.paymentStatus ? <Badge variant={PAYMENT_STATUS[p.paymentStatus].variant}>{PAYMENT_STATUS[p.paymentStatus].label}</Badge> : '—'}</Td>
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

function IssuesTab() {
  const { from, to, inputs } = useRange(30);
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
      cols={7}
      empty={!d?.items.length}
      toolbar={inputs}
      summary={d ? <>{formatNumber(d.total)} phiếu xuất · giá trị (không tính phiếu đã hủy) <b className="text-[var(--text-primary)]">{formatCurrency(d.totalValue)}</b></> : null}
    >
      <DataTable minWidth={900}>
        <thead><tr><Th>Mã</Th><Th>Thời điểm</Th><Th>Lý do</Th><Th>Nguyên liệu</Th><Th className="text-right">Giá trị</Th><Th>Người xuất</Th><Th className="text-right"><span className="sr-only">Thao tác</span></Th></tr></thead>
        <tbody>
          {d?.items.map((r) => (
            <tr key={r.id} className={r.status === 'cancelled' ? 'opacity-60' : undefined}>
              <Td className="font-mono">{r.code}</Td>
              <Td className="whitespace-nowrap">{formatDateTime(r.at)}</Td>
              <Td>
                <Badge variant={ISSUE_REASON[r.reason].variant}>{ISSUE_REASON[r.reason].label}</Badge>
                {r.status === 'cancelled' ? <> <Badge variant="neutral">Đã hủy</Badge></> : null}
              </Td>
              <Td className="max-w-[260px] truncate" title={r.itemNames}>{r.itemNames}</Td>
              <Td className={`text-right${r.status === 'cancelled' ? ' line-through' : ''}`}>{money(r.value)}</Td>
              <Td>{r.by}</Td>
              <Td className="text-right"><Button size="sm" variant="outline" onClick={() => setOpenId(r.id)}>Xem</Button></Td>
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
