import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClipboardCheck, Plus, Tag, X } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState, FilteredEmpty } from '@/components/common/EmptyState';
import { FilterChips } from '@/components/common/FilterChips';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import { Field, SearchInput, SelectInput, TextArea, TextInput } from '@/components/common/Form';
import { Modal } from '@/components/common/Modal';
import { DataTable, PageHeader, Pagination, TableSkeleton, Td, Th, Toolbar, rowLink } from '@/components/common/PageParts';
import { Segmented } from '@/components/common/Segmented';
import { Skeleton } from '@/components/common/Skeleton';
import { WAREHOUSE_PAGE_SIZE } from '@/api/warehouse-ingredients';
import { createStocktake } from '@/api/warehouse-stocktakes';
import { StocktakeView } from '@/features/warehouse/StocktakeView';
import { useIngredientOptions, useStocktake, useStocktakeApprovals, useStocktakeForApproval, useStocktakes, wk } from '@/features/warehouse/queries';
import { INGREDIENT_GROUP_KEYS, INGREDIENT_GROUPS, STOCK_LOCATION, STOCKTAKE_SCOPE, STOCKTAKE_STATUS } from '@/features/warehouse/labels';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useDebounced } from '@/hooks/use-debounced';
import { charHint, formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
import { toast } from 'sonner';
import type { IngredientGroup, IngredientOption, StockLocation, StocktakeRow, StocktakeScope, StocktakeStatus } from '@/types';

const STATUSES = Object.keys(STOCKTAKE_STATUS) as StocktakeStatus[];

function StatusBadge({ status }: { status: StocktakeStatus }) {
  const { label, variant } = STOCKTAKE_STATUS[status];
  // Nhãn có phần trong ngoặc (vd. "Hoàn tất (khớp sổ sách)"): dưới 1280 phần ngoặc xuống dòng phụ để bảng vừa khung 1024.
  const m = /^(.*?) \((.*)\)$/.exec(label);
  if (!m) return <Badge variant={variant}>{label}</Badge>;
  return (
    <>
      <span className="hidden xl:inline"><Badge variant={variant}>{label}</Badge></span>
      <span className="xl:hidden">
        <Badge variant={variant}>{m[1]}</Badge>
        <span className="mt-0.5 block text-[12px] text-[var(--text-muted)]">{m[2]}</span>
      </span>
    </>
  );
}

function Value({ row }: { row: StocktakeRow }) {
  if (!row.diffCount) return <span className="text-[var(--text-muted)]">—</span>;
  return (
    <span className="whitespace-nowrap font-mono text-[13px]">
      {/* Tăng và giảm mỗi bên một dòng để cột hẹp vừa màn 1024. */}
      {row.increaseValue > 0 ? <span className="block text-[var(--accent)]">+{formatCurrency(row.increaseValue)}</span> : null}
      {row.decreaseValue > 0 ? <span className="block text-[var(--danger)]">−{formatCurrency(row.decreaseValue)}</span> : null}
      {row.provisional ? <span className="block text-[12px] text-[var(--text-muted)]">tạm tính</span> : null}
    </span>
  );
}

/** UC-KHO-22: danh sách phiếu kiểm kê — trang chính của menu Kiểm kê. */
export function StocktakesPage() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [filters, setFilters] = useState<Record<string, string | undefined>>({});
  const status = (filters.status ?? 'all') as StocktakeStatus | 'all';
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const debounced = useDebounced(keyword);
  const rangeError = from && to && from > to ? 'Khoảng thời gian không hợp lệ' : '';
  const list = useStocktakes({ keyword: debounced, status, from: rangeError ? '' : from, to: rangeError ? '' : to, page });
  useEffect(() => setPage(1), [debounced, status, from, to]);
  const hasFilter = Boolean(keyword || status !== 'all' || from || to);
  const clearFilters = () => {
    setKeyword('');
    setFilters({});
    setFrom('');
    setTo('');
  };
  const createButton = <Button leadingIcon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>Lập phiếu kiểm kê</Button>;

  return (
    <AppShell meta={{ label: 'Kiểm kê' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader title="Kiểm kê" description="Đếm thực tế và gửi Quản lý nhà hàng duyệt. Tồn chỉ được điều chỉnh khi phiếu được duyệt." actions={createButton} />
        <Card className="overflow-hidden">
          <Toolbar>
            <SearchInput value={keyword} onChange={setKeyword} placeholder="Mã phiếu kiểm kê…" className="w-full sm:w-[220px]" />
            <div className="flex items-center gap-2">
              <TextInput type="date" aria-label="Ngày lập từ" value={from} onChange={(e) => setFrom(e.target.value)} invalid={Boolean(rangeError)} className="w-[150px]" />
              <span className="text-[var(--text-muted)]">–</span>
              <TextInput type="date" aria-label="Ngày lập đến" value={to} onChange={(e) => setTo(e.target.value)} invalid={Boolean(rangeError)} className="w-[150px]" />
            </div>
            <FilterChips
              value={filters}
              onChange={setFilters}
              fields={[{ key: 'status', label: 'Trạng thái', icon: <Tag size={14} />, options: STATUSES.map((x) => ({ value: x, label: STOCKTAKE_STATUS[x].label })) }]}
            />
          </Toolbar>
          {rangeError ? <p className="px-5 pb-2 text-[12.5px] text-[var(--danger)]">{rangeError}</p> : null}
          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} /></div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton cols={7} />
          ) : list.data.items.length === 0 ? (
            hasFilter ? (
              <FilteredEmpty title="Không có phiếu kiểm kê phù hợp" unit="phiếu kiểm kê" onClear={clearFilters} />
            ) : (
              <div className="p-5"><EmptyState icon={ClipboardCheck} title="Chưa có phiếu kiểm kê nào" action={createButton} /></div>
            )
          ) : (
            <div className={list.isFetching ? 'opacity-60 transition-opacity' : ''}>
              {/* 1024: người lập nằm dưới nơi kiểm, số nguyên liệu dưới số chênh lệch (như danh sách duyệt của Quản lý); từ 1280 tách cột riêng. */}
<div className="max-xl:[&_td]:px-3 max-xl:[&_th]:px-3">
              <DataTable minWidth={640}>
                <thead><tr><Th>Mã phiếu · ngày lập</Th><Th>Nơi kiểm</Th><Th className="hidden text-right xl:table-cell">Số nguyên liệu</Th><Th className="text-right">Chênh lệch</Th><Th>Giá trị tăng / giảm</Th><Th>Trạng thái</Th><Th className="hidden xl:table-cell">Người lập / duyệt</Th></tr></thead>
                <tbody>
                  {list.data.items.map((r) => (
                    <tr key={r.id} {...rowLink(() => navigate(`/kho/kiem-ke/${r.id}`))}>
                      <Td className="whitespace-nowrap">
                        <Link to={`/kho/kiem-ke/${r.id}`} className="font-mono text-[12.5px] font-semibold hover:text-[var(--accent)]">{r.code}</Link>
                        <span className="block text-[12px] text-[var(--text-muted)]">{formatDateTime(r.createdAt)}</span>
                      </Td>
                      <Td className="whitespace-nowrap text-[13px]">
                        {STOCK_LOCATION[r.location]}
                        <span className="block text-[12px] text-[var(--text-muted)]">{STOCKTAKE_SCOPE[r.scope]}</span>
                        <span className="block text-[12px] text-[var(--text-muted)] xl:hidden">{r.createdBy}</span>
                        {r.approvedBy ? <span className="block text-[12px] text-[var(--text-muted)] xl:hidden">Duyệt: {r.approvedBy}</span> : null}
                      </Td>
                      <Td className="hidden text-right font-mono xl:table-cell">{r.status === 'draft' ? `${r.countedCount}/${r.itemCount}` : r.itemCount}</Td>
                      <Td className="whitespace-nowrap text-right font-mono">
                        {r.diffCount}
                        <span className="block font-sans text-[12px] text-[var(--text-muted)] xl:hidden">{r.status === 'draft' ? `đã đếm ${r.countedCount}/${r.itemCount}` : `/ ${r.itemCount} nguyên liệu`}</span>
                      </Td>
                      <Td><Value row={r} /></Td>
                      <Td><StatusBadge status={r.status} />{r.status === 'rejected' && r.rejectReason ? <p className="mt-0.5 max-w-[110px] truncate text-[12px] text-[var(--danger)] xl:max-w-[160px]" title={r.rejectReason}>{r.rejectReason}</p> : null}</Td>
                      <Td className="hidden whitespace-nowrap text-[13px] xl:table-cell">
                        {r.createdBy}
                        {r.approvedBy ? <span className="block text-[12px] text-[var(--text-muted)]">Duyệt: {r.approvedBy}</span> : null}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              </div>
              <Pagination page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="phiếu kiểm kê" />
            </div>
          )}
        </Card>
      </div>
      <CreateStocktakeDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreated={(id) => navigate(`/kho/kiem-ke/${id}`)} />
    </AppShell>
  );
}

function CreateStocktakeDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { data: options = [] } = useIngredientOptions();
  const [location, setLocation] = useState<StockLocation>('main');
  const [scope, setScope] = useState<StocktakeScope>('all');
  const [groups, setGroups] = useState<IngredientGroup[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [pick, setPick] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      setLocation('main');
      setScope('all');
      setGroups([]);
      setPicked([]);
      setNote('');
      setErrors({});
    }
  }, [open]);
  const mutation = useApiMutation(() => createStocktake({ location, scope, groups, ingredientIds: picked, note }), {
    invalidate: [wk.all],
    success: (d) => `Đã lập phiếu kiểm kê ${d.code}`,
    onFieldErrors: setErrors,
    onSuccess: (d) => {
      if (d.message) toast.warning(d.message);
      onClose();
      onCreated(d.id);
    },
  });
  const placeQty = (o: IngredientOption) => (location === 'kitchen' ? o.kitchenQty : o.onHand - o.kitchenQty);
  const countable = options.filter((o) => o.active || placeQty(o) > 0);
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Lập phiếu kiểm kê"
      description="Gồm nguyên liệu đang sử dụng và nguyên liệu ngừng sử dụng còn tồn ở nơi kiểm. Ở mỗi nơi, một nguyên liệu chỉ nằm trong một phiếu đang mở."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button loading={mutation.isPending} onClick={() => mutation.mutate(undefined)}>Tạo phiếu</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nơi kiểm kê" htmlFor="stk-location" required error={errors.location}>
          <Segmented<StockLocation> ariaLabel="Nơi kiểm kê" value={location} onChange={(v) => { setLocation(v); setErrors({}); }} options={(['main', 'kitchen'] as StockLocation[]).map((x) => ({ value: x, label: STOCK_LOCATION[x] }))} />
        </Field>
        <Field label="Phạm vi" htmlFor="stk-scope" required error={errors.scope}>
          <Segmented<StocktakeScope> ariaLabel="Phạm vi kiểm kê" value={scope} onChange={(v) => { setScope(v); setErrors({}); }} options={(Object.keys(STOCKTAKE_SCOPE) as StocktakeScope[]).map((s) => ({ value: s, label: STOCKTAKE_SCOPE[s] }))} />
        </Field>
        {scope === 'group' ? (
          <Field label="Nhóm nguyên liệu" htmlFor="stk-groups" required error={errors.groups}>
            <div className="flex flex-wrap gap-2">
              {INGREDIENT_GROUP_KEYS.map((g) => (
                <label key={g} className="inline-flex items-center gap-1.5 rounded-control border border-[var(--border)] px-2.5 py-1.5 text-[13px]">
                  <input type="checkbox" checked={groups.includes(g)} onChange={(e) => setGroups((p) => (e.target.checked ? [...p, g] : p.filter((x) => x !== g)))} />
                  {INGREDIENT_GROUPS[g]}
                </label>
              ))}
            </div>
          </Field>
        ) : null}
        {scope === 'pick' ? (
          <Field label="Nguyên liệu" htmlFor="stk-pick" required error={errors.ingredientIds}>
            <div className="space-y-2">
              <SelectInput
                id="stk-pick"
                value={pick}
                onChange={(e) => {
                  if (e.target.value) setPicked((p) => [...p, e.target.value]);
                  setPick('');
                }}
                placeholder="— Chọn để thêm —"
                options={countable.filter((o) => !picked.includes(o.id)).map((o) => ({ value: o.id, label: `${o.name} (${o.code})` }))}
              />
              <div className="flex flex-wrap gap-1.5">
                {picked.map((id) => {
                  const o = options.find((x) => x.id === id);
                  return (
                    <button key={id} type="button" aria-label={`Bỏ ${o?.name ?? id}`} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] py-1 pl-3 pr-2 text-[12.5px] hover:bg-[var(--bg-hover)]" onClick={() => setPicked((p) => p.filter((x) => x !== id))}>
                      {o?.name ?? id}
                      <X size={14} aria-hidden className="text-[var(--text-muted)]" />
                    </button>
                  );
                })}
              </div>
            </div>
          </Field>
        ) : null}
        <Field label="Ghi chú phiếu" htmlFor="stk-note" error={errors.note} hint={charHint(note.length, 500)}>
          <TextArea id="stk-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** UC-KHO-22 / 23: chi tiết phiếu — đếm, gửi duyệt, xóa nháp, sửa và gửi lại, hủy phiếu bị từ chối. */
