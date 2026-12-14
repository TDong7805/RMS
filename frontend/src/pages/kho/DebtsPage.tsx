import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Ban, Tag, Wallet } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState, FilteredEmpty } from '@/components/common/EmptyState';
import { FilterChips } from '@/components/common/FilterChips';
import { RowActions } from '@/components/common/RowActions';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import { SearchInput } from '@/components/common/Form';
import { DataTable, PageHeader, Pagination, StatTile, TableSkeleton, Td, Th, Toolbar, rowLink } from '@/components/common/PageParts';
import { Skeleton } from '@/components/common/Skeleton';
import { WAREHOUSE_PAGE_SIZE } from '@/api/warehouse-ingredients';
import { CancelPaymentDialog, PaymentDialog, toPayable, type PayableOrder } from '@/features/warehouse/PaymentDialogs';
import { useDebt, useDebts } from '@/features/warehouse/queries';
import { PAYMENT_METHOD, PAYMENT_STATUS, purchaseStatusLabel } from '@/features/warehouse/labels';
import { useDebounced } from '@/hooks/use-debounced';
import { formatCurrency } from '@/lib/format';
import { formatDateOnly, formatDateTime } from '@/lib/labels';
import { BusinessError } from '@/lib/common';
import type { DebtFilter, SupplierPayment } from '@/types';

const sub = 'text-[12.5px] text-[var(--text-muted)]';

/**
 * UC-KHO-25: Công nợ nhà cung cấp. manager = true: khu Quản lý nhà hàng, chỉ xem
 * (không có nút Ghi nhận / Hủy thanh toán, liên kết phiếu mua không mở trang của kho).
 */
