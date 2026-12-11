import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Power, PowerOff, Tag, Trash2, Truck } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/common/Badge';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState, FilteredEmpty } from '@/components/common/EmptyState';
import { FilterChips } from '@/components/common/FilterChips';
import { SearchInput } from '@/components/common/Form';
import { DataTable, PageHeader, Pagination, TableSkeleton, Td, Th, Toolbar, rowLink } from '@/components/common/PageParts';
import { RowActions } from '@/components/common/RowActions';
import { WAREHOUSE_PAGE_SIZE } from '@/api/warehouse-ingredients';
import { SupplierActivateDialog, SupplierDeleteDialog, SupplierStopDialog } from '@/features/warehouse/SupplierDialogs';
import { useSuppliers } from '@/features/warehouse/queries';
import { SUPPLIER_STOP_REASON } from '@/features/warehouse/labels';
import { useDebounced } from '@/hooks/use-debounced';
import type { Supplier, SupplierStatus } from '@/types';

/** UC-KHO-07: Xem danh sách nhà cung cấp. */
export function SuppliersPage() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [filters, setFilters] = useState<Record<string, string | undefined>>({});
  const status = (filters.status ?? 'all') as SupplierStatus | 'all';
  const [page, setPage] = useState(1);
  const debounced = useDebounced(keyword);

  const [stopTarget, setStopTarget] = useState<Supplier | null>(null);
  const [activateTarget, setActivateTarget] = useState<Supplier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);

  // Đổi bộ lọc thì về trang 1 ngay trong lần vẽ này (không tải thêm 1 lần với số trang cũ).
  const filterKey = `${debounced}|${status}`;
  const [prevKey, setPrevKey] = useState(filterKey);
  if (filterKey !== prevKey) {
    setPrevKey(filterKey);
    setPage(1);
  }
  const list = useSuppliers({ keyword: debounced, status, page: filterKey !== prevKey ? 1 : page });
  const hasFilter = Boolean(keyword || status !== 'all');
  const clearFilters = () => {
    setKeyword('');
    setFilters({});
  };
  const addButton = (
    <Button leadingIcon={<Plus size={15} />} onClick={() => navigate('/kho/nha-cung-cap/them')}>
      Thêm nhà cung cấp
    </Button>
  );

  return (
    <AppShell meta={{ label: 'Nhà cung cấp' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Nhà cung cấp"
          description="Thông tin liên hệ và danh sách nguyên liệu mỗi nhà cung cấp đang bán cho nhà hàng."
          actions={addButton}
        />

        <Card className="overflow-hidden">
          <Toolbar>
            <SearchInput value={keyword} onChange={setKeyword} placeholder="Tìm theo mã, tên hoặc SĐT…" className="w-full sm:w-[280px]" />
            <FilterChips
              value={filters}
              onChange={setFilters}
              fields={[
                {
                  key: 'status',
                  label: 'Trạng thái',
                  icon: <Tag size={14} />,
                  options: [
                    { value: 'active', label: 'Đang hoạt động' },
                    { value: 'inactive', label: 'Ngừng hoạt động' },
                  ],
                },
              ]}
            />
          </Toolbar>

          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} retrying={list.isFetching} /></div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton cols={6} />
          ) : list.data.items.length === 0 ? (
            hasFilter ? (
              <FilteredEmpty title="Không có nhà cung cấp phù hợp" unit="nhà cung cấp" onClear={clearFilters} />
            ) : (
              <div className="p-5">
                <EmptyState icon={Truck} title="Chưa có nhà cung cấp nào" description="Bắt đầu bằng nút “Thêm nhà cung cấp”." action={addButton} />
              </div>
            )
          ) : (
            <div className={list.isFetching ? 'opacity-60 transition-opacity' : ''}>
              {/* Bảng gọn cho vừa khung 1024px (~700px): bỏ cột Trạng thái, chỉ gắn nhãn cho nhà cung cấp đang ngừng;
                  cột Người liên hệ chỉ hiện từ 1280px. */}
              <DataTable minWidth={680}>
                <thead>
                  <tr>
                    <Th>Mã</Th>
                    <Th>Nhà cung cấp</Th>
                    <Th>Số điện thoại</Th>
                    <Th className="hidden xl:table-cell">Người liên hệ</Th>
                    <Th className="text-right">Số nguyên liệu</Th>
                    <Th className="text-right"><span className="sr-only">Thao tác</span></Th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((s) => (
                    <tr key={s.id} {...rowLink(() => navigate(`/kho/nha-cung-cap/${s.id}`))}>
                      <Td className="font-mono text-[12.5px] font-semibold">{s.code}</Td>
                      <Td>
                        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link to={`/kho/nha-cung-cap/${s.id}`} className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]">{s.name}</Link>
                          {s.status === 'active' ? null : <Badge variant="neutral">Ngừng hoạt động</Badge>}
                        </span>
                        {s.status === 'inactive' && s.stopReason ? (
                          <p className="text-[12px] text-[var(--text-muted)]">Lý do ngừng: {SUPPLIER_STOP_REASON[s.stopReason]}</p>
                        ) : null}
                      </Td>
                      <Td className="whitespace-nowrap font-mono text-[13px]">{s.phone}</Td>
                      <Td className="hidden xl:table-cell">{s.contact || <span className="text-[var(--text-muted)]">—</span>}</Td>
                      <Td className="text-right font-mono font-semibold">{s.activeLinkCount}</Td>
                      <Td className="text-right">
                        <RowActions
                          quiet
                          name={s.name}
                          onPrimary={() => navigate(`/kho/nha-cung-cap/${s.id}/sua`)}
                          items={[
                            s.status === 'active'
                              ? { label: 'Ngừng hoạt động', icon: <PowerOff size={15} />, onSelect: () => setStopTarget(s) }
                              : { label: 'Kích hoạt lại', icon: <Power size={15} />, onSelect: () => setActivateTarget(s) },
                            ...(!s.hasPurchases ? [{ label: 'Xóa nhà cung cấp', icon: <Trash2 size={15} />, danger: true, onSelect: () => setDeleteTarget(s) }] : []),
                          ]}
                        />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <Pagination page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="nhà cung cấp" />
            </div>
          )}
        </Card>
      </div>

      <SupplierStopDialog target={stopTarget} onClose={() => setStopTarget(null)} />
      <SupplierActivateDialog target={activateTarget} onClose={() => setActivateTarget(null)} />
      <SupplierDeleteDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </AppShell>
  );
}

export default SuppliersPage;