export function StocktakeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = useStocktake(id);
  const st = detail.data;
  return (
    <AppShell meta={{ label: st ? st.code : 'Phiếu kiểm kê', parent: 'Kiểm kê', parentTo: '/kho/kiem-ke' }}>
      <div className="min-w-0 space-y-4">
        <SubPageHeader title={st ? `Phiếu kiểm kê ${st.code}` : 'Phiếu kiểm kê'} badge={st ? <StatusBadge status={st.status} /> : null} backTo="/kho/kiem-ke" />
        {detail.isError ? (
          <BlockError message="Không tìm thấy phiếu kiểm kê" onRetry={() => navigate('/kho/kiem-ke')} />
        ) : !st ? (
          <Skeleton className="h-64" />
        ) : (
          <StocktakeView stocktake={st} mode="warehouse" onDeleted={() => navigate('/kho/kiem-ke')} onDecided={() => navigate('/kho/kiem-ke')} />
        )}
      </div>
    </AppShell>
  );
}

/* ---------------------------------------------------------------- Khu Quản lý nhà hàng (UC-KHO-24) */

/** Menu "Duyệt kiểm kê" của Quản lý nhà hàng. */
export function StocktakeApprovalsPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<StocktakeStatus | 'all'>('pending');
  const [page, setPage] = useState(1);
  const list = useStocktakeApprovals(status, page);
  useEffect(() => setPage(1), [status]);
  return (
    <AppShell meta={{ label: 'Duyệt kiểm kê', parent: 'Kho' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader title="Duyệt kiểm kê" description="Phiếu kiểm kê kho gửi lên. Duyệt để điều chỉnh tồn kho theo chênh lệch, hoặc từ chối kèm lý do để kho kiểm lại." />
        <Card className="overflow-hidden">
          <Toolbar>
            <Segmented<StocktakeStatus | 'all'>
              ariaLabel="Lọc theo trạng thái"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'pending', label: 'Chờ duyệt' },
                { value: 'approved', label: 'Đã duyệt' },
                { value: 'rejected', label: 'Bị từ chối' },
                { value: 'all', label: 'Tất cả' },
              ]}
            />
          </Toolbar>
          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} /></div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton cols={7} />
          ) : list.data.items.length === 0 ? (
            <div className="p-5"><EmptyState icon={ClipboardCheck} title={status === 'pending' ? 'Không có phiếu kiểm kê nào chờ duyệt.' : 'Không có phiếu kiểm kê nào.'} /></div>
          ) : (
            <>
              {/* 1024: người lập nằm dưới nơi kiểm, số nguyên liệu nằm dưới số chênh lệch; từ 1280 tách cột riêng. */}
              <DataTable minWidth={640}>
                <thead><tr><Th>Mã kiểm kê · ngày gửi</Th><Th>Nơi kiểm</Th><Th className="hidden xl:table-cell">Người lập</Th><Th className="hidden text-right xl:table-cell">Số nguyên liệu</Th><Th className="text-right">Chênh lệch</Th><Th>Giá trị tăng / giảm</Th><Th>Trạng thái</Th></tr></thead>
                <tbody>
                  {list.data.items.map((r) => (
                    <tr key={r.id} {...rowLink(() => navigate(`/quan-ly/kiem-ke/${r.id}`))}>
                      <Td className="whitespace-nowrap">
                        <Link to={`/quan-ly/kiem-ke/${r.id}`} className="font-mono text-[12.5px] font-semibold hover:text-[var(--accent)]">{r.code}</Link>
                        <span className="block text-[12px] text-[var(--text-muted)]">{r.submittedAt ? formatDateTime(r.submittedAt) : '—'}</span>
                      </Td>
                      <Td className="whitespace-nowrap text-[13px]">
                        {STOCK_LOCATION[r.location]}
                        <span className="block text-[12px] text-[var(--text-muted)]">{STOCKTAKE_SCOPE[r.scope]}</span>
                        <span className="block text-[12px] text-[var(--text-muted)] xl:hidden">{r.createdBy}</span>
                      </Td>
                      <Td className="hidden whitespace-nowrap text-[13px] xl:table-cell">{r.createdBy}</Td>
                      <Td className="hidden text-right font-mono xl:table-cell">{r.itemCount}</Td>
                      <Td className="whitespace-nowrap text-right font-mono">
                        {r.diffCount}
                        <span className="block font-sans text-[12px] text-[var(--text-muted)] xl:hidden">/ {r.itemCount} nguyên liệu</span>
                      </Td>
                      <Td><Value row={r} /></Td>
                      <Td><StatusBadge status={r.status} /></Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <Pagination page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} pageSize={WAREHOUSE_PAGE_SIZE} onChange={setPage} unit="phiếu kiểm kê" />
            </>
          )}
        </Card>
      </div>
    </AppShell>
  );
}

export function StocktakeApprovalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = useStocktakeForApproval(id);
  const st = detail.data;
  return (
    <AppShell meta={{ label: st ? st.code : 'Phiếu kiểm kê', parent: 'Duyệt kiểm kê', parentTo: '/quan-ly/kiem-ke' }}>
      <div className="min-w-0 space-y-4">
        <SubPageHeader
          title={st ? `Phiếu kiểm kê ${st.code}` : 'Phiếu kiểm kê'}
          badge={st ? <StatusBadge status={st.status} /> : null}
          description="Quản lý nhà hàng chỉ duyệt hoặc từ chối toàn bộ phiếu, không sửa số đếm."
          backTo="/quan-ly/kiem-ke"
        />
        {detail.isError ? (
          <BlockError message="Không tìm thấy phiếu kiểm kê" onRetry={() => navigate('/quan-ly/kiem-ke')} />
        ) : !st ? (
          <Skeleton className="h-64" />
        ) : (
          <StocktakeView stocktake={st} mode="manager" onDecided={() => navigate('/quan-ly/kiem-ke')} />
        )}
      </div>
    </AppShell>
  );
}

export default StocktakesPage;
