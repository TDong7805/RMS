import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { History, Pencil, Plus, Power, PowerOff, RotateCcw, Tag, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { SearchInput } from '@/components/common/Form';
import { DataTable, StatTile, Td, Th, Toolbar } from '@/components/common/PageParts';
import { RowActions } from '@/components/common/RowActions';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import { Segmented } from '@/components/common/Segmented';
import { Skeleton } from '@/components/common/Skeleton';
import { LinkFormDialog, LinkStopDialog, PriceHistoryDialog, type LinkDialogMode } from '@/features/warehouse/LinkDialogs';
import { SupplierActivateDialog, SupplierDeleteDialog, SupplierStopDialog } from '@/features/warehouse/SupplierDialogs';
import { useSupplier } from '@/features/warehouse/queries';
import { formatQty, formatSpec, PAYMENT_METHOD, SUPPLIER_STOP_REASON } from '@/features/warehouse/labels';
import { ActiveBadge, InfoItem } from '@/features/warehouse/parts';
import { formatCurrency } from '@/lib/format';
import { formatDateOnly, formatDateTime } from '@/lib/labels';
import { BusinessError } from '@/lib/common';
import { matchesKeyword } from '@/lib/normalize';
import type { LinkStatus, Supplier, SupplierLink } from '@/types';

/** UC-KHO-11: chi tiết nhà cung cấp, nguyên liệu cung cấp và giá theo đơn vị mua, lịch sử trạng thái. */
export function SupplierDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = useSupplier(id);
  const s = detail.data;

  const [keyword, setKeyword] = useState('');
  const [linkStatus, setLinkStatus] = useState<LinkStatus | 'all'>('all');
  const [linkDialog, setLinkDialog] = useState<{ mode: LinkDialogMode; link: SupplierLink | null } | null>(null);
  const [stopLinkTarget, setStopLinkTarget] = useState<SupplierLink | null>(null);
  const [historyTarget, setHistoryTarget] = useState<SupplierLink | null>(null);
  const [stopTarget, setStopTarget] = useState<Supplier | null>(null);
  const [activateTarget, setActivateTarget] = useState<Supplier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);

  const links = useMemo(
    () =>
      (s?.links ?? [])
        .filter((l) => linkStatus === 'all' || l.status === linkStatus)
        .filter((l) => !keyword.trim() || matchesKeyword(l.ingredientName, keyword) || matchesKeyword(l.ingredientCode, keyword)),
    [s, keyword, linkStatus],
  );
  const linkedIds = useMemo(() => (s?.links ?? []).map((l) => l.ingredientId), [s]);
  const active = s?.status === 'active';
  const notFound = detail.error instanceof BusinessError && detail.error.status === 404;

  return (
    <AppShell meta={{ label: s ? s.name : 'Chi tiết nhà cung cấp', parent: 'Nhà cung cấp', parentTo: '/kho/nha-cung-cap' }}>
      <div className="min-w-0 space-y-4">
        {detail.isError ? (
          <>
            <SubPageHeader title="Chi tiết nhà cung cấp" backTo="/kho/nha-cung-cap" />
            {notFound ? (
              <EmptyState
                title="Không tìm thấy nhà cung cấp"
                description="Nhà cung cấp này không còn trong danh sách."
                action={<Button variant="outline" onClick={() => navigate('/kho/nha-cung-cap')}>Về danh sách nhà cung cấp</Button>}
              />
            ) : (
              <BlockError onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
            )}
          </>
        ) : !s ? (
          <div className="space-y-4">
            <Skeleton className="h-16" />
            <div className="grid gap-3 sm:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
            <Skeleton className="h-64" />
          </div>
        ) : (
          <>
            <SubPageHeader
              title={s.name}
              badge={<ActiveBadge active={active} activeLabel="Đang hoạt động" inactiveLabel="Ngừng hoạt động" />}
              description={`Mã ${s.code} · thêm ngày ${formatDateOnly(s.createdAt)} · cập nhật ${formatDateTime(s.updatedAt)}${!active && s.stopReason ? ` · Lý do ngừng: ${SUPPLIER_STOP_REASON[s.stopReason]}` : ''}`}
              backTo="/kho/nha-cung-cap"
              actions={
                <>
                  <Button variant="outline" leadingIcon={<Pencil size={15} />} onClick={() => navigate(`/kho/nha-cung-cap/${s.id}/sua`)}>Sửa</Button>
                  {!active ? <Button leadingIcon={<Power size={15} />} onClick={() => setActivateTarget(s)}>Kích hoạt lại</Button> : null}
                  <RowActions
                    inHeader
                    name={s.name}
                    items={[
                      ...(active ? [{ label: 'Ngừng hoạt động', icon: <PowerOff size={15} />, onSelect: () => setStopTarget(s) }] : []),
                      s.hasPurchases
                        ? { label: 'Xóa nhà cung cấp (đã có phiếu mua)', icon: <Trash2 size={15} />, disabled: true, onSelect: () => {} }
                        : { label: 'Xóa nhà cung cấp', icon: <Trash2 size={15} />, danger: true, onSelect: () => setDeleteTarget(s) },
                    ]}
                  />
                </>
              }
            />

            {/* Hai ô số đứng trên khung Lịch sử trạng thái ở cột phải để cột này cao bằng khung Thông tin liên hệ (không thừa trắng). */}
            <div className="grid min-w-0 items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
              <Card padded>
                <CardHeader title="Thông tin liên hệ" />
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <InfoItem label="Số điện thoại"><span className="font-mono">{s.phone}</span></InfoItem>
                  <InfoItem label="Phương thức thanh toán">{PAYMENT_METHOD[s.paymentMethod]}</InfoItem>
                  <InfoItem label="Người liên hệ">{s.contact || '—'}</InfoItem>
                  <InfoItem label="Email">{s.email ? <a className="text-[var(--accent)] hover:underline" href={`mailto:${s.email}`}>{s.email}</a> : '—'}</InfoItem>
                  <InfoItem label="Website">{s.website ? <a className="text-[var(--accent)] hover:underline" href={s.website} target="_blank" rel="noreferrer">{s.website}</a> : '—'}</InfoItem>
                  <InfoItem label="Mã số thuế"><span className="font-mono">{s.taxCode || '—'}</span></InfoItem>
                  <div className="sm:col-span-2"><InfoItem label="Địa chỉ">{s.address || '—'}</InfoItem></div>
                  <div className="sm:col-span-2"><InfoItem label="Ghi chú">{s.note || '—'}</InfoItem></div>
                  {!active ? (
                    <div className="rounded-item bg-[var(--warning-soft)] px-3 py-2 sm:col-span-2">
                      <InfoItem label="Đang ngừng hoạt động">
                        {s.stopReason ? SUPPLIER_STOP_REASON[s.stopReason] : '—'}
                        {s.stopNote ? ` — ${s.stopNote}` : ''}
                      </InfoItem>
                    </div>
                  ) : null}
                </div>
              </Card>

              <div className="flex min-w-0 flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <StatTile label="Nguyên liệu đang cung cấp" value={s.activeLinkCount} hint={`Tổng ${s.links.length} nguyên liệu, kể cả đã ngừng`} tone="accent" />
                <StatTile label="Phiếu mua chờ nhận" value={s.openPurchaseCount} hint={s.openPurchaseCount > 0 ? 'Đang chờ hàng về' : 'Không có phiếu nào đang chờ'} />
              </div>
              <Card padded className="flex-1">
                <CardHeader title="Lịch sử trạng thái" />
                <ol className="mt-3 space-y-3">
                  {s.history.map((e) => (
                    <li key={e.id} className="border-l-2 border-[var(--border)] pl-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <ActiveBadge active={e.status === 'active'} activeLabel="Hoạt động" inactiveLabel="Ngừng" />
                        <span className="text-[12px] text-[var(--text-muted)]">{formatDateTime(e.at)}</span>
                      </div>
                      <p className="mt-1 text-[13px]">
                        {e.reason ? SUPPLIER_STOP_REASON[e.reason] : e.note || (e.status === 'active' ? 'Kích hoạt lại' : '')}
                        {e.reason && e.note ? ` — ${e.note}` : ''}
                      </p>
                      {e.by ? <p className="text-[12px] text-[var(--text-muted)]">{e.by}</p> : null}
                    </li>
                  ))}
                </ol>
              </Card>
              </div>
            </div>

            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
                <CardHeader title="Nguyên liệu cung cấp" description="Giá nhập tính cho 1 đơn vị mua. Cột “Giá 1 đơn vị kho” dùng để so giá giữa các nhà cung cấp." />
                <Button size="sm" leadingIcon={<Plus size={15} />} disabled={!active} title={active ? undefined : 'Nhà cung cấp đang ngừng hoạt động'} onClick={() => setLinkDialog({ mode: 'add', link: null })}>
                  Thêm nguyên liệu
                </Button>
              </div>
              <Toolbar>
                <SearchInput value={keyword} onChange={setKeyword} placeholder="Tìm nguyên liệu…" className="w-full sm:w-[240px]" />
                <Segmented<LinkStatus | 'all'>
                  ariaLabel="Lọc nguyên liệu theo trạng thái"
                  value={linkStatus}
                  onChange={setLinkStatus}
                  options={[
                    { value: 'all', label: 'Tất cả' },
                    { value: 'active', label: 'Đang cung cấp' },
                    { value: 'inactive', label: 'Đã ngừng' },
                  ]}
                />
              </Toolbar>
              {links.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    icon={Tag}
                    title={s.links.length === 0 ? 'Chưa có nguyên liệu nào' : 'Không tìm thấy nguyên liệu'}
                    description={s.links.length === 0 ? 'Thêm nguyên liệu nhà cung cấp này bán để dùng khi lập phiếu mua.' : 'Thử từ khóa hoặc bộ lọc khác.'}
                  />
                </div>
              ) : (
                // Bảng gọn cho vừa khung 1024px (~700px): bỏ cột Trạng thái và Quy cách (chỉ gắn nhãn khi đã ngừng,
                // quy cách thành dòng phụ dưới giá nhập khi khác đơn vị kho); cột Áp dụng từ chỉ hiện từ 1280px.
                <DataTable minWidth={680}>
                  <thead>
                    <tr>
                      <Th>Nguyên liệu</Th>
                      <Th className="text-right">Giá nhập</Th>
                      <Th className="text-right">Giá 1 đơn vị kho</Th>
                      <Th className="text-right">Đặt tối thiểu</Th>
                      <Th className="hidden xl:table-cell">Áp dụng từ</Th>
                      <Th className="text-right"><span className="sr-only">Thao tác</span></Th>
                    </tr>
                  </thead>
                  <tbody>
                    {links.map((l) => {
                      const sameUnit = l.factor === 1 && l.purchaseUnit === l.stockUnit;
                      return (
                      <tr key={l.id} className="group">
                        <Td className="min-w-[176px]">
                          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Link to={`/kho/nguyen-lieu/${l.ingredientId}`} className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]">{l.ingredientName}</Link>
                            {l.status === 'active' ? null : <Badge variant="neutral">Đã ngừng</Badge>}
                            {!l.ingredientActive ? <Badge variant="neutral">Nguyên liệu đã ngừng</Badge> : null}
                          </span>
                          <p className="text-[12px] text-[var(--text-muted)]">
                            <span className="font-mono">{l.ingredientCode}</span> · đơn vị kho {l.stockUnit}
                          </p>
                        </Td>
                        <Td className="whitespace-nowrap text-right">
                          <span className="block font-mono font-semibold">{formatCurrency(l.price)} / {l.purchaseUnit}</span>
                          {sameUnit ? null : <span className="block text-[12px] text-[var(--text-muted)]">1 {formatSpec(l.purchaseUnit, l.factor, l.stockUnit)}</span>}
                        </Td>
                        <Td className="whitespace-nowrap text-right font-mono text-[var(--text-secondary)]">
                          {sameUnit ? <span className="font-sans text-[13px] text-[var(--text-muted)]">như giá nhập</span> : `${formatCurrency(l.price / l.factor)} / ${l.stockUnit}`}
                        </Td>
                        <Td className="whitespace-nowrap text-right font-mono">{l.minOrder === null ? '—' : formatQty(l.minOrder, l.purchaseUnit)}</Td>
                        <Td className="hidden whitespace-nowrap text-[13px] xl:table-cell">{formatDateOnly(l.effectiveFrom)}</Td>
                        <Td className="text-right">
                          <RowActions
                            quiet
                            name={l.ingredientName}
                            primaryLabel="Sửa giá"
                            onPrimary={l.status === 'active' && l.ingredientActive ? () => setLinkDialog({ mode: 'edit', link: l }) : undefined}
                            items={[
                              { label: 'Lịch sử giá nhập', icon: <History size={15} />, onSelect: () => setHistoryTarget(l) },
                              l.status === 'active'
                                ? { label: 'Ngừng cung cấp', icon: <PowerOff size={15} />, onSelect: () => setStopLinkTarget(l) }
                                : {
                                    label: !l.ingredientActive ? 'Kích hoạt lại (nguyên liệu đang ngừng)' : !active ? 'Kích hoạt lại (nhà cung cấp đang ngừng)' : 'Kích hoạt lại',
                                    icon: <RotateCcw size={15} />,
                                    disabled: !l.ingredientActive || !active,
                                    onSelect: () => setLinkDialog({ mode: 'reactivate', link: l }),
                                  },
                            ]}
                          />
                        </Td>
                      </tr>
                      );
                    })}
                  </tbody>
                </DataTable>
              )}
            </Card>

            <LinkFormDialog
              mode={linkDialog?.mode ?? 'add'}
              open={Boolean(linkDialog)}
              supplierId={s.id}
              link={linkDialog?.link ?? null}
              linkedIngredientIds={linkedIds}
              onClose={() => setLinkDialog(null)}
            />
            <LinkStopDialog link={stopLinkTarget} supplierName={s.name} onClose={() => setStopLinkTarget(null)} />
            <PriceHistoryDialog link={historyTarget} onClose={() => setHistoryTarget(null)} />
          </>
        )}
      </div>

      <SupplierStopDialog target={stopTarget} onClose={() => setStopTarget(null)} />
      <SupplierActivateDialog target={activateTarget} onClose={() => setActivateTarget(null)} />
      <SupplierDeleteDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} onDone={() => navigate('/kho/nha-cung-cap')} />
    </AppShell>
  );
}

export default SupplierDetailPage;
