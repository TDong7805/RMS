import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RefreshCw, Search } from 'lucide-react';
import { getStockCheck } from '@/api/payroll';
import { KITCHEN_STREAM, setDishSoldOut } from '@/api/ordering';
import { KitchenShell, kBarBtn, kInput } from '@/features/ordering/KitchenShell';
import { useLiveEvents } from '@/features/ordering/live';
import { matchesKeyword } from '@/lib/normalize';
import { cn } from '@/lib/cn';
import type { DishStock } from '@/types';

type View = 'dish' | 'ingredient';
type Level = '' | 'ok' | 'low' | 'out';

const LEVEL = {
  // #28: đủ hàng để màu trung tính — chỉ sắp hết / hết hàng mới có màu, nổi lên giữa hàng chục ô.
  ok: { label: 'Đủ hàng', cls: 'bg-[var(--k-fill)] text-[var(--k-muted)]' },
  low: { label: 'Sắp hết', cls: 'bg-[var(--k-cook-soft)] text-[var(--k-cook-text)]' },
  out: { label: 'Hết hàng', cls: 'bg-[var(--k-danger-soft)] text-[var(--k-danger)]' },
} as const;

/** Mức của một món theo số phần còn làm được: 0 = hết, ≤ 5 = sắp hết. */
/** Thứ tự nghiêm trọng: hết hàng → sắp hết → chưa có công thức → đủ hàng. */
const RANK: Record<string, number> = { out: 0, low: 1, none: 2, ok: 3 };

const dishLevel = (d: DishStock): Exclude<Level, ''> | null => (d.portions === null ? null : d.portions === 0 ? 'out' : d.portions <= 5 ? 'low' : 'ok');
const qty = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 3 });

