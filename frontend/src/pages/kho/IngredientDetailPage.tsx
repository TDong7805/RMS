import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClipboardList, History, Pencil, Power, PowerOff, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Field, TextInput } from '@/components/common/Form';
import { DataTable, Pagination, StatTile, TableSkeleton, Td, Th } from '@/components/common/PageParts';
import { RowActions } from '@/components/common/RowActions';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import { Segmented } from '@/components/common/Segmented';
import { Skeleton } from '@/components/common/Skeleton';
import { WAREHOUSE_PAGE_SIZE } from '@/api/warehouse-ingredients';
import { IngredientDeleteDialog, IngredientStatusDialog } from '@/features/warehouse/IngredientDialogs';
import { useIngredient, useStockCard } from '@/features/warehouse/queries';
import { formatQty, formatSpec, INGREDIENT_GROUPS, STOCK_MOVE } from '@/features/warehouse/labels';
import { ActiveBadge, dateKeyOffset, InfoItem, StockLevelBadge } from '@/features/warehouse/parts';
import { formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
import { BusinessError, fromDateKey } from '@/lib/common';
import type { Ingredient, StockCardFilter } from '@/types';

type MoveFilter = StockCardFilter['type'];

export function IngredientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = useIngredient(id);
  const it = detail.data;

  const [from, setFrom] = useState(dateKeyOffset(-29));
  const [to, setTo] = useState(dateKeyOffset(0));
  const [type, setType] = useState<MoveFilter>('all');
  const [page, setPage] = useState(1);
  const [statusTarget, setStatusTarget] = useState<Ingredient | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Ingredient | null>(null);

  const rangeError = useMemo(() => {
    if (!from || !to) return '';
    if (from > to) return 'Khoảng thời gian không hợp lệ';
    const days = (fromDateKey(to).getTime() - fromDateKey(from).getTime()) / 86_400_000;
    return days > 366 ? 'Chỉ xem tối đa 366 ngày' : '';
  }, [from, to]);
  const [applied, setApplied] = useState({ from, to });
  useEffect(() => {
    if (!rangeError) setApplied({ from, to });
  }, [from, to, rangeError]);
  // Đổi khoảng ngày / loại thì về trang 1 ngay trong lần vẽ này (không tải thêm 1 lần với số trang cũ).
  const filterKey = `${applied.from}|${applied.to}|${type}`;
  const [prevKey, setPrevKey] = useState(filterKey);
  if (filterKey !== prevKey) {
    setPrevKey(filterKey);
    setPage(1);
  }
  const card = useStockCard(id, { from: applied.from, to: applied.to, type, page: filterKey !== prevKey ? 1 : page });
  const notFound = detail.error instanceof BusinessError && detail.error.status === 404;

  return (
    <AppShell meta={{ label: it ? it.name : 'Chi tiết nguyên liệu', parent: 'Nguyên liệu', parentTo: '/kho/nguyen-lieu' }}>
      <div className="min-w-0 space-y-4">
        <SubPageHeader
          title={it ? it.name : 'Chi tiết nguyên liệu'}
          badge={it ? <ActiveBadge active={it.status === 'active'} activeLabel="Đang sử dụng" inactiveLabel="Ngừng sử dụng" /> : null}
          description={it ? `${it.code} · ${INGREDIENT_GROUPS[it.group]} · Đơn vị kho: ${it.unit}` : undefined}
          backTo="/kho/nguyen-lieu"
          actions={
            it ? (
              <>
                <Button variant="outline" leadingIcon={<Pencil size={15} />} onClick={() => navigate(`/kho/nguyen-lieu/${it.id}/sua`)}>Sửa</Button>
                {it.status === 'active' ? (
                  <Button leadingIcon={<ClipboardList size={15} />} onClick={() => navigate(`/kho/phieu-mua/them?nl=${it.id}`)}>Tạo phiếu mua</Button>
                ) : null}
                <RowActions
                  inHeader
                  name={it.name}
                  items={[
                    it.status === 'active'
                      ? { label: 'Ngừng sử dụng', icon: <PowerOff size={15} />, onSelect: () => setStatusTarget(it) }
                      : { label: 'Sử dụng lại', icon: <Power size={15} />, onSelect: () => setStatusTarget(it) },
                    ...(it.deletable ? [{ label: 'Xóa nguyên liệu', icon: <Trash2 size={15} />, danger: true, onSelect: () => setDeleteTarget(it) }] : []),
                  ]}
                />
              </>
            ) : null
          }
        />

        {detail.isError ? (
          notFound ? (
            <EmptyState
              title="Không tìm thấy nguyên liệu"
              description="Nguyên liệu này không còn trong danh sách."
              action={<Button variant="outline" onClick={() => navigate('/kho/nguyen-lieu')}>Về danh sách nguyên liệu</Button>}
            />
          ) : (
            <BlockError onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
          )
        ) : !it ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile
                label="Tồn hiện tại"
                value={formatQty(it.onHand, it.unit)}
                hint={
                  <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    Kho chính {formatQty(Math.round((it.onHand - it.kitchenQty) * 1000) / 1000, it.unit)} · Bếp & quầy {formatQty(it.kitchenQty, it.unit)} <StockLevelBadge level={it.stockLevel} />
                  </span>
                }
                tone={it.stockLevel === 'out' ? 'danger' : it.stockLevel === 'low' ? 'warning' : 'default'}
              />
              <StatTile label="Giá vốn" value={it.avgCost === null ? '—' : formatCurrency(it.avgCost)} hint={it.avgCost === null ? 'Chưa có (chưa nhập lần nào)' : `giá nhập bình quân cho 1 ${it.unit}`} />
              <StatTile label="Giá trị tồn" value={formatCurrency(it.onHand * (it.avgCost ?? 0))} hint="Tính theo giá vốn" />
              <StatTile label="Đang chờ nhận" value={formatQty(it.pendingQty, it.unit)} hint={`${it.openPurchaseCount} phiếu mua chưa nhận xong`} tone={it.pendingQty > 0 ? 'accent' : 'default'} />
            </div>

            {/* Món sử dụng rộng bên trái (danh sách 2 cột từ 1280px), Thông tin chung hẹp bên phải. */}
            <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
              <Card padded>
                <CardHeader title="Món sử dụng" description="Theo công thức định lượng do bếp khai báo" />
                {it.dishes.length === 0 ? (
                  <p className="mt-3 text-[13px] text-[var(--text-muted)]">Chưa có món nào dùng nguyên liệu này.</p>
                ) : (
                  <ul className="mt-3 grid gap-x-8 xl:grid-cols-2">
                    {it.dishes.map((d) => (
                      <li key={d.code} className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2 text-[14px]">
                        <span className="min-w-0 truncate"><span className="font-mono text-[12px] text-[var(--text-muted)]">{d.code}</span> {d.name}</span>
                        <span className="shrink-0 font-mono text-[13px]">{formatQty(d.qty, it.unit)} / phần</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card padded>
                {/* Mã, nhóm, đơn vị, trạng thái đã ở đầu trang; ô Tồn hiện tại ghi tồn theo 2 nơi → mức tối thiểu đặt ở đây. */}
                <CardHeader title="Thông tin chung" />
                <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                  <InfoItem label="Tồn tối thiểu">{formatQty(it.minLevel, it.unit)}</InfoItem>
                  <InfoItem label="Tối thiểu tại bếp">{it.kitchenMin == null ? 'Không báo' : formatQty(it.kitchenMin, it.unit)}</InfoItem>
                  <InfoItem label="Tạo bởi">{it.createdBy} · <span className="whitespace-nowrap">{formatDateTime(it.createdAt)}</span></InfoItem>
                  <InfoItem label="Ghi chú">{it.note || '—'}</InfoItem>
                </div>
              </Card>
            </div>

            <Card className="overflow-hidden">
              <div className="px-5 pt-5 sm:px-6">
                <CardHeader title="Nhà cung cấp" description={`Giá nhập theo đơn vị mua, kèm giá cho 1 ${it.unit} để dễ so sánh`} />
              </div>
              {it.suppliers.length === 0 ? (
                <div className="p-5"><EmptyState title="Chưa có nhà cung cấp nào cung cấp nguyên liệu này." description="Thêm liên kết trong trang chi tiết nhà cung cấp." /></div>
              ) : (
                <div className="mt-3">
                  <DataTable minWidth={640}>
                    <thead>
                      <tr>
                        <Th>Nhà cung cấp</Th>
                        <Th className="text-right">Giá nhập</Th>
                        <Th className="text-right">Giá 1 {it.unit}</Th>
                        <Th className="text-right">Đặt tối thiểu</Th>
                        <Th>Tình trạng</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {it.suppliers.map((s) => (
                        <tr key={s.supplierId}>
                          <Td className="min-w-[200px]">
                            <Link to={`/kho/nha-cung-cap/${s.supplierId}`} className="font-semibold hover:text-[var(--accent)]">{s.supplierName}</Link>
                            <p className="font-mono text-[12px] text-[var(--text-muted)]">{s.supplierCode}{s.supplierActive ? '' : ' · ngừng hoạt động'}</p>
                          </Td>
                          {/* Gộp quy cách mua vào ô giá: "260.000 đ / thùng" + dòng phụ "thùng 10 kg". */}
                          <Td className="whitespace-nowrap text-right">
                            <span className="block font-mono">{formatCurrency(s.price)} / {s.purchaseUnit}</span>
                            {s.purchaseUnit !== it.unit || s.factor !== 1 ? <span className="block text-[12px] text-[var(--text-muted)]">{formatSpec(s.purchaseUnit, s.factor, it.unit)}</span> : null}
                          </Td>
                          <Td className="whitespace-nowrap text-right font-mono">{formatCurrency(s.price / s.factor)}</Td>
                          <Td className="whitespace-nowrap text-right font-mono">{s.minOrder === null ? '—' : formatQty(s.minOrder, s.purchaseUnit)}</Td>
                          <Td className="whitespace-nowrap"><ActiveBadge active={s.linkActive} activeLabel="Còn cung cấp" inactiveLabel="Ngừng cung cấp" /></Td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-5 sm:px-6">
                <CardHeader title="Thẻ kho" icon={<History size={17} />} description="Lịch sử nhập, xuất, điều chỉnh — mới nhất trước" />
                <div className="flex flex-wrap items-end gap-2">
                  <Field label="Từ ngày" htmlFor="sc-from">
                    <TextInput id="sc-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="w-[160px]" />
                  </Field>
                  <Field label="Đến ngày" htmlFor="sc-to">
                    <TextInput id="sc-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="w-[160px]" />
                  </Field>
                  <Segmented<MoveFilter>
                    ariaLabel="Loại biến động"
                    value={type}
                    onChange={setType}
                    options={[
                      { value: 'all', label: 'Tất cả' },
                      { value: 'in', label: 'Nhập' },
                      { value: 'out', label: 'Xuất' },
                      { value: 'transfer', label: 'Chuyển' },
                      { value: 'adjust', label: 'Điều chỉnh' },
                    ]}
                  />
                </div>
              </div>
              {rangeError ? <p role="alert" className="px-5 pt-2 text-[12.5px] font-medium text-[var(--danger)] sm:px-6">{rangeError}</p> : null}
              <div className="mt-3">
                {card.isError ? (
                  <div className="p-5"><BlockError onRetry={() => void card.refetch()} retrying={card.isFetching} /></div>
                ) : card.isLoading || !card.data ? (
                  <TableSkeleton cols={6} rows={5} />
                ) : card.data.items.length === 0 ? (
                  <div className="p-5"><EmptyState title="Không có biến động trong khoảng thời gian này" /></div>
                ) : (
                  <div className={card.isFetching ? 'opacity-60 transition-opacity' : ''}>
                    {/* Người làm thành dòng phụ dưới thời điểm cho bảng vừa khung 1024px. Giảm dùng màu chữ phụ (đỏ chỉ để báo lỗi);
                        tồn sau bị âm thì tô đỏ vì đó là số sai cần xem lại. */}
                    <DataTable minWidth={640}>
                      <thead>
                        <tr>
                          <Th>Thời điểm</Th>
                          <Th>Loại</Th>
                          <Th className="hidden xl:table-cell">Số phiếu</Th>
                          <Th className="text-right">Thay đổi</Th>
                          <Th className="text-right">Tồn sau</Th>
                          <Th className="text-right">Đơn giá</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {card.data.items.map((m) => (
                          <tr key={m.id}>
                            <Td className="whitespace-nowrap">
                              <span className="block text-[13px]">{formatDateTime(m.at)}</span>
                              <span className="block text-[12px] text-[var(--text-muted)]">{m.by}</span>
                            </Td>
                            <Td>
                              <Badge variant={STOCK_MOVE[m.type].variant}>{STOCK_MOVE[m.type].label}</Badge>
                              {/* 1024: số phiếu nằm dưới loại; từ 1280 tách cột riêng. */}
                              <span className="mt-0.5 block font-mono text-[12px] font-semibold xl:hidden">{m.docCode}</span>
                            </Td>
                            <Td className="hidden font-mono text-[12.5px] font-semibold xl:table-cell">{m.docCode}</Td>
                            <Td className={cn('whitespace-nowrap text-right font-mono font-semibold', m.qtyChange > 0 ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]')}>
                              {m.qtyChange === 0 ? '0' : `${m.qtyChange > 0 ? '+' : '−'}${formatQty(Math.abs(m.qtyChange), it.unit)}`}
                              {m.kitchenChange !== 0 ? (
                                <span className="block text-[12px] font-normal text-[var(--text-muted)]">bếp {m.kitchenChange > 0 ? '+' : '−'}{formatQty(Math.abs(m.kitchenChange), it.unit)}</span>
                              ) : null}
                            </Td>
                            <Td className={cn('whitespace-nowrap text-right font-mono', m.balanceAfter < 0 && 'font-semibold text-[var(--danger)]')} title={m.balanceAfter < 0 ? 'Tồn bị âm: cần kiểm tra lại các phiếu trước đó' : undefined}>
                              {m.balanceAfter < 0 ? `−${formatQty(-m.balanceAfter, it.unit)}` : formatQty(m.balanceAfter, it.unit)}
                              {m.kitchenChange !== 0 ? <span className="block text-[12px] text-[var(--text-muted)]">bếp {formatQty(m.kitchenAfter, it.unit)}</span> : null}
                            </Td>
                            <Td className="whitespace-nowrap text-right font-mono">{formatCurrency(m.unitCost)}</Td>
                          </tr>
                        ))}
                      </tbody>
                    </DataTable>
                    <Pagination page={card.data.page} pageCount={card.data.pageCount} total={card.data.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="dòng" />
                  </div>
                )}
              </div>
            </Card>
          </>
        )}
      </div>

      <IngredientStatusDialog target={statusTarget} onClose={() => setStatusTarget(null)} />
      <IngredientDeleteDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} onDone={() => navigate('/kho/nguyen-lieu')} />
    </AppShell>
  );
}

export default IngredientDetailPage;
