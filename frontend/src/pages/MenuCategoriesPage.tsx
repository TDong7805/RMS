import { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, FolderTree, Plus } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Field, ImageUpload, SearchInput, TextInput } from '@/components/common/Form';
import { ConfirmDialog, Modal } from '@/components/common/Modal';
import { DataTable, TableSkeleton, Td, Th, Toolbar } from '@/components/common/PageParts';
import { RowActions } from '@/components/common/RowActions';
import { DishThumb, SaleSwitch } from '@/features/dishes/DishParts';
import { MenuLayout } from '@/features/dishes/MenuLayout';
import { reorderCategories, saveCategory } from '@/api/dishes';
import { qk, useCategories } from '@/features/management/queries';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { cn } from '@/lib/cn';
import { matchesKeyword } from '@/lib/normalize';
import type { DishCategory } from '@/types';

type Draft = { id?: string; name: string; active: boolean; image: string | null };

/**
 * Thực đơn › tab Danh mục (mục B8): danh sách trên trang, thêm / sửa mở hộp nhỏ.
 * Danh mục đang ẩn thì khách không thấy cả danh mục lẫn món trong đó, và không chọn được khi thêm món mới;
 * ảnh danh mục hiện ở dải danh mục của trang khách gọi món. Thứ tự (nút lên / xuống) là thứ tự khách thấy.
 */
