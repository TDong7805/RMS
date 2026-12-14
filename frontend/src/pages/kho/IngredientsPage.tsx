import { useEffect, useState } from 'react';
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
import { cn } from '@/lib/cn';
import type { Ingredient, IngredientGroup, IngredientStatus, StockLevel } from '@/types';

const STOCK_FILTERS: StockLevel[] = ['ok', 'low', 'out'];
/** Danh sách nguyên liệu đã tick — giữ khi mở chi tiết rồi quay lại (trong thẻ trình duyệt này). */
const PICKED_KEY = 'rms.kho.nguyenLieuDaChon';
const readPicked = (): string[] => {
  try {
    const v = JSON.parse(sessionStorage.getItem(PICKED_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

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
  // #8: mặc định xếp theo mức gấp (hết hàng → sắp hết → đủ) để thấy ngay món cần mua.
  const [sort, setSort] = useState('level');
  // #8: tick nhiều nguyên liệu (giữ qua các trang) → một nút "Tạo phiếu mua (n)".
  const [picked, setPicked] = useState<string[]>(readPicked);
  useEffect(() => {
    if (picked.length) sessionStorage.setItem(PICKED_KEY, JSON.stringify(picked));
    else sessionStorage.removeItem(PICKED_KEY);
  }, [picked]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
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
            {/* Lời nhắc + Bỏ chọn + Tạo phiếu mua: một nhóm canh phải, màn hẹp thì xuống dòng cùng nhau. */}
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {/* Lời nhắc hiện bằng chữ (nút khóa không nhận Tab nên title không ai đọc được); báo cả món đã tick đang ở trang khác / bị lọc che. */}
            <span className="text-[12.5px] text-[var(--text-secondary)]" aria-live="polite">
              {picked.length === 0
                ? 'Tick nguyên liệu để gộp vào một phiếu mua'
                : (() => {
                    const away = list.data ? picked.filter((id) => !list.data.items.some((x) => x.id === id)).length : 0;
                    return away ? `Đã chọn ${picked.length} · ${away} món ở trang khác hoặc đang bị lọc` : `Đã chọn ${picked.length}`;
                  })()}
            </span>
            {picked.length ? (
              <Button variant="ghost" size="sm" onClick={() => setPicked([])}>Bỏ chọn</Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              leadingIcon={<ClipboardList size={15} />}
              disabled={picked.length === 0}
              onClick={() => {
                const ids = picked.join(',');
                setPicked([]); // đã chuyển sang phiếu mua — quay lại danh sách thì bắt đầu chọn mới
                sessionStorage.removeItem(PICKED_KEY);
                navigate(`/kho/phieu-mua/them?nl=${ids}`);
              }}
            >
              Tạo phiếu mua{picked.length ? ` (${picked.length})` : ''}
            </Button>
            </div>
          </Toolbar>

          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} retrying={list.isFetching} /></div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton cols={8} />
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
              {/* Bàn giao 4.4a: nói rõ thứ tự mặc định (gấp nhất trước) để người dùng không tưởng bảng lộn xộn. */}
              {sort === 'level' || sort === '-level' ? (
                <p className="px-4 pt-3 text-[12.5px] text-[var(--text-muted)]">
                  Đang xếp theo tình trạng tồn: {sort === 'level' ? 'gấp nhất trước (Hết hàng → Sắp hết → Đủ hàng)' : 'đủ hàng trước'}.
                </p>
              ) : null}
              {/* Bảng gọn cho vừa khung 1024px (~700px): tồn tối thiểu thành dòng phụ dưới tồn hiện tại,
                  bỏ cột Trạng thái (gần như mọi dòng "Đang sử dụng") — chỉ gắn nhãn cho món ngừng sử dụng; cột Nhóm chỉ hiện từ 1280px. */}
              <DataTable minWidth={680}>
                <thead>
                  <tr>
                    <Th className="w-10 !pr-0">
                      {(() => {
                        const ids = list.data.items.filter((x) => x.status === 'active').map((x) => x.id);
                        const all = ids.length > 0 && ids.every((x) => picked.includes(x));
                        const some = !all && ids.some((x) => picked.includes(x));
                        return (
                          // Bàn giao 4.4a: vùng bấm 44px (chuẩn cảm ứng), lề âm bù lại để dòng không cao thêm.
                          <label className="-m-3.5 grid h-11 w-11 cursor-pointer place-items-center">
                            <input
                              type="checkbox"
                              aria-label="Chọn tất cả nguyên liệu đang dùng ở trang này"
                              checked={all}
                              // Đã chọn một phần → dấu gạch ngang (React không có thuộc tính indeterminate, gán qua ref).
                              ref={(el) => {
                                if (el) el.indeterminate = some;
                              }}
                              disabled={ids.length === 0}
                              onChange={() => setPicked((p) => (all ? p.filter((x) => !ids.includes(x)) : [...new Set([...p, ...ids])]))}
                              className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
                            />
                          </label>
                        );
                      })()}
                    </Th>
                    <SortTh field="code" sort={sort} onSort={setSort} className="hidden xl:table-cell">Mã</SortTh>
                    <SortTh field="name" sort={sort} onSort={setSort}>Nguyên liệu</SortTh>
                    <Th className="hidden xl:table-cell">Nhóm</Th>
                    <SortTh field="onHand" sort={sort} onSort={setSort} className="text-right">Tồn hiện tại</SortTh>
                    <SortTh field="level" sort={sort} onSort={setSort}>Tình trạng tồn</SortTh>
                    <Th className="text-right">Giá vốn</Th>
                    <Th className="text-right"><span className="sr-only">Thao tác</span></Th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((it) => (
                    <tr
                      key={it.id}
                      onClick={rowLink(() => navigate(`/kho/nguyen-lieu/${it.id}`)).onClick}
                      className={cn(rowLink(() => undefined).className, picked.includes(it.id) && 'bg-[var(--accent-soft)] hover:bg-[color-mix(in_srgb,var(--accent-soft)_80%,var(--accent)_12%)]')}
                    >
                      {/* Bấm cả ô đầu dòng (kể cả phần lề quanh ô tick) là tick — không lỡ mở trang chi tiết. */}
                      <Td
                        className="!pr-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (e.target === e.currentTarget && it.status === 'active') toggle(it.id);
                        }}
                      >
                        {it.status === 'active' ? (
                          <label className="-m-3.5 grid h-11 w-11 cursor-pointer place-items-center">
                            <input type="checkbox" aria-label={`Chọn ${it.name}`} checked={picked.includes(it.id)} onChange={() => toggle(it.id)} className="h-4 w-4 cursor-pointer accent-[var(--accent)]" />
                          </label>
                        ) : (
                          // Bàn giao 4.4a: ngừng sử dụng → ô tick khóa kèm lời giải thích, không để trống.
                          <span className="-m-3.5 grid h-11 w-11 place-items-center" title="Nguyên liệu đã ngừng sử dụng, không đặt mua được">
                            <input type="checkbox" disabled aria-label={`${it.name}: đã ngừng sử dụng, không đặt mua được`} className="h-4 w-4 cursor-not-allowed opacity-50" />
                          </span>
                        )}
                      </Td>
                      <Td className="hidden font-mono text-[12.5px] font-semibold xl:table-cell">{it.code}</Td>
                      {/* Tên là link: bàn phím Tab tới rồi Enter để mở chi tiết; chuột bấm chỗ nào trên dòng cũng mở. */}
                      <Td>
                        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link to={`/kho/nguyen-lieu/${it.id}`} className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]">{it.name}</Link>
                          {it.status === 'active' ? null : <Badge variant="neutral">Ngừng sử dụng</Badge>}
                        </span>
                        {/* Dưới 1280: mã thành dòng phụ dưới tên để cột tên đủ rộng (không xuống 3 dòng). */}
                        <span className="block font-mono text-[12px] text-[var(--text-muted)] xl:hidden">{it.code}</span>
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
