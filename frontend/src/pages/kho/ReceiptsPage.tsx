import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Ban, Layers, PackageCheck, PackagePlus, PackageSearch } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState, FilteredEmpty } from '@/components/common/EmptyState';
import { FilterChips } from '@/components/common/FilterChips';
import { Field, SearchInput, TextArea, TextInput } from '@/components/common/Form';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import { ConfirmDialog } from '@/components/common/Modal';
import { DataTable, PageHeader, Pagination, StatTile, TableSkeleton, Td, Th, Toolbar, rowLink } from '@/components/common/PageParts';
import { Skeleton } from '@/components/common/Skeleton';
import { WAREHOUSE_PAGE_SIZE } from '@/api/warehouse-ingredients';
import { cancelReceipt } from '@/api/warehouse-receipts';
import { useReceipt, useReceipts, wk } from '@/features/warehouse/queries';
import { formatQty, RECEIPT_KIND } from '@/features/warehouse/labels';
import { CancelledNote, dateKeyOffset, InfoItem } from '@/features/warehouse/parts';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useDebounced } from '@/hooks/use-debounced';
import { charHint, formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
import { BusinessError } from '@/lib/common';
import type { ReceiptDetail, ReceiptKind } from '@/types';

const KINDS = Object.keys(RECEIPT_KIND) as ReceiptKind[];
const dayDiff = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);

function StatusBadge({ status }: { status: 'posted' | 'cancelled' }) {
  return <Badge variant={status === 'posted' ? 'accent' : 'danger'}>{status === 'posted' ? 'Đã nhập kho' : 'Đã hủy'}</Badge>;
}

