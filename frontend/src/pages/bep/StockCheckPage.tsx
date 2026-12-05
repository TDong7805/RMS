import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RefreshCw, Search } from 'lucide-react';
import { getStockCheck } from '@/api/payroll';
import { KITCHEN_STREAM, setDishSoldOut } from '@/api/ordering';
import { KitchenShell, kBtnGhost, kInput } from '@/features/ordering/KitchenShell';
import { useLiveEvents } from '@/features/ordering/live';
import { matchesKeyword } from '@/lib/normalize';
import { cn } from '@/lib/cn';
import type { DishStock } from '@/types';

type View = 'dish' | 'ingredient';
type Level = '' | 'ok' | 'low' | 'out';

/**
 * "Đủ hàng" để màu trung tính (trước: cả 53 ô cùng màu xanh, ô sắp hết không nổi lên); chỉ Sắp hết / Hết hàng có màu,
 * kèm viền đậm. Danh sách xếp Hết → Sắp hết → Chưa có công thức → Đủ hàng.
 */
const LEVEL = {
  ok: { label: 'Đủ hàng', cls: 'bg-[var(--k-fill)] text-[var(--k-text)]', card: 'border-[var(--k-line)]' },
  low: { label: 'Sắp hết', cls: 'bg-[var(--k-cook)] text-[var(--k-on-cook)]', card: 'border-2 border-[var(--k-cook)]' },
  out: { label: 'Hết hàng', cls: 'bg-[var(--k-danger)] text-white', card: 'border-2 border-[var(--k-danger)]' },
} as const;

const LEVEL_ORDER: Record<string, number> = { out: 0, low: 1, none: 2, ok: 3 };

