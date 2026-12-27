import { thumb } from '@/lib/thumb';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Flame, LayoutGrid, List, Minus, Plus, Search, Send, ShoppingBag, UtensilsCrossed, X } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { ConfirmDialog } from '@/components/common/Modal';
import { getWaiterFloor, getWaiterMenu, waiterSendItems, WAITER_KEYS } from '@/api/waiter';
import { newSubmitId, type SendLine } from '@/api/ordering';
import { WaiterShell } from '@/features/waiter/WaiterShell';
import { SetDetailScreen } from '@/features/ordering/QrMenuExtras';
import '@/features/ordering/qr-theme.css';
import { formatCurrency } from '@/lib/format';
import { matchesKeyword } from '@/lib/normalize';
import { cn } from '@/lib/cn';
import type { CartSetPart, MenuDish, MenuSet } from '@/types';
import { useWaiterLock } from '@/features/waiter/lock';

const SETS = '__sets';
/** Bàn giao 4.4d: chế độ "danh sách gọn" (mỗi món một dòng, không ảnh) — nhớ theo máy. */
const VIEW_KEY = 'rms-waiter-menu-view';

/** Một dòng giỏ: món lẻ hoặc set (kèm các món con đã chọn loại / độ chín). */
type Line = { key: string; dishId?: string; setId?: string; name: string; image: string | null; price: number; qty: number; note: string; parts?: CartSetPart[] };

/**
 * Thực đơn cho Nhân viên phục vụ (D15 — giao diện kiểu Square: khối bo tròn, ảnh món tròn, nút lớn cuối màn).
 *  - /phuc-vu/thuc-don          : tra cứu (thành phần, dị nguyên, độ cay, món đã hết) để tư vấn khách.
 *  - /phuc-vu/goi-mon/:tableId  : gọi món hộ khách — lưới món có nút +, set mở màn chi tiết như trang QR (chọn độ chín,
 *    loại nước), giỏ dạng danh sách (ảnh, giá, ghi chú, − / +), nút lớn "Gửi bếp · tổng tiền".
 * 11/12/2026 (lần 3): thanh trên ghi rõ "Gọi món · Bàn X" + nút quay lại, ẩn tab dưới; giỏ giữ theo bàn trong phiên
 * (sessionStorage) — rời trang khi giỏ còn món thì hỏi lại. Bo góc nhỏ theo khu nhân viên.
 * 13/12/2026 (bàn giao 4.4d): nút "Danh sách gọn" cạnh ô tìm — mỗi món một dòng (tên, giá, nút +), thấy nhiều món hơn
 * trên một màn hình khi khách gọi nhanh.
 */