/** UC-KHO-19: lịch sử nhập kho — trang chính của menu Nhập kho. */
export function ReceiptsPage() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [filters, setFilters] = useState<Record<string, string | undefined>>({});
  const kind = (filters.kind ?? 'all') as ReceiptKind | 'all';
  const DEFAULT_FROM = dateKeyOffset(-29);
  const DEFAULT_TO = dateKeyOffset(0);
  const [from, setFrom] = useState(DEFAULT_FROM);
  const [to, setTo] = useState(DEFAULT_TO);
  const [page, setPage] = useState(1);
  const debounced = useDebounced(keyword);
  const rangeError = !from || !to ? 'Vui lòng chọn khoảng thời gian' : from > to ? 'Khoảng thời gian không hợp lệ' : dayDiff(from, to) >= 366 ? 'Khoảng thời gian tối đa 366 ngày' : '';
  // Đổi bộ lọc → về trang 1 ngay trong lúc vẽ (không chờ useEffect, tránh gọi trang cũ với bộ lọc mới).
  const filterKey = `${debounced}|${kind}|${from}|${to}`;
  const [prevKey, setPrevKey] = useState(filterKey);
  if (filterKey !== prevKey) {
    setPrevKey(filterKey);
    setPage(1);
  }
  const list = useReceipts({ keyword: debounced, kind, from, to, page: filterKey !== prevKey ? 1 : page }, !rangeError);
  const hasFilter = Boolean(keyword || kind !== 'all' || from !== DEFAULT_FROM || to !== DEFAULT_TO);
  const clearFilters = () => {
    setKeyword('');
    setFilters({});
    setFrom(DEFAULT_FROM);
    setTo(DEFAULT_TO);
  };

  return (
    <AppShell meta={{ label: 'Nhập kho' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Nhập kho"
          description="Lịch sử phiếu nhập: theo phiếu mua, nhập không phiếu, tồn ban đầu. Phiếu nhập không sửa, không xóa; chỉ hủy được phiếu vừa lập."
          actions={
            <>
              <Button variant="outline" leadingIcon={<PackagePlus size={15} />} onClick={() => navigate('/kho/nhap-kho/khong-phieu')}>Nhập không phiếu</Button>
              <Button leadingIcon={<PackageCheck size={15} />} onClick={() => navigate('/kho/nhap-kho/theo-phieu-mua')}>Nhận hàng theo phiếu mua</Button>
            </>
          }
        />
        <Card className="overflow-hidden">
          <Toolbar>
            <SearchInput value={keyword} onChange={setKeyword} placeholder="Mã phiếu nhập, mã phiếu mua, nơi mua…" className="w-full sm:w-[280px]" />
            <div className="flex items-center gap-2">
              <TextInput type="date" aria-label="Từ ngày" value={from} onChange={(e) => setFrom(e.target.value)} invalid={Boolean(rangeError)} className="w-[150px]" />
              <span className="text-[var(--text-muted)]">–</span>
              <TextInput type="date" aria-label="Đến ngày" value={to} onChange={(e) => setTo(e.target.value)} invalid={Boolean(rangeError)} className="w-[150px]" />
            </div>
            <FilterChips
              value={filters}
              onChange={setFilters}
              fields={[{ key: 'kind', label: 'Loại', icon: <Layers size={14} />, options: KINDS.map((k) => ({ value: k, label: RECEIPT_KIND[k] })) }]}
            />
          </Toolbar>
          {rangeError ? <p className="px-5 pb-2 text-[12.5px] text-[var(--danger)]">{rangeError}</p> : null}
          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} retrying={list.isFetching} /></div>
          ) : rangeError ? null : list.isLoading || !list.data ? (
            <TableSkeleton cols={6} />
          ) : list.data.items.length === 0 ? (
            hasFilter ? (
              <FilteredEmpty title="Không có phiếu nhập phù hợp" unit="phiếu nhập" onClear={clearFilters} />
            ) : (
              <div className="p-5">
                <EmptyState icon={PackageSearch} title="Chưa có phiếu nhập nào trong khoảng thời gian này" />
              </div>
            )
          ) : (
            <div className={list.isFetching ? 'opacity-60 transition-opacity' : ''}>
              {/* 1024: 5 cột (loại + phiếu mua dưới mã, người nhập dưới thời điểm); từ 1280 thêm Số nguyên liệu. */}
              <DataTable minWidth={640}>
                <thead>
                  <tr>
                    <Th>Phiếu nhập</Th>
                    <Th>Nơi mua</Th>
                    <Th>Thời điểm</Th>
                    <Th className="hidden text-right xl:table-cell">Số nguyên liệu</Th>
                    <Th className="text-right">Giá trị</Th>
                    <Th>Trạng thái</Th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((r) => (
                    <tr key={r.id} {...rowLink(() => navigate(`/kho/nhap-kho/${r.id}`))}>
                      <Td className="max-w-[170px]">
                        <Link to={`/kho/nhap-kho/${r.id}`} className="font-mono text-[12.5px] font-semibold hover:text-[var(--accent)]">{r.code}</Link>
                        <p className="text-[12.5px] text-[var(--text-muted)]">
                          {RECEIPT_KIND[r.kind]}
                          {r.purchaseOrderId ? <> · <Link to={`/kho/phieu-mua/${r.purchaseOrderId}`} className="font-mono hover:text-[var(--accent)]">{r.purchaseOrderCode}</Link></> : null}
                        </p>
                      </Td>
                      <Td className="min-w-[120px]">{r.source || '—'}</Td>
                      <Td className="whitespace-nowrap text-[13px]">
                        {formatDateTime(r.at)}
                        <p className="text-[12.5px] text-[var(--text-muted)]">{r.by}</p>
                      </Td>
                      <Td className="hidden text-right font-mono xl:table-cell">{r.itemCount}</Td>
                      <Td className={`whitespace-nowrap text-right font-mono font-semibold ${r.status === 'cancelled' ? 'text-[var(--text-muted)] line-through' : ''}`}>{formatCurrency(r.value)}</Td>
                      <Td className="whitespace-nowrap"><StatusBadge status={r.status} /></Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <Pagination page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="phiếu nhập"
                summary={<>Tổng giá trị (không tính phiếu đã hủy): <b className="font-mono text-[var(--text-primary)]">{formatCurrency(list.data.totalValue)}</b></>} />
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}

/** UC-KHO-19: chi tiết phiếu nhập + hủy phiếu nhập vừa lập (luồng A). */
export function ReceiptDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = useReceipt(id);
  const r = detail.data;
  const [cancelOpen, setCancelOpen] = useState(false);
  const notFound = detail.error instanceof BusinessError && detail.error.status === 404;

  return (
    <AppShell meta={{ label: r ? r.code : 'Chi tiết phiếu nhập', parent: 'Nhập kho', parentTo: '/kho/nhap-kho' }}>
      <div className="min-w-0 space-y-4">
        {detail.isError ? (
          <>
            <SubPageHeader title="Chi tiết phiếu nhập" backTo="/kho/nhap-kho" />
            {notFound ? (
              <EmptyState
                icon={PackageSearch}
                title="Không tìm thấy phiếu nhập"
                description="Phiếu này không có trong lịch sử nhập kho. Kiểm tra lại mã phiếu."
                action={<Button variant="outline" onClick={() => navigate('/kho/nhap-kho')}>Về danh sách nhập kho</Button>}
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
              title={`Phiếu nhập ${r.code}`}
              badge={<StatusBadge status={r.status} />}
              description={`${RECEIPT_KIND[r.kind]} · ${formatDateTime(r.at)} · ${r.by}`}
              backTo="/kho/nhap-kho"
              actions={
                r.status === 'posted' && r.canCancel ? (
                  <Button variant="danger" leadingIcon={<Ban size={15} />} onClick={() => setCancelOpen(true)}>Hủy phiếu nhập</Button>
                ) : null
              }
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile label="Người nhập" value={<span className="font-sans text-[18px]">{r.by}</span>} hint={formatDateTime(r.at)} />
              <StatTile
                label="Giá trị"
                value={r.status === 'cancelled' ? <span className="text-[var(--text-muted)] line-through">{formatCurrency(r.value)}</span> : formatCurrency(r.value)}
                hint={r.status === 'cancelled' ? `${r.lines.length} nguyên liệu · đã trừ lại khỏi kho` : `${r.lines.length} nguyên liệu`}
              />
              <StatTile label={r.kind === 'po' ? 'Phiếu mua' : 'Nhà cung cấp / nơi mua'} value={<span className="font-sans text-[16px]">{r.kind === 'po' && r.purchaseOrderId ? <Link to={`/kho/phieu-mua/${r.purchaseOrderId}`} className="hover:text-[var(--accent)]">{r.purchaseOrderCode}</Link> : r.source || '—'}</span>} hint={r.kind === 'po' ? r.source : undefined} />
            </div>
            {r.status === 'cancelled' ? (
              <CancelledNote title="Phiếu nhập đã hủy · tồn kho và giá vốn đã trở về như trước khi nhập" reason={r.cancelReason} by={r.cancelledBy} at={r.cancelledAt} />
            ) : !r.canCancel && r.cannotCancelReason ? (
              <p className="text-[12.5px] text-[var(--text-muted)]">Không hủy được phiếu nhập này: {r.cannotCancelReason.replace(/^Không thể hủy:\s*/i, '')}</p>
            ) : null}
            {r.note ? <Card padded><InfoItem label="Ghi chú">{r.note}</InfoItem></Card> : null}
            <Card className="overflow-hidden">
              <div className="p-5 pb-3"><CardHeader title="Nguyên liệu đã nhập" /></div>
              {/* 1024: 4 cột, số lượng và giá theo đơn vị kho thành dòng nhỏ bên dưới; từ 1280 tách cột riêng. */}
              <DataTable minWidth={600}>
                <thead>
                  <tr>
                    <Th>Nguyên liệu</Th>
                    <Th className="text-right">Số lượng nhập</Th>
                    <Th className="hidden text-right xl:table-cell">Tính theo đơn vị kho</Th>
                    <Th className="text-right">Đơn giá</Th>
                    <Th className="hidden text-right xl:table-cell">Giá theo đơn vị kho</Th>
                    <Th className="text-right">Thành tiền</Th>
                  </tr>
                </thead>
                <tbody>
                  {r.lines.map((l) => {
                    const converted = l.unit !== l.stockUnit;
                    return (
                      <tr key={l.id}>
                        <Td>
                          <Link to={`/kho/nguyen-lieu/${l.ingredientId}`} className="font-semibold hover:text-[var(--accent)]">{l.ingredientName}</Link>
                          <p className="text-[12px] text-[var(--text-muted)]"><span className="font-mono">{l.ingredientCode}</span>{l.note ? ` · ${l.note}` : ''}</p>
                        </Td>
                        <Td className="whitespace-nowrap text-right font-mono">
                          {formatQty(l.qty, l.unit)}
                          {converted ? <p className="text-[12px] text-[var(--text-muted)] xl:hidden">= {formatQty(l.stockQty, l.stockUnit)}</p> : null}
                        </Td>
                        <Td className="hidden whitespace-nowrap text-right font-mono xl:table-cell">{formatQty(l.stockQty, l.stockUnit)}</Td>
                        <Td className="whitespace-nowrap text-right font-mono">
                          {formatCurrency(l.unitPrice)} / {l.unit}
                          {converted ? <p className="text-[12px] text-[var(--text-muted)] xl:hidden">{formatCurrency(l.stockUnitCost)} / {l.stockUnit}</p> : null}
                        </Td>
                        <Td className="hidden whitespace-nowrap text-right font-mono text-[var(--text-secondary)] xl:table-cell">{formatCurrency(l.stockUnitCost)} / {l.stockUnit}</Td>
                        <Td className="whitespace-nowrap text-right font-mono font-semibold">{formatCurrency(l.amount)}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </Card>
          </>
        )}
      </div>
      {r ? <CancelReceiptDialog receipt={r} open={cancelOpen} onClose={() => setCancelOpen(false)} /> : null}
    </AppShell>
  );
}

function CancelReceiptDialog({ receipt, open, onClose }: { receipt: ReceiptDetail; open: boolean; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) {
      setReason('');
      setError('');
    }
  }, [open]);
  const mutation = useApiMutation(() => cancelReceipt(receipt.id, reason), {
    invalidate: [wk.all],
    success: () => `Đã hủy phiếu nhập ${receipt.code}`,
    onFieldErrors: (f) => setError(f.reason ?? Object.values(f)[0] ?? ''),
    onSuccess: onClose,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Hủy phiếu nhập?"
      description={`Tồn kho và giá vốn của ${receipt.lines.length} nguyên liệu sẽ trở về như trước khi nhập.${receipt.purchaseOrderCode ? ` Phiếu mua ${receipt.purchaseOrderCode} được tính lại số đã nhận và công nợ.` : ''}`}
      cancelLabel="Đóng"
      confirmLabel="Hủy phiếu nhập"
      loading={mutation.isPending}
      onConfirm={() => {
        if (reason.trim().length < 5) {
          setError('Vui lòng nhập lý do hủy (ít nhất 5 ký tự)');
          return;
        }
        mutation.mutate(undefined);
      }}
    >
      <Field label="Lý do hủy" htmlFor="rc-cancel" required error={error} hint={charHint(reason.length, 300)}>
        <TextArea id="rc-cancel" rows={2} maxLength={300} value={reason} invalid={Boolean(error)} onChange={(e) => { setReason(e.target.value); setError(''); }} placeholder="VD: Nhập sai số lượng bắp bò" />
      </Field>
    </ConfirmDialog>
  );
}

export default ReceiptsPage;