/** UC-BEP-06: kiểm tra nguyên liệu — số phần còn làm được theo công thức, tồn kho từng nguyên liệu (chỉ đọc). */
export default function StockCheckPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['bep', 'stock-check'], queryFn: getStockCheck, refetchInterval: 60_000 });
  useLiveEvents(KITCHEN_STREAM, [['bep', 'stock-check']]);
  const [view, setView] = useState<View>('dish');
  const [keyword, setKeyword] = useState('');
  const [level, setLevel] = useState<Level>('');
  const [category, setCategory] = useState('');

  const soldOut = useMutation({
    mutationFn: (d: DishStock) => setDishSoldOut(d.id, true),
    onSuccess: (_, d) => {
      toast.success(`Đã đánh dấu tạm hết ${d.name}`);
      void qc.invalidateQueries({ queryKey: ['bep'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không lưu được'),
  });

  const dishes = useMemo(
    () =>
      (q.data?.dishes ?? [])
        .filter((d) => !keyword.trim() || matchesKeyword(d.name, keyword))
        .filter((d) => !category || d.categoryId === category)
        .filter((d) => !level || dishLevel(d) === level)
        .sort((a, b) => RANK[dishLevel(a) ?? 'none'] - RANK[dishLevel(b) ?? 'none']),
    [q.data, keyword, category, level],
  );
  const ingredients = useMemo(
    () =>
      (q.data?.ingredients ?? [])
        .filter((i) => !keyword.trim() || matchesKeyword(i.name, keyword))
        .filter((i) => !level || i.level === level)
        .sort((a, b) => RANK[a.level] - RANK[b.level]),
    [q.data, keyword, level],
  );

  // Số đếm theo tình trạng (theo cách xem, từ khóa, danh mục đang chọn).
  const levelCount = (lv: Level) =>
    view === 'dish'
      ? (q.data?.dishes ?? []).filter((d) => (!keyword.trim() || matchesKeyword(d.name, keyword)) && (!category || d.categoryId === category) && (!lv || dishLevel(d) === lv)).length
      : (q.data?.ingredients ?? []).filter((i) => (!keyword.trim() || matchesKeyword(i.name, keyword)) && (!lv || i.level === lv)).length;

  return (
    <KitchenShell
      title="Kiểm tra nguyên liệu"
      actions={
        <button type="button" className={kBarBtn} onClick={() => void q.refetch()} disabled={q.isFetching}>
          <RefreshCw size={17} className={q.isFetching ? 'animate-spin' : ''} aria-hidden />Làm mới
        </button>
      }
    >
      <div className="mx-auto max-w-[1200px] space-y-4">
        <div>
          <p className="text-[14px] text-[var(--k-muted)]">Món xuống bếp đã tự trừ nguyên liệu trong kho, hủy món thì cộng lại. Số phần còn làm được tính theo nguyên liệu hết trước.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[var(--k-fill-2)] p-0.5 text-[15px] font-semibold" role="tablist" aria-label="Cách xem">
            <button type="button" role="tab" aria-selected={view === 'dish'} onClick={() => setView('dish')} className={cn('min-h-11 rounded-md px-3.5', view === 'dish' ? 'bg-[var(--k-invert-bg)] text-[var(--k-invert-text)]' : 'text-[var(--k-text)]')}>Theo món</button>
            <button type="button" role="tab" aria-selected={view === 'ingredient'} onClick={() => setView('ingredient')} className={cn('min-h-11 rounded-md px-3.5', view === 'ingredient' ? 'bg-[var(--k-invert-bg)] text-[var(--k-invert-text)]' : 'text-[var(--k-text)]')}>Theo nguyên liệu</button>
          </div>
          <label className={cn(kInput, 'flex items-center gap-2 py-0 focus-within:border-[var(--k-brand)] focus-within:ring-2 focus-within:ring-[var(--k-brand)]')}>
            <Search size={17} className="text-[var(--k-muted)]" aria-hidden />
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={view === 'dish' ? 'Tìm món…' : 'Tìm nguyên liệu…'} className="min-h-11 w-[200px] bg-transparent outline-none placeholder:text-[var(--k-muted)]" aria-label={view === 'dish' ? 'Tìm món' : 'Tìm nguyên liệu'} />
          </label>
          {view === 'dish' ? (
            <select aria-label="Lọc danh mục" value={category} onChange={(e) => setCategory(e.target.value)} className={kInput}>
              <option value="">Tất cả danh mục</option>
              {(q.data?.categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          ) : null}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Lọc tình trạng">
            {(['', 'out', 'low', 'ok'] as Level[]).map((lv) => (
              <button
                key={lv || 'all'}
                type="button"
                role="tab"
                aria-selected={level === lv}
                onClick={() => setLevel(lv)}
                className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 text-[15px] font-semibold', level === lv ? 'border-transparent bg-[var(--k-invert-bg)] text-[var(--k-invert-text)]' : 'border-[var(--k-line-strong)] bg-[var(--k-surface)]')}
              >
                {lv ? LEVEL[lv].label : 'Tất cả'}
                <span className={cn('rounded-full px-1.5 text-[13px] font-bold tabular-nums', level === lv ? 'bg-[var(--k-surface)] text-[var(--k-text)]' : 'bg-[var(--k-fill-2)]')}>{levelCount(lv)}</span>
              </button>
            ))}
          </div>
        </div>

        {q.isError ? (
          <p className="py-16 text-center text-[var(--k-muted)]">Không tải được dữ liệu. <button type="button" className="min-h-11 px-2 underline" onClick={() => void q.refetch()}>Thử lại</button></p>
        ) : !q.data ? (
          <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-[var(--k-fill)]" />)}</div>
        ) : view === 'dish' ? (
          dishes.length === 0 ? (
            <p className="py-16 text-center text-[var(--k-muted)]">Không có món phù hợp.</p>
          ) : (
            <ul className="grid gap-2 md:grid-cols-2">
              {dishes.map((d) => {
                const lv = dishLevel(d);
                return (
                  <li key={d.id} className={cn('flex items-center gap-3 rounded-lg border bg-[var(--k-surface)] p-3', lv === 'out' ? 'border-2 border-[var(--k-danger)]' : lv === 'low' ? 'border-2 border-[var(--k-cook)]' : 'border-[var(--k-line)]')}>
                    <div className={cn('grid h-14 w-16 shrink-0 place-items-center rounded-lg text-center', lv ? LEVEL[lv].cls : 'bg-[var(--k-fill)] text-[var(--k-muted)]')}>
                      {d.portions === null ? <span className="text-[12.5px] font-semibold leading-tight">Chưa có<br />công thức</span> : (
                        <span><b className="block text-[22px] font-extrabold leading-none tabular-nums">{d.portions >= 99999 ? '∞' : d.portions}</b><span className="text-[12.5px] font-semibold">phần</span></span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[16px] font-bold text-[var(--k-text)]">
                        {d.name}
                        {d.soldOut ? <span className="ml-2 rounded bg-[var(--k-danger-soft)] px-1.5 text-[12.5px] font-semibold text-[var(--k-danger)]">Tạm hết hôm nay</span> : null}
                        {!d.selling ? <span className="ml-2 rounded border border-[var(--k-line-strong)] px-1.5 text-[12.5px] font-semibold text-[var(--k-text)]">Ngừng bán</span> : null}
                      </p>
                      <p className="text-[13px] text-[var(--k-muted)]">{d.categoryName}</p>
                      {d.hasRecipe ? (
                        <p className="truncate text-[13px] text-[var(--k-muted)]">Hết trước vì: {d.limiting.join(', ')}</p>
                      ) : (
                        <Link to={`/bep/cong-thuc/${d.id}`} className="inline-flex min-h-11 items-center text-[14px] font-semibold text-[var(--k-brand)] underline-offset-2 hover:underline">Nhập công thức →</Link>
                      )}
                    </div>
                    {d.portions === 0 && !d.soldOut && d.selling ? (
                      <button type="button" className="min-h-11 shrink-0 rounded-lg border border-[var(--k-danger)] px-3.5 text-[14px] font-semibold text-[var(--k-danger)] hover:bg-[var(--k-danger-soft)]" disabled={soldOut.isPending} onClick={() => soldOut.mutate(d)}>
                        Đánh dấu tạm hết
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )
        ) : ingredients.length === 0 ? (
          <p className="py-16 text-center text-[var(--k-muted)]">Không có nguyên liệu phù hợp.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--k-line)] bg-[var(--k-surface)]">
            <table className="w-full min-w-[760px] text-[14px]">
              <thead className="bg-[var(--k-surface-2)] text-left text-[13px] text-[var(--k-muted)]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Nguyên liệu</th>
                  <th className="px-3 py-2 text-right font-semibold">Tồn hiện tại</th>
                  <th className="px-3 py-2 text-right font-semibold">Tồn tối thiểu</th>
                  <th className="px-3 py-2 font-semibold">Tình trạng</th>
                  <th className="px-3 py-2 font-semibold">Món dùng nguyên liệu</th>
                </tr>
              </thead>
              <tbody>
                {ingredients.map((i) => (
                  <tr key={i.id} className={cn('border-t border-[var(--k-line)]', i.level === 'out' && 'bg-[var(--k-danger-soft)]', i.level === 'low' && 'bg-[var(--k-cook-soft)]')}>
                    <td className="px-3 py-2"><b className="text-[var(--k-text)]">{i.name}</b> <span className="text-[12.5px] text-[var(--k-muted)]">{i.code}</span></td>
                    <td className="px-3 py-2 text-right tabular-nums">{qty(i.stock)} {i.unit}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--k-muted)]">{qty(i.minLevel)} {i.unit}</td>
                    <td className="px-3 py-2"><span className={cn('rounded px-2 py-0.5 text-[13px] font-semibold', LEVEL[i.level].cls)}>{LEVEL[i.level].label}</span></td>
                    <td className="px-3 py-2 text-[13px] text-[var(--k-muted)]">{i.dishes.length ? i.dishes.join(', ') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </KitchenShell>
  );
}
