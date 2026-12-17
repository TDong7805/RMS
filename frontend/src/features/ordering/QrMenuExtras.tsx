import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react';
import { Check, Plus } from '@phosphor-icons/react';
import { DishImage, Q, SPRING, Sheet, Stepper, vnd } from '@/features/ordering/QrParts';
import { Screen, ScreenHeader } from '@/features/ordering/QrScreens';
import { RECOMMENDED_DONENESS, buildNote, dishOptions } from '@/features/ordering/dishOptions';
import { shortDishName } from '@/lib/dishName';
import { AnimatedNumber } from '@/features/ordering/qrMotion';
import { cn } from '@/lib/cn';
import type { CartSetPart, MenuDish, QrMenuGroup, MenuSet } from '@/types';

/*
 * Phần thêm của trang gọi món cho thực đơn có nhóm món, set menu và món gọi thêm:
 *  - GroupPickSheet: bấm thẻ nhóm (vd. Nước ngọt có ga) → chọn số lượng từng loại (− / +) rồi bấm "Thêm vào giỏ".
 *  - SetSection / SetSlide: khung Set menu kiểu "tờ thực đơn in" (giấy kem, viền đôi vàng đồng), trượt từng set, chấm báo vị trí, ruy-băng % tiết kiệm.
 *  - SetDetailScreen: xem món trong set, chọn độ chín / sốt cho bít tết, chia số lon nước ngọt theo loại.
 *  - AddonStrip: hàng "Gọi thêm cho món này" trong màn chi tiết món.
 */

/* ---------------------------------------------------------------- Nhóm món: chọn loại */

/**
 * Bảng chọn loại trong nhóm (vd. Nước ngọt có ga): mỗi loại một dòng có − / +, số lượng chỉ là nháp trong bảng.
 * Bấm nút đáy "Thêm vào giỏ" / "Cập nhật giỏ" giỏ mới đổi (và ảnh mới bay vào giỏ). Đóng bảng = bỏ nháp.
 * Chạm ảnh / tên một loại → mở chi tiết món như bình thường.
 */