const cartKey = (tableId: string) => `rms.waiter.cart.${tableId}`;
const loadCart = (tableId: string | undefined): Line[] => {
  if (!tableId) return [];
  try {
    return JSON.parse(sessionStorage.getItem(cartKey(tableId)) ?? '[]') as Line[];
  } catch {
    return [];
  }
};
export default function WaiterMenuPage() {
  const { tableId } = useParams();
  const ordering = Boolean(tableId);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const menu = useQuery({ queryKey: WAITER_KEYS.menu, queryFn: getWaiterMenu, staleTime: 60_000 });
  const floor = useQuery({ queryKey: WAITER_KEYS.floor, queryFn: getWaiterFloor, enabled: ordering });
  const table = floor.data?.floor.tables.find((t) => t.id === tableId);
  const [cat, setCat] = useState<string>('');
  const [keyword, setKeyword] = useState('');
  const [detail, setDetail] = useState<MenuDish | null>(null);
  const [openSet, setOpenSet] = useState<MenuSet | null>(null);
  const [cart, setCart] = useState<Line[]>(() => loadCart(tableId));
  const [cartOpen, setCartOpen] = useState(false);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [compact, setCompact] = useState(() => localStorage.getItem(VIEW_KEY) === 'list');
  const toggleView = () => setCompact((v) => {
    localStorage.setItem(VIEW_KEY, v ? 'grid' : 'list');
    return !v;
  });
  const listClass = compact
    ? 'mx-auto max-w-3xl divide-y divide-[var(--border)] overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)]'
    : 'mx-auto grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-3';
  useEffect(() => {
    if (!tableId) return;
    if (cart.length) sessionStorage.setItem(cartKey(tableId), JSON.stringify(cart));
    else sessionStorage.removeItem(cartKey(tableId));
  }, [cart, tableId]);
  const back = () => (cart.length ? setLeaveAsk(true) : navigate('/phuc-vu/so-do'));

  const m = menu.data;
  const catId = cat || m?.categories[0]?.id || '';
  const dishes = useMemo(() => {
    if (!m) return [];
    const kw = keyword.trim();
    return m.dishes.filter((d) => (kw ? matchesKeyword(`${d.name} ${d.variantLabel ?? ''} ${d.ingredients}`, kw) : d.categoryId === catId));
  }, [m, catId, keyword]);
  const sets = !keyword.trim() && catId === SETS ? m?.sets ?? [] : [];
  const byId = useMemo(() => new Map((m?.dishes ?? []).map((d) => [d.id, d])), [m]);
  const catName = (dishId: string) => { const d = byId.get(dishId); return d ? m?.categories.find((c) => c.id === d.categoryId)?.name : undefined; };
  const groupName = (d: MenuDish) => (d.groupId ? m?.groups.find((g) => g.id === d.groupId)?.name : null);
  const dishTitle = (d: MenuDish) => (d.variantLabel ? `${groupName(d) ?? d.name} – ${d.variantLabel}` : d.name);

  const qtyOf = (key: string) => cart.find((l) => l.key === key)?.qty ?? 0;
  const setQty = (key: string, qty: number) => setCart((c) => (qty <= 0 ? c.filter((l) => l.key !== key) : c.map((l) => (l.key === key ? { ...l, qty: Math.min(50, qty) } : l))));
  const addDish = (d: MenuDish, delta: number) => {
    const key = `d${d.id}`;
    const cur = qtyOf(key);
    if (cur) setQty(key, cur + delta);
    else if (delta > 0) setCart((c) => [...c, { key, dishId: d.id, name: dishTitle(d), image: d.image, price: d.price, qty: delta, note: '' }]);
  };
  const addSet = (s: MenuSet, parts: CartSetPart[], qty: number) => {
    const key = `s${s.id}|${parts.map((p) => `${p.dishId}:${p.qty}:${p.note}`).join(',')}`;
    const cur = qtyOf(key);
    if (cur) setQty(key, cur + qty);
    else setCart((c) => [...c, { key, setId: s.id, name: s.name, image: s.image, price: s.price, qty, note: '', parts }]);
  };
  const setCount = (s: MenuSet) => cart.filter((l) => l.setId === s.id).reduce((a, l) => a + l.qty, 0);
  const total = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const count = cart.reduce((s, l) => s + l.qty, 0);

  const { guard } = useWaiterLock();
  // V45: một mã cho mỗi giỏ — bấm gửi lại cùng giỏ (mạng chập chờn) không thành hai lượt món.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- cố ý: giỏ đổi thì đổi mã
  const submitId = useMemo(() => newSubmitId(), [cart]);
  const send = useMutation({
    mutationFn: guard(() => waiterSendItems(tableId!, cart.map<SendLine>((l) => (l.setId
      ? { setId: l.setId, qty: l.qty, parts: l.parts?.map((p) => ({ dishId: p.dishId, qty: p.qty, note: p.note })) }
      : { dishId: l.dishId, qty: l.qty, note: l.note })), submitId)),
    onSuccess: () => {
      toast.success(`Đã gửi ${count} món của bàn ${table?.code ?? ''} cho bếp`);
      setCart([]);
      sessionStorage.removeItem(cartKey(tableId!));
      void qc.invalidateQueries({ queryKey: WAITER_KEYS.all });
      navigate('/phuc-vu/so-do');
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không gửi được món'),
  });

  return (
    <WaiterShell title={ordering ? `Gọi món · Bàn ${table?.code ?? ''}` : 'Thực đơn'} onBack={ordering ? back : undefined} hideTabs={ordering} fill>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="space-y-2.5 border-b border-[var(--border)] bg-[var(--bg-surface)] p-3">
          <div className="flex gap-2">
            <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-3 focus-within:ring-2 focus-within:ring-[var(--accent)]">
              <Search size={17} aria-hidden className="text-[var(--text-muted)]" />
              <input value={keyword} onChange={(e) => setKeyword(e.target.value)} aria-label="Tìm món" placeholder="Tìm món, thành phần…" className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-[var(--text-muted)]" />
              {keyword ? <button type="button" aria-label="Xóa tìm kiếm" onClick={() => setKeyword('')} className="grid place-items-center text-[var(--text-muted)]"><X size={16} aria-hidden /></button> : null}
            </label>
            <button
              type="button"
              onClick={toggleView}
              aria-pressed={compact}
              aria-label={compact ? 'Xem dạng lưới có ảnh' : 'Xem danh sách gọn'}
              title={compact ? 'Xem dạng lưới có ảnh' : 'Xem danh sách gọn'}
              className="grid h-12 w-12 shrink-0 place-items-center rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              {compact ? <LayoutGrid size={19} aria-hidden /> : <List size={19} aria-hidden />}
            </button>
          </div>
          {!keyword.trim() && m ? (
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto [mask-image:linear-gradient(90deg,#000_90%,transparent)]" role="tablist" aria-label="Danh mục">
              {[...m.categories.map((c) => ({ id: c.id, name: c.name })), ...(m.sets.length ? [{ id: SETS, name: 'Set menu' }] : [])].map((c) => (
                <button key={c.id} type="button" role="tab" aria-selected={c.id === catId} onClick={() => setCat(c.id)} className={cn('shrink-0 rounded-[6px] px-3.5 text-[14px] font-semibold', c.id === catId ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]')}>{c.name}</button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--bg-page)] p-3">
          {menu.isError ? (
            <BlockError onRetry={() => void menu.refetch()} retrying={menu.isFetching} />
          ) : !m ? (
            <div className={compact ? 'space-y-2' : 'grid grid-cols-2 gap-3'}>{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className={compact ? 'h-12 rounded-[8px]' : 'h-48 rounded-[8px]'} />)}</div>
          ) : sets.length ? (
            <div className={listClass}>
              {sets.map((s) => (
                <MenuCard
                  compact={compact}
                  key={s.id}
                  name={s.name}
                  image={s.image}
                  price={s.price}
                  sub={`${s.items.length} món · gọi lẻ ${formatCurrency(s.originalPrice)}`}
                  onOpen={() => setOpenSet(s)}
                  action={ordering ? <RoundAdd count={setCount(s)} label={`Chọn ${s.name}`} onClick={() => setOpenSet(s)} /> : null}
                />
              ))}
            </div>
          ) : dishes.length === 0 ? (
            <EmptyState icon={UtensilsCrossed} title="Không có món phù hợp" />
          ) : (
            <div className={listClass}>
              {dishes.map((d) => (
                <MenuCard
                  compact={compact}
                  key={d.id}
                  name={dishTitle(d)}
                  image={d.image}
                  price={d.price}
                  soldOut={d.soldOut}
                  spicy={d.spicyLevel}
                  stacked={!compact && ordering && qtyOf(`d${d.id}`) > 0}
                  onOpen={() => setDetail(d)}
                  action={ordering ? (
                    qtyOf(`d${d.id}`) ? (
                      <Stepper value={qtyOf(`d${d.id}`)} onMinus={() => addDish(d, -1)} onPlus={() => addDish(d, 1)} />
                    ) : (
                      <RoundAdd count={0} label={`Thêm ${dishTitle(d)}`} disabled={d.soldOut} onClick={() => addDish(d, 1)} />
                    )
                  ) : null}
                />
              ))}
            </div>
          )}
        </div>

        {ordering && count ? (
          <div className="border-t border-[var(--border)] bg-[var(--bg-surface)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button type="button" onClick={() => setCartOpen(true)} className="flex h-14 w-full items-center gap-3 rounded-[8px] bg-[var(--accent)] px-5 text-white active:scale-[0.99]">
              <ShoppingBag size={19} aria-hidden />
              <span className="flex-1 text-left text-[16px] font-bold">Xem giỏ · {count} món</span>
              <span className="text-[16px] font-bold tabular-nums">{formatCurrency(total)}</span>
            </button>
          </div>
        ) : null}
      </div>

      {detail ? (
        <Sheet onClose={() => setDetail(null)} title={dishTitle(detail)}>
          {detail.image ? <img src={thumb(detail.image, 480)} alt="" className="mx-auto mb-3 aspect-square w-44 rounded-full object-cover shadow-md" /> : null}
          <p className="text-center text-[18px] font-bold tabular-nums text-[var(--accent)]">{formatCurrency(detail.price)}{detail.soldOut ? <span className="ml-2 text-[13px] text-[var(--danger-text)]">· Hết món hôm nay</span> : null}</p>
          {detail.description ? <p className="mt-2 text-[14px] text-[var(--text-secondary)]">{detail.description}</p> : null}
          <dl className="mt-3 space-y-2 rounded-[8px] bg-[var(--bg-subtle)] p-3 text-[13.5px]">
            <div><dt className="font-semibold">Thành phần</dt><dd className="text-[var(--text-secondary)]">{detail.ingredients || 'Chưa cập nhật'}</dd></div>
            <div><dt className="font-semibold">Chất gây dị ứng</dt><dd className={detail.allergens.length ? 'font-semibold text-[var(--warning)]' : 'text-[var(--text-secondary)]'}>{detail.allergens.length ? detail.allergens.join(', ') : 'Không có'}</dd></div>
            <div><dt className="font-semibold">Độ cay</dt><dd className="text-[var(--text-secondary)]">{['Không cay', 'Cay nhẹ', 'Cay vừa', 'Rất cay'][detail.spicyLevel] ?? '—'}</dd></div>
          </dl>
          {ordering && !detail.soldOut ? (
            <Button className="mt-4 h-12 w-full text-[15px]" leadingIcon={<Plus size={17} aria-hidden />} onClick={() => { addDish(detail, 1); setDetail(null); }}>Thêm vào giỏ · {formatCurrency(detail.price)}</Button>
          ) : null}
        </Sheet>
      ) : null}

      {openSet ? (
        ordering ? (
          <div className="qr-theme" data-qr-mode="light">
            <SetDetailScreen
              key={openSet.id}
              set={openSet}
              dishById={byId}
              categoryOf={catName}
              onBack={() => setOpenSet(null)}
              onAdd={(s, parts, q) => { addSet(s, parts, q); setOpenSet(null); toast.success(`Đã thêm ${s.name}`); }}
            />
          </div>
        ) : (
          <Sheet onClose={() => setOpenSet(null)} title={openSet.name}>
            {openSet.image ? <img src={thumb(openSet.image, 960)} alt="" className="mb-3 aspect-[16/10] w-full rounded-[8px] object-cover" /> : null}
            <p className="text-[18px] font-bold tabular-nums text-[var(--accent)]">{formatCurrency(openSet.price)} <span className="text-[13px] font-normal text-[var(--text-muted)] line-through">{formatCurrency(openSet.originalPrice)}</span></p>
            {openSet.description ? <p className="mt-2 text-[14px] text-[var(--text-secondary)]">{openSet.description}</p> : null}
            <ul className="mt-3 space-y-1 rounded-[8px] bg-[var(--bg-subtle)] p-3 text-[14px]">
              {openSet.items.map((i) => <li key={i.dishId}><b className="tabular-nums">{i.qty}×</b> {i.name}{i.allowVariant ? <span className="text-[12.5px] text-[var(--text-muted)]"> · đổi loại được</span> : null}</li>)}
            </ul>
          </Sheet>
        )
      ) : null}

      {cartOpen ? (
        <Sheet onClose={() => setCartOpen(false)} title={`Giỏ món – bàn ${table?.code ?? ''}`}>
          {cart.length === 0 ? <p className="text-[13.5px] text-[var(--text-muted)]">Giỏ trống.</p> : (
            <ul className="space-y-2.5">
              {cart.map((l) => (
                <li key={l.key} className="flex gap-3 rounded-[8px] border border-[var(--border)] p-3">
                  <Thumb image={l.image} size={56} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[14.5px] font-semibold leading-snug">{l.name}</p>
                        <p className="text-[15px] font-bold tabular-nums">{formatCurrency(l.price * l.qty)}</p>
                      </div>
                      <Stepper value={l.qty} onMinus={() => setQty(l.key, l.qty - 1)} onPlus={() => setQty(l.key, l.qty + 1)} />
                    </div>
                    {l.parts ? (
                      <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">{l.parts.map((p) => `${p.qty}× ${p.name}${p.note ? ` (${p.note})` : ''}`).join(' · ')}</p>
                    ) : (
                      <input
                        value={l.note}
                        maxLength={200}
                        aria-label={`Ghi chú ${l.name}`}
                        onChange={(e) => setCart((c) => c.map((x) => (x.key === l.key ? { ...x, note: e.target.value } : x)))}
                        placeholder="Ghi chú: ít cay, không hành…"
                        className="mt-2 h-11 w-full rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 outline-none placeholder:text-[var(--text-muted)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-[17px] font-bold"><span>Tổng</span><span className="tabular-nums">{formatCurrency(total)}</span></div>
          <button
            type="button"
            data-waiter-action
            disabled={!cart.length || send.isPending}
            onClick={() => send.mutate()}
            className="mt-3 flex h-14 w-full items-center gap-3 rounded-[8px] bg-[var(--accent)] px-5 text-white disabled:opacity-60"
          >
            <Send size={18} aria-hidden />
            <span className="flex-1 text-left text-[16px] font-bold">{send.isPending ? 'Đang gửi…' : 'Gửi bếp'}</span>
            <span className="text-[16px] font-bold tabular-nums">{formatCurrency(total)}</span>
          </button>
        </Sheet>
      ) : null}

      <ConfirmDialog
        open={leaveAsk}
        onOpenChange={setLeaveAsk}
        title={`Rời giỏ món bàn ${table?.code ?? ''}?`}
        description={`Giỏ còn ${count} món chưa gửi bếp. Giỏ vẫn được giữ — quay lại gọi món bàn này là thấy.`}
        confirmLabel="Về sơ đồ"
        cancelLabel="Ở lại"
        tone="primary"
        onConfirm={() => { setLeaveAsk(false); navigate('/phuc-vu/so-do'); }}
      />
    </WaiterShell>
  );
}

function Thumb({ image, size }: { image: string | null; size: number }) {
  return image ? (
    <img src={thumb(image, 160)} alt="" loading="lazy" decoding="async" className="shrink-0 rounded-full object-cover shadow-sm" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full bg-[var(--bg-subtle)]" style={{ width: size, height: size }}><UtensilsCrossed size={size / 3} aria-hidden className="text-[var(--text-muted)]" /></span>
  );
}

/** Thẻ món / set trên lưới: ảnh tròn, tên, giá, nút + / bộ đếm ở góc dưới. compact: một dòng không ảnh. */
function MenuCard({ name, image, price, sub, soldOut, spicy = 0, onOpen, action, stacked, compact }: {
  name: string; image: string | null; price: number; sub?: string; soldOut?: boolean; spicy?: number; onOpen: () => void; action: React.ReactNode;
  /** Bộ đếm − n + (rộng) xuống dòng riêng dưới giá, để giá không bị bẻ dòng trên thẻ hẹp. */
  stacked?: boolean;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div className={cn('flex min-h-14 items-center gap-2 px-3 py-1.5', soldOut && 'opacity-60')}>
        {/* Tên tối đa 2 dòng, giá ngay dưới tên: còn chỗ cho bộ đếm − n + bên phải mà tên không bị cắt cụt. */}
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 py-1 text-left" aria-label={`Xem ${name}`}>
          <span className="line-clamp-2 text-[14.5px] font-semibold leading-snug">
            {name}
            {spicy > 0 ? <span className="ml-1 inline-flex align-[-1px] text-[var(--danger)]" aria-label={['', 'Cay nhẹ', 'Cay vừa', 'Rất cay'][spicy]}>{Array.from({ length: spicy }, (_, i) => <Flame key={i} size={12} aria-hidden />)}</span> : null}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5">
            <span className="whitespace-nowrap text-[14px] font-bold tabular-nums">{formatCurrency(price)}</span>
            {soldOut ? <span className="rounded-[4px] bg-[var(--danger-soft)] px-1.5 text-[12px] font-bold text-[var(--danger-text)]">Hết món</span> : null}
          </span>
          {sub ? <span className="block truncate text-[12px] text-[var(--text-muted)]">{sub}</span> : null}
        </button>
        {action}
      </div>
    );
  }
  return (
    <div className={cn('flex flex-col rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-3', soldOut && 'opacity-60')}>
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col items-center text-center" aria-label={`Xem ${name}`}>
        <Thumb image={image} size={96} />
        <span className="mt-2 line-clamp-2 text-[14px] font-semibold leading-snug">{name}</span>
        {sub ? <span className="mt-0.5 text-[12px] text-[var(--text-muted)]">{sub}</span> : null}
        <span className="mt-1 flex items-center gap-1.5">
          {soldOut ? <span className="rounded-[4px] bg-[var(--danger-soft)] px-2 text-[12px] font-bold text-[var(--danger-text)]">Hết món</span> : null}
          {spicy > 0 ? <span className="inline-flex text-[var(--danger)]" aria-label={['', 'Cay nhẹ', 'Cay vừa', 'Rất cay'][spicy]}>{Array.from({ length: spicy }, (_, i) => <Flame key={i} size={12} aria-hidden />)}</span> : null}
        </span>
      </button>
      {stacked ? (
        <>
          <span className="mt-2 whitespace-nowrap text-center text-[15px] font-bold tabular-nums">{formatCurrency(price)}</span>
          <div className="mt-2">{action}</div>
        </>
      ) : (
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="whitespace-nowrap text-[15px] font-bold tabular-nums">{formatCurrency(price)}</span>
          {action}
        </div>
      )}
    </div>
  );
}

function RoundAdd({ count, label, disabled, onClick }: { count: number; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="relative grid shrink-0 place-items-center rounded-[6px] bg-[var(--accent)] text-white active:scale-95 disabled:bg-[var(--bg-subtle)] disabled:text-[var(--text-muted)]">
      <Plus size={19} aria-hidden />
      {count ? <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--text-primary)] px-1 text-[12px] font-bold text-white">{count}</span> : null}
    </button>
  );
}

function Stepper({ value, onMinus, onPlus }: { value: number; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-1 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)]">
      <button type="button" aria-label="Bớt" onClick={onMinus} className="grid place-items-center rounded-[6px] text-[var(--accent)]"><Minus size={16} aria-hidden /></button>
      <span className="w-6 text-center text-[15px] font-bold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" aria-label="Thêm" onClick={onPlus} className="grid place-items-center rounded-[6px] text-[var(--accent)]"><Plus size={16} aria-hidden /></button>
    </div>
  );
}

/**
 * Bảng trượt từ dưới lên (điện thoại) / hộp giữa màn hình (máy lớn). Hộp thoại đúng chuẩn: Esc đóng, con trỏ vào nút đóng,
 * Tab chỉ đi trong hộp, đóng thì trả con trỏ về nút đã mở.
 */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (!ref.current || !ref.current.contains(document.activeElement)) return;
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); return; }
      if (e.key !== 'Tab') return;
      const items = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), input, a[href]')];
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); if (opener?.isConnected) opener.focus(); };
  }, []);
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} aria-hidden />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-[12px] bg-[var(--bg-surface)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-sheet)] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[480px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[12px]">
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" aria-hidden />
        <div className="mb-3 flex items-start justify-between gap-2">
          <h2 className="text-[17px] font-bold">{title}</h2>
          <button type="button" data-autofocus aria-label="Đóng" onClick={onClose} className="grid shrink-0 place-items-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"><X size={18} aria-hidden /></button>
        </div>
        {children}
      </div>
    </>
  );
}