/** Mức của một món theo số phần còn làm được: 0 = hết, ≤ 5 = sắp hết. */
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
        .sort((a, b) => LEVEL_ORDER[dishLevel(a) ?? 'none'] - LEVEL_ORDER[dishLevel(b) ?? 'none'] || (a.portions ?? 0) - (b.portions ?? 0)),
    [q.data, keyword, category, level],
  );
  const ingredients = useMemo(
    () =>
      (q.data?.ingredients ?? [])
        .filter((i) => !keyword.trim() || matchesKeyword(i.name, keyword))
        .filter((i) => !level || i.level === level)
        .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]),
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
        <button type="button" className={kBtnGhost} onClick={() => void q.refetch()} disabled={q.isFetching}>
          <RefreshCw size={15} className={q.isFetching ? 'animate-spin' : ''} />Làm mới
        </button>
      }
    >
      <div className="mx-auto max-w-[1200px] space-y-4">
        <div>
          <p className="text-[13.5px] text-[var(--k-muted)]">Tồn kho lấy từ khu Kho. Số phần ước tính = tồn ÷ định lượng một phần (theo nguyên liệu thiếu nhất). Bán món không tự trừ kho.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[var(--k-fill-2)] p-0.5 text-[14px] font-semibold" role="tablist" aria-label="Cách xem">
            <button type="button" role="tab" aria-selected={view === 'dish'} onClick={() => setView('dish')} className={cn('rounded-md px-3 py-1.5', view === 'dish' && 'bg-[var(--k-invert-bg)] text-[var(--k-invert-text)]')}>Theo món</button>
            <button type="button" role="tab" aria-selected={view === 'ingredient'} onClick={() => setView('ingredient')} className={cn('rounded-md px-3 py-1.5', view === 'ingredient' && 'bg-[var(--k-invert-bg)] text-[var(--k-invert-text)]')}>Theo nguyên liệu</button>
          </div>
          <label className={cn(kInput, 'flex items-center gap-2')}>
            <Search size={15} className="text-[var(--k-muted)]" />
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={view === 'dish' ? 'Tìm món…' : 'Tìm nguyên liệu…'} className="w-[180px] bg-transparent outline-none" aria-label="Tìm" />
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
                className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13.5px] font-semibold', level === lv ? 'border-transparent bg-[var(--k-invert-bg)] text-[var(--k-invert-text)]' : 'border-[var(--k-line)] bg-[var(--k-surface)]')}
              >
                {lv ? LEVEL[lv].label : 'Tất cả'}
                <span className={cn('rounded-full px-1.5 font-mono text-[12px]', level === lv ? 'bg-[var(--k-surface)] text-[var(--k-text)]' : 'bg-[var(--k-fill-2)]')}>{levelCount(lv)}</span>
              </button>
            ))}
          </div>
        </div>

        {q.isError ? (
          <p className="py-16 text-center text-[var(--k-muted)]">Không tải được dữ liệu. <button type="button" className="underline" onClick={() => void q.refetch()}>Thử lại</button></p>
        ) : !q.data ? (
          <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-[var(--k-fill)]" />)}</div>
        ) : view === 'dish' ? (
          dishes.length === 0 ? (
            <p className="py-16 text-center text-[var(--k-muted)]">Không có món phù hợp.</p>
          ) : (
            <ul className="grid gap-2 md:grid-cols-2">
              {dishes.map((d) => {
                const lv = dishLevel(d);
                return (
                  <li key={d.id} className={cn('flex items-center gap-3 rounded-xl border bg-[var(--k-surface)] p-3', lv ? LEVEL[lv].card : 'border-[var(--k-line)]')}>
                    <div className={cn('grid h-14 w-16 shrink-0 place-items-center rounded-lg text-center', lv ? LEVEL[lv].cls : 'bg-[var(--k-fill)] text-[var(--k-muted)]')}>
                      {d.portions === null ? <span className="text-[12px] font-semibold leading-tight">Chưa có<br />công thức</span> : (
                        <span><b className="block font-mono text-[22px] leading-none">{d.portions >= 99999 ? '∞' : d.portions}</b><span className="text-[12px]">phần</span></span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15.5px] font-bold text-[var(--k-text)]">
                        {d.name}
                        {d.soldOut ? <span className="ml-2 rounded bg-[var(--k-danger-soft)] px-1.5 text-[12px] font-semibold text-[var(--k-danger)]">Tạm hết hôm nay</span> : null}
                        {!d.selling ? <span className="ml-2 rounded bg-[var(--k-fill-2)] px-1.5 text-[12px] text-[var(--k-muted)]">Ngừng bán</span> : null}
                      </p>
                      <p className="text-[12.5px] text-[var(--k-muted)]">{d.categoryName}</p>
                      {d.hasRecipe ? (
                        <p className="truncate text-[12.5px] text-[var(--k-muted)]">Giới hạn bởi: {d.limiting.join(', ')}</p>
                      ) : (
                        <Link to={`/bep/cong-thuc/${d.id}`} className="text-[12.5px] text-[var(--k-brand)] hover:underline">Khai báo công thức →</Link>
                      )}
                    </div>
                    {d.portions === 0 && !d.soldOut && d.selling ? (
                      <button type="button" className="shrink-0 rounded-lg bg-[var(--k-danger-soft)] px-3 py-1.5 text-[13px] font-semibold text-[var(--k-danger)] hover:bg-[var(--k-danger-soft)]" disabled={soldOut.isPending} onClick={() => soldOut.mutate(d)}>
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
          <div className="overflow-x-auto rounded-xl border border-[var(--k-line)]">
            <table className="w-full min-w-[760px] text-[14px]">
              <thead className="bg-[var(--k-fill)] text-left text-[12.5px] text-[var(--k-muted)]">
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
                  <tr key={i.id} className="border-t border-[var(--k-line)]">
                    <td className="px-3 py-2"><b className="text-[var(--k-text)]">{i.name}</b> <span className="font-mono text-[12px] text-[var(--k-muted)]">{i.code}</span></td>
                    <td className="px-3 py-2 text-right font-mono">{qty(i.stock)} {i.unit}</td>
                    <td className="px-3 py-2 text-right font-mono text-[var(--k-muted)]">{qty(i.minLevel)} {i.unit}</td>
                    <td className="px-3 py-2"><span className={cn('rounded px-2 py-0.5 text-[12.5px] font-semibold', LEVEL[i.level].cls)}>{LEVEL[i.level].label}</span></td>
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