export function GroupPickSheet({ group, members, categoryName, qtyOf, onApply, onOpenDish, onClose }: {
  group: QrMenuGroup | null;
  members: MenuDish[];
  categoryName?: string;
  qtyOf: (dishId: string) => number;
  /** Số phần mới của từng loại (cả loại giảm về 0) + ghi chú nhanh áp cho phần thêm mới. */
  onApply: (changes: { dish: MenuDish; qty: number }[], note: string) => void;
  onOpenDish: (dish: MenuDish) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const groupId = group?.id;
  // Mở bảng: nháp bắt đầu bằng số đang có trong giỏ.
  useEffect(() => {
    if (!groupId) return;
    setDraft(Object.fromEntries(members.map((m) => [m.id, qtyOf(m.id)])));
    setPicked([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);
  const notes = useMemo(() => (members[0] ? dishOptions(categoryName, members[0].name).quickNotes : []), [members, categoryName]);
  const toggle = (n: string) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
  const q = (m: MenuDish) => draft[m.id] ?? 0;
  const before = members.reduce((sum, m) => sum + qtyOf(m.id), 0);
  const count = members.reduce((sum, m) => sum + q(m), 0);
  const total = members.reduce((sum, m) => sum + q(m) * m.price, 0);
  const changed = members.filter((m) => q(m) !== qtyOf(m.id));
  const label = !changed.length
    ? before ? 'Chưa thay đổi' : 'Chọn số lượng'
    : count === 0 ? 'Bỏ khỏi giỏ'
      : `${before ? 'Cập nhật giỏ' : 'Thêm vào giỏ'} · ${count} món · ${vnd(total)}`;
  return (
    <Sheet open={Boolean(group)} onClose={onClose} title={group?.name}>
      {/* Danh sách cuộn được; nút xác nhận luôn dính đáy bảng */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
        {group?.description ? <p className="-mt-1 text-[14px] text-[var(--qr-muted)]">{group.description}</p> : null}
        <ul className="mt-3 divide-y divide-[var(--qr-line)]">
          {members.map((m) => (
            <li key={m.id} className={cn('flex items-center gap-3 py-2.5', m.soldOut && 'opacity-55')}>
              <button type="button" onClick={() => onOpenDish(m)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Xem ${m.variantLabel ?? m.name}`}>
                <DishImage dish={m} categoryName={categoryName} soldOut={m.soldOut} className="h-[54px] w-[54px] shrink-0 rounded-[14px]" emojiSize={28} />
                <span className="min-w-0">
                  <span className="line-clamp-1 block text-[15px] font-semibold">{m.variantLabel ?? m.name}</span>
                  <span className="block text-[13px] font-bold text-[var(--qr-fire)]">{m.soldOut ? <span className="font-semibold text-[var(--qr-muted)]">Tạm hết</span> : vnd(m.price)}</span>
                </span>
              </button>
              {m.soldOut && !q(m) ? null : (
                <Stepper value={q(m)} max={m.soldOut ? q(m) : 20} onChange={(v) => setDraft((d) => ({ ...d, [m.id]: v }))} size="sm" />
              )}
            </li>
          ))}
        </ul>
        {notes.length ? (
          <div className="mt-3">
            <p className="mb-2 text-[13px] font-semibold text-[var(--qr-muted)]">Ghi chú cho phần thêm mới (tùy chọn)</p>
            <div className="flex flex-wrap gap-2">
              {notes.map((n) => (
                <button key={n} type="button" aria-pressed={picked.includes(n)} onClick={() => toggle(n)} className={cn('min-h-11 rounded-[12px] px-3.5 text-[14px] transition-shadow', picked.includes(n) ? 'font-semibold shadow-[inset_0_0_0_1.5px_var(--qr-text)]' : 'font-medium shadow-[inset_0_0_0_1px_var(--qr-line)]')}>{n}</button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div className="shrink-0 border-t border-[var(--qr-line)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          disabled={!changed.length}
          onClick={() => onApply(changed.map((m) => ({ dish: m, qty: q(m) })), picked.join(', '))}
          className={cn(Q.cta, 'w-full disabled:bg-[var(--qr-surface-2)] disabled:text-[var(--qr-muted)] disabled:opacity-100')}
        >
          {label}
        </motion.button>
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- Set menu: khung trượt, mỗi lần một set */

/** Thời gian mỗi set đứng yên trước khi tự sang set kế. */
const SLIDE_MS = 9000;

const saving = (s: MenuSet) => Math.max(0, s.originalPrice - s.price);
/** % tiết kiệm làm tròn xuống (không ghi quá mức thật); dưới 5% coi như không nêu. */
const savePercent = (s: MenuSet) => {
  if (!s.originalPrice) return 0;
  const p = Math.floor((saving(s) / s.originalPrice) * 100);
  return p >= 5 ? p : 0;
};

/**
 * Khu Set menu: thẻ nổi bật (bo 20px, viền màu lửa, ảnh bo 14px, ruy băng "GIẢM n%" treo từ mép trên), mỗi lần trọn một set.
 * Vuốt ngang để đổi set (hít đúng trang); tự sang set kế sau ~9 giây, tới set cuối thì chạy ngược lại.
 * Hàng chấm ở đáy chỉ báo có mấy set và đang ở set nào. Dừng tự chạy khi đang mở màn khác / ra khỏi màn hình / giảm chuyển động.
 */
export function SetSection({ sets, onOpen, paused }: { sets: MenuSet[]; onOpen: (s: MenuSet) => void; paused?: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionConfig();
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [touchedAt, setTouchedAt] = useState(0);
  const dir = useRef(1);
  const indexRef = useRef(0);
  indexRef.current = index;
  const n = sets.length;

  // Vị trí trang theo thanh cuộn (cả khi khách vuốt lẫn khi tự chạy).
  useEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    const onScroll = () => {
      const i = Math.round(sc.scrollLeft / Math.max(1, sc.clientWidth));
      if (i !== indexRef.current) setIndex(Math.max(0, Math.min(n - 1, i)));
    };
    sc.addEventListener('scroll', onScroll, { passive: true });
    return () => sc.removeEventListener('scroll', onScroll);
  }, [n]);

  // Chỉ tự chạy khi khung đang nằm trong màn hình.
  useEffect(() => {
    const sc = scroller.current;
    if (!sc || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.4 });
    io.observe(sc);
    return () => io.disconnect();
  }, []);

  // Tự sang trang: chuyển nhanh rồi đứng yên; tới đầu / cuối thì đổi chiều. Khách vừa chạm thì tính lại từ đầu.
  useEffect(() => {
    if (n < 2 || reduce || paused || !visible) return;
    const t = window.setTimeout(() => {
      const sc = scroller.current;
      if (!sc || document.hidden) return;
      const cur = indexRef.current;
      if (cur + dir.current > n - 1 || cur + dir.current < 0) dir.current = -dir.current;
      const next = cur + dir.current;
      sc.scrollTo({ left: next * sc.clientWidth, behavior: 'smooth' });
      setIndex(next);
    }, SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [index, n, reduce, paused, visible, touchedAt]);

  if (!n) return null;
  const best = Math.max(...sets.map(savePercent));
  return (
    <section className="pt-6">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="qr-display text-[26px]">Set menu</h2>
        {best > 0 ? <span className="shrink-0 text-[13px] font-semibold text-[var(--qr-fire)]">Tiết kiệm đến {best}%</span> : null}
      </div>
      <motion.div
        initial={{ y: 14 }}
        whileInView={{ y: 0 }}
        viewport={{ once: true, margin: '0px 0px -30px 0px' }}
        transition={SPRING}
        className="relative rounded-[20px] bg-[var(--qr-card)] p-2 shadow-[inset_0_0_0_1.5px_var(--qr-fire),0_18px_34px_-18px_rgba(26,18,16,0.55)]"
        aria-roledescription="carousel"
        aria-label="Set menu"
      >
        <div className="pb-3">
          <div
            ref={scroller}
            onPointerDown={() => setTouchedAt(Date.now())}
            onTouchStart={() => setTouchedAt(Date.now())}
            className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
          >
            {sets.map((s, i) => (
              <div key={s.id} className="w-full shrink-0 snap-center snap-always" aria-roledescription="slide" aria-label={`${i + 1} / ${n}`} aria-hidden={i !== index}>
                <SetSlide set={s} onOpen={() => onOpen(s)} />
              </div>
            ))}
          </div>
          {n > 1 ? (
            <div className="mt-1 flex justify-center gap-1.5" aria-hidden>
              {sets.map((s, i) => (
                <span
                  key={s.id}
                  className={cn('h-1 rounded-[12px] transition-all duration-300', i === index ? 'w-5 bg-[var(--qr-fire)]' : 'w-2.5 bg-[var(--qr-line)]')}
                />
              ))}
            </div>
          ) : null}
        </div>
      </motion.div>
    </section>
  );
}

function SetSlide({ set, onOpen }: { set: MenuSet; onOpen: () => void }) {
  const save = saving(set);
  const pct = savePercent(set);
  return (
    <div className="flex h-full flex-col p-2">
      <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`Xem ${set.name}`}>
        <div className="relative overflow-hidden rounded-[14px]">
          <DishImage dish={{ name: set.name, image: set.image }} thumbWidth={960} className="aspect-[16/10] w-full" emojiSize={56} />
          {pct ? (
            // Ruy băng treo (thẻ đánh dấu) từ mép trên, đuôi xẻ chữ V
            <span aria-label={`Giảm ${pct}%`} className="qr-ribbon absolute right-4 top-0 w-12 pb-3.5 pt-2 text-center">
              <span className="block text-[12px] font-bold leading-none">GIẢM</span>
              <span className="qr-display block text-[19px] leading-[1.12]">{pct}%</span>
            </span>
          ) : null}
          {set.sellFrom ? <span className="absolute bottom-2 left-2 rounded-full bg-[rgba(20,17,16,0.72)] px-2.5 py-1 text-[12px] font-semibold text-[#ede6da]">Bán {set.sellFrom.slice(0, 5)}–{set.sellTo?.slice(0, 5)}</span> : null}
        </div>
        <div className="px-1 pt-3">
          <p className="text-[17px] font-bold leading-snug">{set.name}</p>
          <ul className="mt-2 space-y-1">
            {set.items.map((it) => (
              <li key={it.dishId} className="flex items-baseline gap-1.5 text-[14px] leading-snug text-[var(--qr-muted)]">
                <span className="line-clamp-1 shrink">{it.allowVariant ? 'Nước ngọt (chọn loại)' : it.name}</span>
                <span aria-hidden className="min-w-4 flex-1 border-b border-dotted border-[var(--qr-line)]" />
                <span className="shrink-0 font-semibold text-[var(--qr-text)]">×{it.qty}</span>
              </li>
            ))}
          </ul>
        </div>
      </button>
      {/* Đệm giãn: các trang cao bằng nhau (theo set nhiều món nhất), dòng giá luôn nằm đáy */}
      <div className="min-h-3 flex-1" />
      <div className="flex items-center justify-between border-t border-[var(--qr-line)] px-1 pt-2.5">
        <span className="min-w-0">
          <span className="flex items-baseline gap-2">
            <span className={cn(Q.price, 'text-[22px]')}>{vnd(set.price)}</span>
            {save > 0 ? <span className="text-[13px] text-[var(--qr-muted)] line-through">{vnd(set.originalPrice)}</span> : null}
          </span>
          {save > 0 ? <span className="block text-[13px] font-semibold text-[var(--qr-fire)]">Tiết kiệm {vnd(save)}</span> : null}
        </span>
        <motion.button whileTap={{ scale: 0.88 }} type="button" onClick={onOpen} aria-label={`Chọn ${set.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--qr-solid)] text-[var(--qr-on-solid)]">
          <Plus size={20} weight="bold" />
        </motion.button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Chi tiết set */

/** Lựa chọn cho từng phần bít tết trong set (mỗi phần một độ chín / sốt). */
type SteakPick = Record<string, string>;

export function SetDetailScreen({ set, dishById, categoryOf, onBack, onAdd }: {
  set: MenuSet;
  dishById: Map<string, MenuDish>;
  categoryOf: (dishId: string) => string | undefined;
  onBack: () => void;
  onAdd: (set: MenuSet, parts: CartSetPart[], qty: number) => void;
}) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  // Bít tết: mỗi phần một bộ lựa chọn; nước ngọt: số lon theo loại.
  const [steak, setSteak] = useState<Record<string, SteakPick[]>>(() =>
    Object.fromEntries(set.items.map((it) => {
      const g = dishOptions(categoryOf(it.dishId), it.name).groups;
      return [it.dishId, g.length ? Array.from({ length: it.qty }, () => Object.fromEntries(g.map((x) => [x.key, x.initial]))) : []];
    })),
  );
  const [variants, setVariants] = useState<Record<string, Record<string, number>>>(() =>
    Object.fromEntries(set.items.filter((it) => it.allowVariant).map((it) => [it.dishId, { [it.dishId]: it.qty }])),
  );
  const members = (groupId: string | null) => [...dishById.values()].filter((d) => groupId && d.groupId === groupId && !d.soldOut);
  const variantLeft = (it: MenuSet['items'][number]) => it.qty - Object.values(variants[it.dishId] ?? {}).reduce((a, b) => a + b, 0);
  const ready = set.items.every((it) => !it.allowVariant || variantLeft(it) === 0);

  const parts = (): CartSetPart[] =>
    set.items.flatMap((it) => {
      if (it.allowVariant) {
        return Object.entries(variants[it.dishId] ?? {}).filter(([, q]) => q > 0)
          .map(([id, q]) => ({ dishId: id, name: dishById.get(id)?.name ?? it.name, qty: q, note: '' }));
      }
      const picks = steak[it.dishId] ?? [];
      if (picks.length) {
        const groups = dishOptions(categoryOf(it.dishId), it.name).groups;
        return picks.map((p) => ({ dishId: it.dishId, name: it.name, qty: 1, note: buildNote(groups, p, [], '') }));
      }
      return [{ dishId: it.dishId, name: it.name, qty: it.qty, note: '' }];
    });

  const add = () => {
    if (added || !ready) return;
    setAdded(true);
    window.setTimeout(() => onAdd(set, parts(), qty), 320);
  };
  const save = saving(set);

  return (
    <Screen label={set.name} onClose={onBack}>
      <ScreenHeader title="Set menu" onBack={onBack} />
      <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-32">
        <div className="overflow-hidden rounded-[14px] ">
          <DishImage dish={{ name: set.name, image: set.image }} thumbWidth={960} className="aspect-[4/3] w-full" emojiSize={80} />
        </div>
        <h1 className="qr-display mt-4 text-[24px] font-bold leading-tight">{set.name}</h1>
        <div className="mt-1 flex items-baseline gap-2.5">
          <span className={cn(Q.price, 'text-[28px]')}>{vnd(set.price)}</span>
          {save > 0 ? <span className="text-[14px] text-[var(--qr-muted)] line-through">{vnd(set.originalPrice)}</span> : null}
          {save > 0 ? <span className="rounded-full bg-[var(--qr-fire)] px-2.5 py-0.5 text-[12px] font-bold text-[var(--qr-on-fire)]">−{vnd(save)}</span> : null}
        </div>
        {set.description ? <p className="mt-2 text-[14px] leading-relaxed text-[var(--qr-muted)]">{set.description}</p> : null}
        {set.sellFrom ? <p className="mt-1 text-[13px] font-semibold text-[var(--qr-warn-text)]">Chỉ bán {set.sellFrom.slice(0, 5)}–{set.sellTo?.slice(0, 5)}</p> : null}

        <p className="mb-2 mt-5 text-[16px] font-semibold">Gồm {set.items.reduce((a, i) => a + i.qty, 0)} món</p>
        <div className="space-y-2.5">
          {set.items.map((it) => {
            const dish = dishById.get(it.dishId);
            const groups = dishOptions(categoryOf(it.dishId), it.name).groups;
            return (
              <div key={it.dishId} className="rounded-[14px] bg-[var(--qr-card)] shadow-[inset_0_0_0_1px_var(--qr-line)] p-3">
                <div className="flex items-center gap-3">
                  <DishImage dish={dish ?? { name: it.name, image: null }} categoryName={categoryOf(it.dishId)} className="h-[52px] w-[52px] shrink-0 rounded-[14px]" emojiSize={28} />
                  <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{it.allowVariant ? 'Nước ngọt có ga' : it.name}</p>
                  <span className="shrink-0 text-[14px] font-bold">×{it.qty}</span>
                </div>
                {groups.length && !it.allowVariant ? (
                  <div className="mt-3 space-y-3">
                    {(steak[it.dishId] ?? []).map((pick, k) => (
                      <div key={k} className="rounded-[14px] bg-[var(--qr-surface-2)] p-2.5">
                        {it.qty > 1 ? <p className="mb-1.5 text-[12px] font-semibold text-[var(--qr-muted)]">Phần {k + 1}</p> : null}
                        {groups.map((g) => (
                          <div key={g.key} className="mt-1 first:mt-0">
                            <p className="mb-1 text-[12px] text-[var(--qr-muted)]">{g.title}</p>
                            {/* Độ chín: 5 ô đều nhau một hàng (không xuống dòng); sốt: các viên tự xuống dòng. */}
                            <div className={g.doneness ? 'grid grid-cols-5 gap-1' : 'flex flex-wrap gap-1.5'}>
                              {g.options.map((o) => (
                                <button key={o} type="button" aria-pressed={pick[g.key] === o}
                                  onClick={() => setSteak((s) => ({ ...s, [it.dishId]: s[it.dishId].map((p, i) => (i === k ? { ...p, [g.key]: o } : p)) }))}
                                  className={cn('min-h-11 rounded-[12px] font-semibold leading-tight transition-colors', g.doneness ? 'px-0.5 text-[13px]' : 'px-3 text-[14px]', pick[g.key] === o ? 'bg-[var(--qr-solid)] text-[var(--qr-on-solid)]' : 'bg-[var(--qr-card)] shadow-[inset_0_0_0_1px_var(--qr-line)]')}>
                                  {o}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : null}
                {it.allowVariant ? (
                  <div className="mt-3">
                    <p className={cn('mb-2 text-[13px] font-semibold', variantLeft(it) ? 'text-[var(--qr-fire)]' : 'text-[var(--qr-ok)]')}>
                      {variantLeft(it) > 0 ? `Chọn thêm ${variantLeft(it)} lon` : variantLeft(it) < 0 ? `Bớt ${-variantLeft(it)} lon` : 'Đã chọn đủ'}
                    </p>
                    <div className="space-y-2">
                      {members(it.groupId).map((m) => {
                        const q = variants[it.dishId]?.[m.id] ?? 0;
                        return (
                          <div key={m.id} className={cn('flex items-center gap-2 rounded-[14px] p-1.5', q ? 'shadow-[inset_0_0_0_1.5px_var(--qr-text)]' : 'shadow-[inset_0_0_0_1px_var(--qr-line)]')}>
                            <DishImage dish={m} className="h-10 w-10 shrink-0 rounded-[10px]" emojiSize={20} />
                            <span className="min-w-0 flex-1 text-[15px] font-medium">{m.variantLabel ?? m.name}</span>
                            <Stepper value={q} min={0} max={it.qty} size="sm" onChange={(v) => setVariants((s) => ({ ...s, [it.dishId]: { ...s[it.dishId], [m.id]: Math.max(0, v) } }))} />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-[var(--qr-line)] bg-[var(--qr-ground)] px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
        <Stepper value={qty} onChange={setQty} min={1} />
        <motion.button whileTap={{ scale: 0.96 }} type="button" disabled={!ready} onClick={add} className={cn(Q.cta, 'relative flex-1 overflow-hidden whitespace-nowrap px-4 transition-colors', added && 'bg-[var(--qr-ok)] text-white')}>
          <AnimatePresence mode="wait" initial={false}>
            {added ? (
              <motion.span key="ok" initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-1.5"><Check size={18} weight="bold" />Đã thêm</motion.span>
            ) : (
              <motion.span key="add" exit={{ y: -18, opacity: 0 }} className="inline-flex items-center gap-1.5">{ready ? <>Thêm set · <AnimatedNumber value={set.price * qty} format={vnd} /></> : 'Chọn đủ nước ngọt'}</motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Gọi thêm trong chi tiết món */

export function AddonStrip({ addons, categoryOf, qtyOf, onAdd, onChangeQty }: {
  addons: MenuDish[];
  categoryOf: (dishId: string) => string | undefined;
  qtyOf: (dishId: string) => number;
  onAdd: (d: MenuDish) => void;
  /** Đổi số lượng món gọi thêm ngay tại đây (về 0 = bỏ khỏi giỏ), không phải ra giỏ. */
  onChangeQty: (d: MenuDish, qty: number) => void;
}) {
  if (!addons.length) return null;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[15px] font-semibold">Ăn kèm cho món này</p>
        <span className="text-[13px] font-medium text-[var(--qr-muted)]">Tính tiền riêng</span>
      </div>
      <div className="mt-2">
        {addons.map((a) => {
          const q = qtyOf(a.id);
          return (
            <div key={a.id} className="flex min-h-14 items-center gap-2.5 border-b border-[var(--qr-line)] py-1.5 last:border-0">
              <DishImage dish={a} categoryName={categoryOf(a.id)} className={cn('h-10 w-10 shrink-0 rounded-[10px]', a.soldOut && 'opacity-60')} emojiSize={22} />
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block text-[15px]">{a.name}</span>
                <span className="block text-[13px] text-[var(--qr-muted)]">+{vnd(a.price)}</span>
              </span>
              {a.soldOut ? (
                <span className="w-11 shrink-0 text-center text-[12px] font-semibold text-[var(--qr-muted)]">Hết</span>
              ) : q > 0 ? (
                <Stepper value={q} min={0} max={20} size="sm" onChange={(v) => onChangeQty(a, v)} />
              ) : (
                <motion.button whileTap={{ scale: 0.88 }} type="button" onClick={() => onAdd(a)} aria-label={`Gọi thêm ${a.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--qr-solid)] text-[var(--qr-on-solid)]">
                  <Plus size={18} weight="bold" />
                </motion.button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Chọn nhanh độ chín (bấm "+" ở món bít tết) */

/** Món có nhóm "Độ chín" (bít tết) thì nút "+" ngoài danh sách mở tấm chọn nhanh thay vì tự chọn sẵn độ chín cho khách. */
export const needsQuickPick = (categoryName: string | undefined, dishName: string) =>
  dishOptions(categoryName, dishName).groups.some((g) => g.doneness);

/**
 * Tấm chọn nhanh trượt lên (không rời thực đơn): ảnh + tên + giá, 5 ô độ chín (chọn sẵn mức bếp khuyên), các viên chọn sốt,
 * số phần và nút cam "Thêm vào giỏ · tổng". Cần ghi chú thì bấm "Xem chi tiết món". Mỗi lựa chọn khác nhau = một dòng riêng trong giỏ.
 */
export function QuickPickSheet({ dish, categoryName, onClose, onAdd, onMore }: {
  dish: MenuDish | null;
  categoryName?: string;
  onClose: () => void;
  onAdd: (dish: MenuDish, qty: number, note: string) => void;
  onMore: (dish: MenuDish) => void;
}) {
  const opts = useMemo(() => dishOptions(categoryName, dish?.name ?? ''), [categoryName, dish?.name]);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [qty, setQty] = useState(1);
  useEffect(() => {
    if (!dish) return;
    setChosen(Object.fromEntries(opts.groups.map((g) => [g.key, g.initial])));
    setQty(1);
  }, [dish, opts]);
  return (
    <Sheet open={Boolean(dish)} onClose={onClose}>
      {dish ? (
        <div className="px-4 pb-[max(18px,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3">
            <DishImage dish={dish} categoryName={categoryName} className="h-16 w-16 shrink-0 rounded-[14px]" emojiSize={30} />
            <div className="min-w-0">
              <p className="text-[17px] font-bold leading-snug">{shortDishName(dish.name)}</p>
              <p className={cn(Q.price, 'text-[22px]')}>{vnd(dish.price)}</p>
            </div>
          </div>
          {opts.groups.map((g) => (
            <div key={g.key} className="mt-4">
              <div className="mb-2 flex items-baseline justify-between">
                <p className="text-[14px] font-semibold">{g.title}</p>
                <span className="text-[13px] text-[var(--qr-muted)]">Chọn 1</span>
              </div>
              {g.doneness ? (
                <>
                  <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={g.title}>
                    {g.options.map((o) => {
                      const on = chosen[g.key] === o;
                      return (
                        <button
                          key={o}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => setChosen((c) => ({ ...c, [g.key]: o }))}
                          className={cn('relative grid h-12 place-items-center rounded-[12px] px-0.5 text-center text-[13px] font-semibold leading-tight transition-colors', on ? 'bg-[var(--qr-solid)] text-[var(--qr-on-solid)]' : 'shadow-[inset_0_0_0_1px_var(--qr-line)]')}
                        >
                          {o}
                          {o === RECOMMENDED_DONENESS ? <span aria-hidden className="absolute -bottom-2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--qr-fire)]" /> : null}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-[13px] text-[var(--qr-muted)]"><span className="text-[var(--qr-fire)]" aria-hidden>● </span>Bếp khuyên dùng {RECOMMENDED_DONENESS}</p>
                </>
              ) : (
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={g.title}>
                  {g.options.map((o) => {
                    const on = chosen[g.key] === o;
                    return (
                      <button key={o} type="button" role="radio" aria-checked={on} onClick={() => setChosen((c) => ({ ...c, [g.key]: o }))} className={cn('min-h-11 rounded-full px-4 text-[14px] transition-colors', on ? 'bg-[var(--qr-solid)] font-semibold text-[var(--qr-on-solid)]' : 'font-medium shadow-[inset_0_0_0_1px_var(--qr-line)]')}>
                        {o}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          <div className="mt-5 flex items-center gap-2.5">
            <Stepper value={qty} onChange={setQty} min={1} />
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => onAdd(dish, qty, buildNote(opts.groups, chosen, [], '').slice(0, 200))}
              className={cn(Q.cta, 'flex-1 justify-between whitespace-nowrap px-4')}
            >
              <span>Thêm vào giỏ</span>
              <span className={cn(Q.price, 'text-[22px]')}><AnimatedNumber value={dish.price * qty} format={vnd} /></span>
            </motion.button>
          </div>
          <button type="button" onClick={() => onMore(dish)} className="mt-2 min-h-11 w-full text-center text-[14px] font-semibold text-[var(--qr-muted)] underline underline-offset-4">
            Xem chi tiết món, ghi chú cho bếp
          </button>
        </div>
      ) : null}
    </Sheet>
  );
}
