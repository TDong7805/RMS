import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Activity, ClipboardList, Layers, Package, Plus, Power, PowerOff, Tag, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState, FilteredEmpty } from '@/components/common/EmptyState';
import { FilterChips } from '@/components/common/FilterChips';
import { SearchInput } from '@/components/common/Form';
import { DataTable, PageHeader, Pagination, TableSkeleton, Td, Th, Toolbar, rowLink, SortTh } from '@/components/common/PageParts';
import { RowActions } from '@/components/common/RowActions';
import { WAREHOUSE_PAGE_SIZE } from '@/api/warehouse-ingredients';
import { IngredientDeleteDialog, IngredientStatusDialog } from '@/features/warehouse/IngredientDialogs';
import { useIngredients } from '@/features/warehouse/queries';
import { formatQty, INGREDIENT_GROUP_KEYS, INGREDIENT_GROUPS, STOCK_LEVEL } from '@/features/warehouse/labels';
import { StockLevelBadge } from '@/features/warehouse/parts';
import { Badge } from '@/components/common/Badge';
import { useDebounced } from '@/hooks/use-debounced';
import { formatCurrency } from '@/lib/format';
import type { Ingredient, IngredientGroup, IngredientStatus, StockLevel } from '@/types';

const STOCK_FILTERS: StockLevel[] = ['ok', 'low', 'out'];