export function DebtsPage({ manager = false }: { manager?: boolean }) {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [filters, setFilters] = useState<Record<string, string | undefined>>({});
  const status = (filters.status ?? 'all') as DebtFilter['status'];
  const hasFilter = Boolean(keyword || status !== 'all');
  const clearFilters = () => {
    setKeyword('');
    setFilters({});
  };
  const [page, setPage] = useState(1);
  const debounced = useDebounced(keyword);
  const filterKey = `${debounced}|${status}`;
  const [prevKey, setPrevKey] = useState(filterKey);
  if (filterKey !== prevKey) {
    setPrevKey(filterKey);
    setPage(1);
  }
  const list = useDebts({ keyword: debounced, status, page: filterKey !== prevKey ? 1 : page }, manager);
  const root = manager ? '/quan-ly/cong-no' : '/kho/cong-no';

  return (
    <AppShell meta={manager ? { label: 'Công nợ nhà cung cấp', parent: 'Kho' } : { label: 'Công nợ nhà cung cấp' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Công nợ nhà cung cấp"
          description={manager ? 'Số tiền nhà hàng còn nợ từng nhà cung cấp (chỉ xem). Thanh toán do Quản lý kho ghi nhận.' : 'Số tiền tính theo hàng đã nhận, trừ đi các lần đã trả. Hàng nhập thẳng không qua phiếu mua thì không tính nợ.'}
        />
        {list.data ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile label="Tổng phải trả" value={formatCurrency(list.data.totalPayable)} />
            <StatTile label="Đã trả" value={formatCurrency(list.data.totalPaid)} />
            <StatTile label="Còn nợ" value={formatCurrency(list.data.totalDebt)} tone={list.data.totalDebt > 0 ? 'warning' : 'default'} />
          </div>
        ) : null}
        <Card className="overflow-hidden">
          <Toolbar>
            <SearchInput value={keyword} onChange={setKeyword} placeholder="Mã, tên nhà cung cấp…" className="w-full sm:w-[240px]" />
            <FilterChips
              value={filters}
              onChange={setFilters}
              fields={[{ key: 'status', label: 'Tình trạng', icon: <Tag size={14} />, options: [{ value: 'owing', label: 'Còn nợ' }, { value: 'clear', label: 'Đã trả hết' }] }]}
            />
          </Toolbar>
          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} retrying={list.isFetching} /></div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton cols={5} />
          ) : list.data.items.length === 0 ? (
            hasFilter ? (
              <FilteredEmpty title="Không có nhà cung cấp phù hợp" unit="nhà cung cấp" onClear={clearFilters} />
            ) : (
              <div className="p-5"><EmptyState icon={Wallet} title="Chưa có công nợ nhà cung cấp" /></div>
            )
          ) : (
            <div className={list.isFetching ? 'opacity-60 transition-opacity' : ''}>
              {/* 1024: 4 cột (mã dưới tên, số phiếu còn nợ dưới Còn nợ); từ 1280 tách đủ 7 cột. */}
              <DataTable minWidth={600}>
                <thead>
                  <tr>
                    <Th className="hidden xl:table-cell">Mã nhà cung cấp</Th>
                    <Th>Nhà cung cấp</Th>
                    <Th className="text-right">Phải trả</Th>
                    <Th className="hidden text-right xl:table-cell">Đã trả</Th>
                    <Th className="text-right">Còn nợ</Th>
                    <Th className="hidden text-right xl:table-cell">Phiếu còn nợ</Th>
                    <Th>Nợ cũ nhất từ</Th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((r) => (
                    <tr key={r.supplierId} {...rowLink(() => navigate(`${root}/${r.supplierId}`))}>
                      <Td className="hidden font-mono text-[12.5px] font-semibold xl:table-cell">{r.supplierCode}</Td>
                      <Td>
                        <Link to={`${root}/${r.supplierId}`} className="font-semibold hover:text-[var(--accent)]">{r.supplierName}</Link>
                        <p className={`font-mono xl:hidden ${sub}`}>{r.supplierCode}</p>
                      </Td>
                      <Td className="whitespace-nowrap text-right font-mono">{formatCurrency(r.payable)}</Td>
                      <Td className="hidden whitespace-nowrap text-right font-mono xl:table-cell">{formatCurrency(r.paid)}</Td>
                      <Td className="whitespace-nowrap text-right">
                        <span className={`font-mono font-semibold ${r.debt > 0 ? 'text-[var(--warning)]' : ''}`}>{formatCurrency(r.debt)}</span>
                        {r.openCount > 0 ? <p className={`xl:hidden ${sub}`}>{r.openCount} phiếu còn nợ</p> : null}
                      </Td>
                      <Td className="hidden text-right font-mono xl:table-cell">{r.openCount}</Td>
                      <Td className="whitespace-nowrap text-[13px]">{r.oldestDate ? formatDateOnly(r.oldestDate) : '—'}</Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <Pagination page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="nhà cung cấp" />
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}

/** UC-KHO-25: chi tiết công nợ một nhà cung cấp; khu Kho có Ghi nhận / Hủy thanh toán (UC-KHO-26). */
export function DebtDetailPage({ manager = false }: { manager?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = useDebt(id, manager);
  const d = detail.data;
  const [payOrders, setPayOrders] = useState<PayableOrder[] | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SupplierPayment | null>(null);
  const root = manager ? '/quan-ly/cong-no' : '/kho/cong-no';
  const owing = useMemo(() => (d?.orders ?? []).filter((o) => o.debt > 0).map(toPayable), [d]);
  const notFound = detail.error instanceof BusinessError && detail.error.status === 404;

  return (
    <AppShell meta={{ label: d ? d.supplierName : 'Công nợ', parent: 'Công nợ nhà cung cấp', parentTo: root }}>
      <div className="min-w-0 space-y-4">
        {detail.isError ? (
          <>
            <SubPageHeader title="Công nợ nhà cung cấp" backTo={root} />
            {notFound ? (
              <EmptyState
                icon={Wallet}
                title="Không tìm thấy nhà cung cấp"
                description="Nhà cung cấp này không có trong danh sách công nợ. Kiểm tra lại đường dẫn."
                action={<Button variant="outline" onClick={() => navigate(root)}>Về danh sách công nợ</Button>}
              />
            ) : (
              <BlockError onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
            )}
          </>
        ) : !d ? (
          <div className="space-y-4">
            <Skeleton className="h-16" />
            <div className="grid gap-3 sm:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
            <Skeleton className="h-64" />
          </div>
        ) : (
          <>
            <SubPageHeader
              title={d.supplierName}
              badge={d.debt > 0 ? <Badge variant="warning">Còn nợ</Badge> : <Badge variant="accent">Đã trả hết</Badge>}
              description={`Mã ${d.supplierCode} · thanh toán ${PAYMENT_METHOD[d.paymentMethod].toLowerCase()}`}
              backTo={root}
              actions={!manager && owing.length ? <Button leadingIcon={<Wallet size={15} />} onClick={() => setPayOrders(owing)}>Ghi nhận thanh toán</Button> : null}
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile label="Phải trả" value={formatCurrency(d.payable)} />
              <StatTile label="Đã trả" value={formatCurrency(d.paid)} />
              <StatTile label="Còn nợ" value={formatCurrency(d.debt)} tone={d.debt > 0 ? 'warning' : 'default'} />
            </div>
            <Card className="overflow-hidden">
              <div className="p-5 pb-3"><CardHeader title="Phiếu mua cần trả tiền" /></div>
              {d.orders.length === 0 ? (
                <EmptyState title="Chưa có phiếu nào" className="mx-5 mb-5 py-6" />
              ) : (
                // 1024: ngày đặt dưới mã phiếu, tình trạng trả dưới trạng thái nhận, đã trả dưới phải trả.
                <DataTable minWidth={600}>
                  <thead>
                    <tr>
                      <Th>Mã phiếu</Th>
                      <Th className="hidden xl:table-cell">Ngày đặt</Th>
                      <Th>Trạng thái nhận</Th>
                      <Th className="text-right">Phải trả</Th>
                      <Th className="hidden text-right xl:table-cell">Đã trả</Th>
                      <Th className="text-right">Còn nợ</Th>
                      <Th className="hidden xl:table-cell">Thanh toán</Th>
                      {!manager ? <Th className="text-right"><span className="sr-only">Thao tác</span></Th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {d.orders.map((o) => {
                      const st = purchaseStatusLabel(o.status, o.receiveStatus);
                      const pay = o.paymentStatus ? <Badge variant={PAYMENT_STATUS[o.paymentStatus].variant}>{PAYMENT_STATUS[o.paymentStatus].label}</Badge> : null;
                      return (
                        <tr key={o.id}>
                          <Td className="whitespace-nowrap">
                            <span className="font-mono text-[12.5px] font-semibold">{manager ? o.code : <Link to={`/kho/phieu-mua/${o.id}`} className="hover:text-[var(--accent)]">{o.code}</Link>}</span>
                            <p className={`xl:hidden ${sub}`}>{o.orderDate ? formatDateOnly(o.orderDate) : '—'}</p>
                          </Td>
                          <Td className="hidden whitespace-nowrap text-[13px] xl:table-cell">{o.orderDate ? formatDateOnly(o.orderDate) : '—'}</Td>
                          <Td>
                            <Badge variant={st.variant}>{st.label}</Badge>
                            {pay ? <p className="mt-1 xl:hidden">{pay}</p> : null}
                          </Td>
                          <Td className="whitespace-nowrap text-right">
                            <span className="font-mono">{formatCurrency(o.payable)}</span>
                            <p className={`xl:hidden ${sub}`}>đã trả <span className="font-mono">{formatCurrency(o.paid)}</span></p>
                          </Td>
                          <Td className="hidden whitespace-nowrap text-right font-mono xl:table-cell">{formatCurrency(o.paid)}</Td>
                          <Td className={`whitespace-nowrap text-right font-mono font-semibold ${o.debt > 0 ? 'text-[var(--warning)]' : ''}`}>{formatCurrency(o.debt)}</Td>
                          <Td className="hidden xl:table-cell">{pay ?? '—'}</Td>
                          {!manager ? (
                            <Td className="text-right">
                              {o.debt > 0 ? <Button size="sm" variant="outline" aria-label={`Ghi trả phiếu ${o.code}`} onClick={() => setPayOrders([toPayable(o)])}>Ghi trả</Button> : null}
                            </Td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </DataTable>
              )}
            </Card>
            <Card className="overflow-hidden">
              <div className="p-5 pb-3"><CardHeader title="Lịch sử thanh toán" /></div>
              {d.payments.length === 0 ? (
                <EmptyState title="Chưa có thanh toán" className="mx-5 mb-5 py-6" />
              ) : (
                // 1024: phiếu mua dưới mã, người ghi dưới ngày; mã giao dịch luôn nằm dưới phương thức.
                <DataTable minWidth={600}>
                  <thead>
                    <tr>
                      <Th>Mã lần trả</Th>
                      <Th>Ngày trả</Th>
                      <Th className="hidden xl:table-cell">Phiếu mua</Th>
                      <Th className="text-right">Số tiền</Th>
                      <Th>Phương thức</Th>
                      <Th className="hidden xl:table-cell">Người ghi</Th>
                      <Th>Trạng thái</Th>
                      {!manager ? <Th className="text-right"><span className="sr-only">Thao tác</span></Th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {d.payments.map((p) => (
                      <tr key={p.id}>
                        <Td className="whitespace-nowrap">
                          <span className="font-mono text-[12.5px] font-semibold">{p.code}</span>
                          <p className={`font-mono xl:hidden ${sub}`}>{p.purchaseOrderCode ?? '—'}</p>
                        </Td>
                        <Td className="whitespace-nowrap text-[13px]">
                          {formatDateTime(p.paidAt)}
                          <p className={`xl:hidden ${sub}`}>{p.by}</p>
                        </Td>
                        <Td className="hidden font-mono text-[12.5px] xl:table-cell">{p.purchaseOrderCode ?? '—'}</Td>
                        <Td className={`whitespace-nowrap text-right font-mono font-semibold ${p.status === 'cancelled' ? 'text-[var(--text-muted)] line-through' : ''}`}>{formatCurrency(p.amount)}</Td>
                        <Td className="text-[13px]">
                          {PAYMENT_METHOD[p.method]}
                          {p.reference ? <p className={sub}>Mã giao dịch: {p.reference}</p> : null}
                        </Td>
                        <Td className="hidden whitespace-nowrap text-[13px] xl:table-cell">{p.by}</Td>
                        <Td className="min-w-[110px]">
                          <Badge variant={p.status === 'valid' ? 'accent' : 'danger'}>{p.status === 'valid' ? 'Đã ghi' : 'Đã hủy'}</Badge>
                          {p.cancelReason ? <p className={`mt-0.5 ${sub}`}>{p.cancelReason}</p> : null}
                        </Td>
                        {!manager ? (
                          <Td className="text-right">
                            {p.status === 'valid' ? (
                              <RowActions name={p.code} items={[{ label: 'Hủy thanh toán', icon: <Ban size={15} />, danger: true, onSelect: () => setCancelTarget(p) }]} />
                            ) : null}
                          </Td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              )}
            </Card>
          </>
        )}
      </div>
      {!manager ? (
        <>
          <PaymentDialog open={Boolean(payOrders)} onClose={() => setPayOrders(null)} orders={payOrders ?? []} defaultMethod={d?.paymentMethod} />
          <CancelPaymentDialog payment={cancelTarget} onClose={() => setCancelTarget(null)} />
        </>
      ) : null}
    </AppShell>
  );
}

export default DebtsPage;