export function MenuCategoriesPage() {
  const categories = useCategories();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');

  const save = useApiMutation(saveCategory, {
    invalidate: [qk.categories, qk.dishes],
    success: (c, v) => (v.id ? `Đã cập nhật danh mục ${c.name}` : `Đã thêm danh mục ${c.name}`),
    onFieldErrors: (f) => setError(f.name ?? ''),
    onSuccess: () => setDraft(null),
  });
  const toggle = useApiMutation(saveCategory, {
    invalidate: [qk.categories, qk.dishes],
    success: (c) => `${c.name}: ${c.active ? 'đang hiện cho khách' : 'đã ẩn'}`,
    onSuccess: () => setToHide(null),
  });
  const reorder = useApiMutation(reorderCategories, {
    invalidate: [qk.categories, qk.dishes],
    success: () => 'Đã đổi thứ tự danh mục',
  });
  const [toHide, setToHide] = useState<(DishCategory & { dishCount: number }) | null>(null);
  const [keyword, setKeyword] = useState('');
  const all = categories.data ?? [];
  const rows = all.filter((c) => matchesKeyword(c.name, keyword));
  /** Tìm đang lọc bớt dòng thì không đổi thứ tự (dễ nhầm vị trí). */
  const canMove = !keyword && !reorder.isPending;
  const move = (index: number, step: -1 | 1) => {
    const ids = all.map((c) => c.id);
    const target = index + step;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate(ids);
  };
  /** Ẩn danh mục (khách không thấy cả danh mục) thì hỏi lại; hiện lại thì làm ngay. */
  const requestToggle = (c: DishCategory & { dishCount: number }) =>
    c.active ? setToHide(c) : toggle.mutate({ id: c.id, name: c.name, active: true });

  const open = (d: Draft) => {
    setError('');
    setDraft(d);
  };

  return (
    <MenuLayout
      tab="categories"
      action={<Button leadingIcon={<Plus size={15} />} onClick={() => open({ name: '', active: true, image: null })}>Thêm danh mục</Button>}
    >
      <Card className="overflow-hidden">
        {all.length > 0 ? (
          <Toolbar>
            <SearchInput value={keyword} onChange={setKeyword} placeholder="Tìm danh mục…" className="w-full sm:w-[280px]" />
            <p className="text-[13px] text-[var(--text-muted)]">Thứ tự dưới đây là thứ tự khách thấy trên thực đơn.</p>
          </Toolbar>
        ) : null}
        {categories.isError ? (
          <div className="p-5"><BlockError onRetry={() => void categories.refetch()} retrying={categories.isFetching} /></div>
        ) : categories.isLoading || !categories.data ? (
          <TableSkeleton cols={4} />
        ) : !categories.data.length ? (
          <div className="p-5"><EmptyState icon={FolderTree} title="Chưa có danh mục" description="Bắt đầu bằng nút “Thêm danh mục”." /></div>
        ) : !rows.length ? (
          <div className="p-5"><EmptyState icon={FolderTree} title="Không có danh mục phù hợp" description="Thử từ khóa khác." /></div>
        ) : (
          <DataTable minWidth={620}>
            <thead>
              <tr>
                <Th className="w-[88px]">Thứ tự</Th>
                <Th>Danh mục</Th>
                <Th className="text-right">Số món</Th>
                <Th>Trạng thái</Th>
                <Th className="text-right"><span className="sr-only">Thao tác</span></Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const index = all.indexOf(c);
                return (
                <tr key={c.id} className="group hover:bg-[var(--bg-subtle)]">
                  <Td>
                    <div className="flex items-center gap-1">
                      <MoveButton label={`Đưa ${c.name} lên trên`} disabled={!canMove || index === 0} onClick={() => move(index, -1)}>
                        <ArrowUp size={15} />
                      </MoveButton>
                      <MoveButton label={`Đưa ${c.name} xuống dưới`} disabled={!canMove || index === all.length - 1} onClick={() => move(index, 1)}>
                        <ArrowDown size={15} />
                      </MoveButton>
                    </div>
                  </Td>
                  <Td>
                    <div className="flex min-w-0 items-center gap-3">
                      <DishThumb dish={{ image: c.image, name: c.name }} fit="contain" />
                      <span className={cn('truncate font-semibold', !c.active && 'text-[var(--text-muted)]')}>{c.name}</span>
                    </div>
                  </Td>
                  <Td className="text-right font-mono">{c.dishCount}</Td>
                  <Td>
                    <SaleSwitch
                      checked={c.active}
                      onLabel="Đang hiện"
                      offLabel="Đang ẩn"
                      label={`Hiện danh mục ${c.name} cho khách`}
                      disabled={toggle.isPending}
                      onChange={() => requestToggle(c)}
                    />
                  </Td>
                  <Td className="text-right">
                    <RowActions quiet
                      name={c.name}
                      onPrimary={() => open({ id: c.id, name: c.name, active: c.active, image: c.image })}
                      items={[
                        c.active
                          ? { label: 'Ẩn danh mục', icon: <EyeOff size={15} />, onSelect: () => requestToggle(c), disabled: toggle.isPending }
                          : { label: 'Hiện lại danh mục', icon: <Eye size={15} />, onSelect: () => requestToggle(c), disabled: toggle.isPending },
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

      <ConfirmDialog
        open={Boolean(toHide)}
        onOpenChange={(o) => !o && setToHide(null)}
        tone="primary"
        title={`Ẩn danh mục “${toHide?.name ?? ''}”?`}
        description={
          toHide?.dishCount
            ? `${toHide.dishCount} món trong danh mục cũng ẩn khỏi thực đơn, khách không gọi được. Món vẫn giữ nguyên, hiện lại danh mục là khách thấy lại.`
            : 'Danh mục sẽ ẩn khỏi thực đơn của khách. Hiện lại lúc nào cũng được.'
        }
        confirmLabel="Ẩn danh mục"
        loading={toggle.isPending}
        onConfirm={() => toHide && toggle.mutate({ id: toHide.id, name: toHide.name, active: false })}
      />

      <Modal
        open={Boolean(draft)}
        onOpenChange={(o) => !o && setDraft(null)}
        size="sm"
        title={draft?.id ? 'Sửa danh mục' : 'Thêm danh mục'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>Hủy</Button>
            <Button loading={save.isPending} onClick={() => draft && save.mutate(draft)}>Lưu</Button>
          </>
        }
      >
        {draft ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(draft);
            }}
          >
            <Field label="Tên danh mục" htmlFor="cat-name" required error={error}>
              <TextInput
                id="cat-name"
                autoFocus
                value={draft.name}
                maxLength={50}
                invalid={Boolean(error)}
                onChange={(e) => {
                  setError('');
                  setDraft({ ...draft, name: e.target.value });
                }}
                placeholder="VD: Bít tết Úc"
              />
            </Field>
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-[var(--text-primary)]">Ảnh danh mục</p>
              <div className="w-[150px]">
                <ImageUpload value={draft.image} onChange={(image) => setDraft({ ...draft, image })} label="Chọn ảnh" />
              </div>
              <p className="mt-1.5 text-[12px] leading-4 text-[var(--text-muted)]">Hiện ở dải danh mục trang gọi món. Nên dùng ảnh món tách nền.</p>
            </div>
          </form>
        ) : null}
      </Modal>
    </MenuLayout>
  );
}

function MoveButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-8 w-8 place-items-center rounded-[var(--radius-icon,6px)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}

export default MenuCategoriesPage;