export function IngredientsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialStock = params.get('stock');
  const [keyword, setKeyword] = useState('');
  const [filters, setFilters] = useState<Record<string, string | undefined>>(() => ({
    stock: STOCK_FILTERS.includes(initialStock as StockLevel) ? (initialStock as string) : undefined,
  }));
  const group = (filters.group ?? '') as IngredientGroup | '';
  const status = (filters.status ?? 'all') as IngredientStatus | 'all';
  const stock = (filters.stock ?? 'all') as StockLevel | 'all';
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('code');
  const debounced = useDebounced(keyword);

  const [statusTarget, setStatusTarget] = useState<Ingredient | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Ingredient | null>(null);

  // Đổi bộ lọc / cách sắp xếp thì về trang 1 ngay trong lần vẽ này (không tải thêm 1 lần với số trang cũ).
  const filterKey = `${debounced}|${group}|${status}|${stock}|${sort}`;
  const [prevKey, setPrevKey] = useState(filterKey);
  if (filterKey !== prevKey) {
    setPrevKey(filterKey);
    setPage(1);
  }
  const list = useIngredients({ keyword: debounced, group, status, stock, sort, page: filterKey !== prevKey ? 1 : page });

  const hasFilter = Boolean(keyword || group || status !== 'all' || stock !== 'all');
  const clearFilters = () => {
    setKeyword('');
    setFilters({});
  };

  return (
    <AppShell meta={{ label: 'Nguyên liệu' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Nguyên liệu"
          description="Tồn kho và giá vốn của từng nguyên liệu. Tồn chỉ thay đổi qua nhập kho, xuất kho và kiểm kê."
          actions={
            <Button leadingIcon={<Plus size={15} />} onClick={() => navigate('/kho/nguyen-lieu/them')}>
              Thêm nguyên liệu
            </Button>
          }
        />

        <Card className="overflow-hidden">
          <Toolbar>
            <SearchInput value={keyword} onChange={setKeyword} placeholder="Tìm theo mã hoặc tên…" className="w-full sm:w-[260px]" />
            <FilterChips
              value={filters}
              onChange={setFilters}
              fields={[
                { key: 'group', label: 'Nhóm', icon: <Layers size={14} />, options: INGREDIENT_GROUP_KEYS.map((g) => ({ value: g, label: INGREDIENT_GROUPS[g] })) },
                { key: 'stock', label: 'Tình trạng tồn', icon: <Activity size={14} />, options: STOCK_FILTERS.map((x) => ({ value: x, label: STOCK_LEVEL[x].label })) },
                {
                  key: 'status',
                  label: 'Trạng thái',
                  icon: <Tag size={14} />,
                  options: [
                    { value: 'active', label: 'Đang sử dụng' },
                    { value: 'inactive', label: 'Ngừng sử dụng' },
                  ],
                },
              ]}
            />
          </Toolbar>

          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} retrying={list.isFetching} /></div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton cols={7} />
          ) : list.data.items.length === 0 ? (
            hasFilter ? (
              <FilteredEmpty title="Không có nguyên liệu phù hợp" unit="nguyên liệu" onClear={clearFilters} />
            ) : (
              <div className="p-5">
                <EmptyState icon={Package} title="Chưa có nguyên liệu nào" description="Bắt đầu bằng nút “Thêm nguyên liệu”." />
              </div>
            )
          ) : (
            <div className={list.isFetching ? 'opacity-60 transition-opacity' : ''}>
              {/* Bảng gọn cho vừa khung 1024px (~700px): tồn tối thiểu thành dòng phụ dưới tồn hiện tại,
                  bỏ cột Trạng thái (gần như mọi dòng "Đang sử dụng") — chỉ gắn nhãn cho món ngừng sử dụng; cột Nhóm chỉ hiện từ 1280px. */}
              <DataTable minWidth={680}>
                <thead>
                  <tr>
                    <SortTh field="code" sort={sort} onSort={setSort}>Mã</SortTh>
                    <SortTh field="name" sort={sort} onSort={setSort}>Nguyên liệu</SortTh>
                    <Th className="hidden xl:table-cell">Nhóm</Th>
                    <SortTh field="onHand" sort={sort} onSort={setSort} className="text-right">Tồn hiện tại</SortTh>
                    <Th>Tình trạng tồn</Th>
                    <Th className="text-right">Giá vốn</Th>
                    <Th className="text-right"><span className="sr-only">Thao tác</span></Th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((it) => (
                    <tr key={it.id} {...rowLink(() => navigate(`/kho/nguyen-lieu/${it.id}`))}>
                      <Td className="font-mono text-[12.5px] font-semibold">{it.code}</Td>
                      {/* Tên là link: bàn phím Tab tới rồi Enter để mở chi tiết; chuột bấm chỗ nào trên dòng cũng mở. */}
                      <Td>
                        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link to={`/kho/nguyen-lieu/${it.id}`} className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]">{it.name}</Link>
                          {it.status === 'active' ? null : <Badge variant="neutral">Ngừng sử dụng</Badge>}
                        </span>
                      </Td>
                      <Td className="hidden whitespace-nowrap xl:table-cell">{INGREDIENT_GROUPS[it.group]}</Td>
                      <Td className="whitespace-nowrap text-right">
                        <span className="block font-mono font-semibold">{formatQty(it.onHand, it.unit)}</span>
                        {/* 1024: "bếp" và "tối thiểu" xuống hai dòng để bảng không phải cuộn ngang. */}
                        <span className="block text-[12px] text-[var(--text-muted)]">
                          bếp {formatQty(it.kitchenQty, it.unit)}
                          <span className="hidden xl:inline"> · </span>
                          <span className="block xl:inline">tối thiểu {formatQty(it.minLevel, it.unit)}</span>
                        </span>
                      </Td>
                      <Td><StockLevelBadge level={it.stockLevel} /></Td>
                      <Td className="whitespace-nowrap text-right font-mono">{it.avgCost === null ? '—' : formatCurrency(it.avgCost)}</Td>
                      <Td className="text-right">
                        <RowActions
                          quiet
                          name={it.name}
                          onPrimary={() => navigate(`/kho/nguyen-lieu/${it.id}/sua`)}
                          items={[
                            ...(it.status === 'active' ? [{ label: 'Tạo phiếu mua', icon: <ClipboardList size={15} />, onSelect: () => navigate(`/kho/phieu-mua/them?nl=${it.id}`) }] : []),
                            it.status === 'active'
                              ? { label: 'Ngừng sử dụng', icon: <PowerOff size={15} />, onSelect: () => setStatusTarget(it) }
                              : { label: 'Sử dụng lại', icon: <Power size={15} />, onSelect: () => setStatusTarget(it) },
                            ...(it.deletable ? [{ label: 'Xóa nguyên liệu', icon: <Trash2 size={15} />, danger: true, onSelect: () => setDeleteTarget(it) }] : []),
                          ]}
                        />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <Pagination page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="nguyên liệu" />
            </div>
          )}
        </Card>
      </div>

      <IngredientStatusDialog target={statusTarget} onClose={() => setStatusTarget(null)} />
      <IngredientDeleteDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </AppShell>
  );
}

export default IngredientsPage;
