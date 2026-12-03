import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotionConfig } from 'motion/react';
import { Check, Fire, ListBullets, Minus, Plus, SortAscending, SortDescending, X } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { lockScroll } from './scrollLock';
import type { MenuCategory, MenuDish, OrderView } from '@/types';
import { Emoji, dishEmoji, useFly } from './qrMotion';
import { StageLottie, type StageAnim } from './qrScene';
import { shortDishName } from '@/lib/dishName';

/*
 * Thành phần giao diện của trang đặt món cho khách (QR), hệ "Bếp than đêm" chỉnh cho gọi món (từ 02/12/2026).
 * Màu / phông lấy từ biến --qr-* trong qr-theme.css (có bản sáng và tối).
 */

/** "65.000đ" — kiểu hiển thị giá quen thuộc của app đặt đồ ăn. */
export const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`;
export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/** Lò xo dùng chung: nảy nhẹ, dừng nhanh. */
export const SPRING = { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 } as const;

/**
 * Các lớp dùng chung (hệ "Bếp than đêm" cho trang QR, bo mềm cho màn điện thoại): nút 44px bo 12px, nút cam 14px,
 * thẻ 16px, tấm trượt 22px; nút "+" / bộ đếm / nhãn nhỏ bo tròn hẳn.
 * cta (cam) CHỈ cho hành động gọi món: Xem giỏ, Thêm vào giỏ, Gửi n món.
 */
export const Q = {
  btn: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-[12px] bg-[var(--qr-solid)] px-5 py-3 text-[15px] font-semibold text-[var(--qr-on-solid)] transition-transform active:scale-[0.97] disabled:opacity-45',
  cta: 'inline-flex min-h-14 items-center justify-center gap-2 rounded-[14px] bg-[var(--qr-cta)] px-5 text-[15px] font-semibold text-[var(--qr-on-cta)] transition-transform active:scale-[0.98] active:bg-[var(--qr-cta-press)] disabled:opacity-45',
  btnGhost: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-[12px] bg-transparent px-5 py-3 text-[15px] font-semibold text-[var(--qr-text)] shadow-[inset_0_0_0_1.5px_var(--qr-line)] transition-transform active:scale-[0.97] disabled:opacity-45',
  btnDanger: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-[12px] bg-[var(--qr-danger)] px-5 py-3 text-[15px] font-semibold text-white transition-transform active:scale-[0.97] disabled:opacity-45',
  card: 'rounded-[16px] bg-[var(--qr-card)] shadow-[inset_0_0_0_1px_var(--qr-line)]',
  input: 'min-h-11 w-full rounded-[12px] bg-[var(--qr-card)] px-4 py-3 text-[15px] text-[var(--qr-text)] shadow-[inset_0_0_0_1px_var(--qr-line)] outline-none placeholder:text-[var(--qr-muted)] focus:shadow-[inset_0_0_0_1.5px_var(--qr-text)]',
  iconBtn: 'grid h-11 w-11 place-items-center rounded-[12px] bg-transparent text-[var(--qr-text)] shadow-[inset_0_0_0_1.5px_var(--qr-line)] transition-transform active:scale-90',
  display: 'qr-display',
  price: 'qr-display tracking-[0.01em]',
};

export const isVeg = (d: MenuDish) => d.tags.some((t) => /chay/i.test(t));
export const SPICY_TEXT = ['Không cay', 'Cay nhẹ', 'Cay vừa', 'Rất cay'];

/* ---------------------------------------------------------------- Ảnh món */

/** Ảnh món trên nền xám nhạt; món chưa có ảnh: emoji 3D của danh mục. */
export function DishImage({ dish, categoryName, className, emojiSize = 44, boxRef, soldOut }: {
  dish: Pick<MenuDish, 'name' | 'image'>;
  categoryName?: string;
  className?: string;
  emojiSize?: number;
  boxRef?: RefObject<HTMLDivElement>;
  soldOut?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  // Món hết: chỉ phủ tối nhẹ; chữ "Tạm hết" nằm ở chỗ nút thêm (không đóng dấu "HẾT" để khỏi báo hai lần).
  const stamp = soldOut ? <span className="absolute inset-0 bg-black/20" aria-hidden /> : null;
  if (dish.image && !broken) {
    return (
      <div ref={boxRef} className={cn('relative overflow-hidden bg-[var(--qr-surface-2)]', className)}>
        <img src={dish.image} alt={dish.name} loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover" />
        {stamp}
      </div>
    );
  }
  return (
    <div ref={boxRef} className={cn('relative grid place-items-center bg-[var(--qr-chip)]', className)} aria-hidden>
      <Emoji name={dishEmoji(dish.name, categoryName)} size={emojiSize} />
      {stamp}
    </div>
  );
}

/* ---------------------------------------------------------------- Số lượng, nhãn */

/** Con số lăn lên / xuống khi đổi. */
export function RollingNumber({ value, className }: { value: number; className?: string }) {
  const prev = useRef(value);
  const dir = value >= prev.current ? 1 : -1;
  useEffect(() => {
    prev.current = value;
  }, [value]);
  return (
    <span className={cn('relative inline-grid overflow-hidden tabular-nums', className)}>
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.span
          key={value}
          custom={dir}
          initial={{ y: dir * 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: dir * -14, opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="col-start-1 row-start-1 text-center"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function Stepper({ value, onChange, min = 0, max = 20, size = 'md' }: { value: number; onChange: (v: number) => void; min?: number; max?: number; size?: 'sm' | 'md' }) {
  // Nút tròn 44px (cả cỡ sm); số ở giữa chữ đứng.
  const btn = 'h-11 w-11 rounded-full';
  return (
    <div className="inline-flex items-center gap-2">
      <motion.button whileTap={{ scale: 0.85 }} type="button" aria-label="Giảm" disabled={value <= min} onClick={() => onChange(value - 1)} className={cn(btn, 'grid place-items-center text-[var(--qr-text)] shadow-[inset_0_0_0_1.5px_var(--qr-line)] disabled:opacity-35')}>
        <Minus size={18} weight="bold" />
      </motion.button>
      <RollingNumber value={value} className={cn('qr-display min-w-[22px] text-center', size === 'sm' ? 'text-[19px]' : 'text-[22px]')} />
      <motion.button whileTap={{ scale: 0.85 }} type="button" aria-label="Tăng" disabled={value >= max} onClick={() => onChange(value + 1)} className={cn(btn, 'grid place-items-center bg-[var(--qr-solid)] text-[var(--qr-on-solid)] disabled:opacity-35')}>
        <Plus size={18} weight="bold" />
      </motion.button>
    </div>
  );
}

/** Dòng nhãn nhỏ dưới tên món: độ cay, chay — chỉ hiện khi có (chữ 12px màu chữ phụ). */
export function DishMeta({ dish }: { dish: MenuDish }) {
  const bits: ReactNode[] = [];
  if (dish.spicyLevel) bits.push(<span key="s">{SPICY_TEXT[dish.spicyLevel]}</span>);
  if (isVeg(dish)) bits.push(<span key="v">Chay</span>);
  if (!bits.length) return null;
  return <div className="flex items-center gap-2.5 text-[12px] font-medium text-[var(--qr-muted)]">{bits}</div>;
}

/** Nút "+" (44px, màu solid) → biến thành bộ tăng giảm khi món đã vào giỏ. Món hết: chỉ chữ "Tạm hết". */
function AddOrStepper({ dish, inCart, onAdd, onChangeQty }: { dish: MenuDish; inCart: number; onAdd: () => void; onChangeQty: (q: number) => void }) {
  if (dish.soldOut) return <span className="text-[13px] font-semibold text-[var(--qr-muted)]">Tạm hết</span>;
  return (
    <AnimatePresence initial={false} mode="popLayout">
      {inCart > 0 ? (
        <motion.div key="stepper" initial={{ opacity: 0, scale: 0.8, x: 12 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.8 }} transition={SPRING}>
          <Stepper value={inCart} onChange={onChangeQty} size="sm" />
        </motion.div>
      ) : (
        <motion.button
          key="add"
          type="button"
          aria-label={`Thêm ${dish.name}`}
          onClick={onAdd}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          whileTap={{ scale: 0.88 }}
          transition={SPRING}
          className="grid h-11 w-11 place-items-center rounded-full bg-[var(--qr-solid)] text-[var(--qr-on-solid)]"
        >
          <Plus size={20} weight="bold" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/* ---------------------------------------------------------------- Danh mục: dải ngang gọn dính đầu trang */

/**
 * Dải danh mục (cao ~64px, dính đầu trang): mỗi mục là viên bo tròn gồm ảnh món tách nền tròn 40px + tên; mục đang chọn
 * tô đậm (màu solid). Bấm một mục: cuộn trang tới mục đó. Mục đang xem (do cuộn trang) tự trượt vào tầm nhìn.
 */
export function CategoryArc({ categories, active, onPick }: { categories: MenuCategory[]; active: string; onPick: (id: string) => void }) {
  // "Tất cả" dùng logo quán (lò nướng + lửa + RB) thay cho ảnh ghép 4 danh mục.
  const items: MenuCategory[] = [{ id: 'all', name: 'Tất cả', image: '/images/brand/logo-rb.png' }, ...categories];
  const scroller = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionConfig();

  const reveal = useCallback((id: string, smooth: boolean) => {
    const sc = scroller.current;
    const el = sc?.querySelector<HTMLElement>(`[data-chip="${id}"]`);
    if (!sc || !el) return;
    const left = el.offsetLeft - 16;
    const right = el.offsetLeft + el.offsetWidth + 16 - sc.clientWidth;
    const to = sc.scrollLeft > left ? left : sc.scrollLeft < right ? right : sc.scrollLeft;
    if (to !== sc.scrollLeft) sc.scrollTo({ left: to, behavior: smooth && !reduce ? 'smooth' : 'auto' });
  }, [reduce]);

  const first = useRef(true);
  useLayoutEffect(() => {
    reveal(active, !first.current);
    first.current = false;
  }, [active, reveal, categories.length]);

  return (
    <div ref={scroller} className="qr-arc-scroller flex gap-1.5 overflow-x-auto border-b border-[var(--qr-line)] px-4 py-2" role="tablist" aria-label="Danh mục món">
      {items.map((c) => {
        const on = active === c.id;
        return (
          <button
            key={c.id}
            type="button"
            role="tab"
            data-chip={c.id}
            aria-selected={on}
            onClick={() => onPick(c.id)}
            className={cn(
              'flex h-12 shrink-0 items-center gap-2 rounded-full pl-1 pr-4 text-[14px] font-semibold transition-colors duration-200',
              on ? 'bg-[var(--qr-solid)] text-[var(--qr-on-solid)]' : 'text-[var(--qr-muted)]',
            )}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-white">
              <CategoryPicture category={c} />
            </span>
            <span className="whitespace-nowrap">{c.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Ảnh trong vòng tròn danh mục: ảnh món tách nền Quản lý tải lên. "Tất cả" ghép 4 ảnh danh mục đầu.
 * Chưa có ảnh thì hiện chữ cái đầu (không dùng emoji / icon).
 */
function CategoryPicture({ category, collage }: { category: MenuCategory; collage?: string[] }) {
  const [broken, setBroken] = useState(false);
  if (collage && collage.length >= 4) {
    return (
      <span className="grid h-full w-full grid-cols-2 gap-px p-1" aria-hidden>
        {collage.map((src) => <img key={src} src={src} alt="" loading="lazy" className="h-full w-full object-contain" />)}
      </span>
    );
  }
  const src = category.image ?? collage?.[0];
  if (src && !broken) {
    return <img src={src} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)} className="h-full w-full object-contain p-0.5" />;
  }
  return <span aria-hidden className="qr-display text-[19px] text-[#1a1210]">{category.name.charAt(0)}</span>;
}

/* ---------------------------------------------------------------- Thẻ món */

interface CardProps {
  dish: MenuDish;
  categoryName?: string;
  inCart: number;
  /** Mở chi tiết; truyền khung ảnh để ảnh phóng to từ đúng chỗ. */
  onOpen: (imageBox: HTMLElement | null) => void;
  onAdd: () => void;
  onChangeQty: (qty: number) => void;
  /** Thay chữ giá (vd. "từ 45.000 ₫" cho thẻ nhóm món có nhiều giá). */
  priceLabel?: string;
  /** Nút + chỉ mở bảng chọn (thẻ nhóm món), chưa thêm gì vào giỏ → không cho ảnh bay vào giỏ. */
  noFly?: boolean;
}

function useCardAdd(dish: MenuDish, categoryName: string | undefined, onAdd: () => void, noFly?: boolean) {
  const img = useRef<HTMLDivElement>(null);
  const { fly } = useFly();
  return {
    img,
    add: () => {
      if (!noFly) fly(img.current, dish.image, dishEmoji(dish.name, categoryName));
      onAdd();
    },
  };
}

/**
 * Đĩa món trên băng chuyền "Bán chạy": thẻ kem bo tròn (luôn nền sáng, kể cả chế độ tối — vùng .qr-theme lồng bên trong lấy lại
 * bộ màu sáng), ảnh 4:3, hạng "#n" chữ đứng màu lửa, tên gọn, giá chữ đứng, nút + tròn. Cũng dùng ở gợi ý khi giỏ trống.
 */
export function PopularCard({ dish, categoryName, rank, inCart, onOpen, onAdd, onChangeQty, priceLabel, noFly }: CardProps & { rank?: number; index?: number; big?: boolean }) {
  const { img, add } = useCardAdd(dish, categoryName, onAdd, noFly);
  return (
    <div className="qr-theme relative flex w-[176px] shrink-0 flex-col rounded-[16px] bg-[#f8f4ee] p-[7px] text-[#1a1210] shadow-[0_12px_18px_-10px_rgba(0,0,0,0.75)]">
      <button type="button" onClick={() => onOpen(img.current)} className="relative block" aria-label={`Xem ${dish.name}`}>
        <DishImage dish={dish} categoryName={categoryName} boxRef={img} soldOut={dish.soldOut} className={cn('aspect-[4/3] w-full rounded-[11px]', dish.soldOut && 'opacity-60')} emojiSize={52} />
        {rank ? <span className="qr-display absolute left-1.5 top-1.5 rounded-full bg-[var(--qr-fire)] px-2 py-0.5 text-[15px] text-[var(--qr-on-fire)]">#{rank}</span> : null}
      </button>
      <button type="button" onClick={() => onOpen(img.current)} className="mt-2 px-1 text-left">
        <p className="line-clamp-1 text-[14px] font-semibold">{shortDishName(dish.name)}</p>
      </button>
      {/* Hàng dưới: chưa có trong giỏ = giá + nút "+"; đã có = thanh bộ đếm rộng hết đĩa (− | n phần · tổng | +),
          thanh trượt ra từ phải, hàng giá trượt sang trái (không chớp hiện). */}
      <div className="relative mt-1 h-12 overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout">
          {inCart > 0 && !dish.soldOut ? (
            <motion.div
              key="bar"
              initial={{ x: 48, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 48, opacity: 0 }}
              transition={SPRING}
              className="absolute inset-0 flex items-center justify-between rounded-full bg-[#1a1210] p-0.5 text-[#ede6da]"
            >
              <motion.button whileTap={{ scale: 0.88 }} type="button" aria-label={`Bớt ${dish.name}`} onClick={() => onChangeQty(inCart - 1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full">
                <Minus size={18} weight="bold" />
              </motion.button>
              <span className="min-w-0 text-center leading-[1.1]" aria-live="polite">
                <span className="qr-display block text-[17px]"><RollingNumber value={inCart} /> phần</span>
                <span className="block text-[12px] font-semibold opacity-80">{vnd(dish.price * inCart)}</span>
              </span>
              <motion.button whileTap={{ scale: 0.88 }} type="button" aria-label={`Thêm ${dish.name}`} disabled={inCart >= 20} onClick={() => onChangeQty(inCart + 1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--qr-cta)] text-[var(--qr-on-cta)] disabled:opacity-40">
                <Plus size={18} weight="bold" />
              </motion.button>
            </motion.div>
          ) : (
            <motion.div
              key="price"
              initial={{ x: -48, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -48, opacity: 0 }}
              transition={SPRING}
              className="absolute inset-0 flex items-center justify-between gap-1 px-1"
            >
              <span className={cn(Q.price, 'text-[19px]')}>{priceLabel ?? vnd(dish.price)}</span>
              <AddOrStepper dish={dish} inCart={0} onAdd={add} onChangeQty={onChangeQty} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Dòng món (theo danh mục), đứng yên khi cuộn (không trượt lên): ảnh 92px trái, tên gọn + nhãn Bán chạy, mô tả 2 dòng, giá chữ đứng, nút +. Kẻ nhạt giữa các dòng. */
/** groupName: món thuộc nhóm hiện riêng (kết quả tìm kiếm) → dòng nhỏ cho biết thuộc nhóm nào. */
export function DishRow({ dish, categoryName, best, inCart, onOpen, onAdd, onChangeQty, priceLabel, noFly, groupName }: CardProps & { best?: boolean; groupName?: string }) {
  const { img, add } = useCardAdd(dish, categoryName, onAdd, noFly);
  return (
    <div className="flex gap-3 border-b border-[var(--qr-line)] py-3">
      <button type="button" onClick={() => onOpen(img.current)} className="relative shrink-0" aria-label={`Xem ${dish.name}`}>
        <DishImage dish={dish} categoryName={categoryName} boxRef={img} soldOut={dish.soldOut} className={cn('h-[92px] w-[92px] rounded-[14px]', dish.soldOut && 'opacity-60')} emojiSize={44} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" onClick={() => onOpen(img.current)} className="text-left">
          <p className="text-[16px] font-semibold leading-snug">
            {shortDishName(dish.name)}
            {best ? <span className="ml-2 text-[12px] font-semibold text-[var(--qr-fire)]">Bán chạy</span> : null}
          </p>
          {groupName ? <p className="text-[13px] font-semibold text-[var(--qr-fire)]">{groupName}</p> : null}
          {dish.description ? <p className="mt-0.5 line-clamp-2 text-[14px] leading-[1.45] text-[var(--qr-muted)] [text-wrap:pretty]">{dish.description}</p> : null}
        </button>
        <div className="mt-1"><DishMeta dish={dish} /></div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
          <span className={cn(Q.price, 'text-[20px]')}>{priceLabel ?? vnd(dish.price)}</span>
          <AddOrStepper dish={dish} inCart={inCart} onAdd={add} onChangeQty={onChangeQty} />
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Tấm trượt từ dưới lên (kéo xuống để đóng) */

export function Sheet({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  useEffect(() => {
    if (!open) return;
    toast.dismiss(); // thông báo đang hiện không che nút trong tấm
    const unlock = lockScroll();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      unlock();
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  const drag = useDragControls();
  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
          <motion.button
            type="button"
            aria-label="Đóng"
            className="absolute inset-0 bg-[var(--qr-overlay)]"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            className="relative flex max-h-[90dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-[22px] bg-[var(--qr-ground)] shadow-[var(--qr-shadow-sheet)]"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={SPRING}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.8 }}
            onDragEnd={(_, i) => (i.offset.y > 90 || i.velocity.y > 500) && onClose()}
          >
            <div onPointerDown={(e) => drag.start(e)} className="shrink-0 cursor-grab touch-none">
              <span className="mx-auto mt-2.5 block h-1 w-10 rounded-[12px] bg-[var(--qr-line)]" aria-hidden />
              {title ? (
                <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
                  <p className="qr-display text-[26px]">{title}</p>
                  <button type="button" aria-label="Đóng" onClick={onClose} onPointerDown={(e) => e.stopPropagation()} className={Q.iconBtn}><X size={18} weight="bold" /></button>
                </div>
              ) : <div className="h-2" />}
            </div>
            {children}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

/* ---------------------------------------------------------------- Sắp xếp & lọc */

export type SortKey = 'default' | 'best' | 'priceAsc' | 'priceDesc';
export type FilterKey = 'best' | 'mild' | 'spicy' | 'noAllergen';
export interface MenuFilter {
  sort: SortKey;
  tags: FilterKey[];
}
export const EMPTY_FILTER: MenuFilter = { sort: 'default', tags: [] };

const SORTS: { key: SortKey; label: string; icon: typeof ListBullets }[] = [
  { key: 'default', label: 'Theo thực đơn', icon: ListBullets },
  { key: 'best', label: 'Bán chạy nhất', icon: Fire },
  { key: 'priceAsc', label: 'Giá thấp → cao', icon: SortAscending },
  { key: 'priceDesc', label: 'Giá cao → thấp', icon: SortDescending },
];
const TAGS: { key: FilterKey; label: string }[] = [
  { key: 'best', label: 'Bán chạy' },
  { key: 'mild', label: 'Không cay' },
  { key: 'spicy', label: 'Có cay' },
  { key: 'noAllergen', label: 'Không chất gây dị ứng' },
];

/** Áp sắp xếp + lọc lên danh sách món (rankOf: hạng bán chạy, 1 = nhất). */
export function applyMenuFilter(dishes: MenuDish[], f: MenuFilter, rankOf: Map<string, number>): MenuDish[] {
  let list = dishes.filter((d) =>
    f.tags.every((t) =>
      t === 'best' ? rankOf.has(d.id) : t === 'mild' ? d.spicyLevel === 0 : t === 'spicy' ? d.spicyLevel > 0 : d.allergens.length === 0,
    ),
  );
  if (f.sort === 'priceAsc') list = [...list].sort((a, b) => a.price - b.price);
  if (f.sort === 'priceDesc') list = [...list].sort((a, b) => b.price - a.price);
  if (f.sort === 'best') list = [...list].sort((a, b) => (rankOf.get(a.id) ?? 999) - (rankOf.get(b.id) ?? 999));
  return list;
}

/**
 * Sắp xếp & lọc: sắp xếp là lưới 2×2 ô to có biểu tượng (chọn một chạm); lọc là các viên bo tròn (đang chọn viền màu lửa).
 * Nút áp dụng ghi luôn số món sẽ thấy (countFor) để khách biết trước kết quả.
 */
export function FilterSheet({ open, value, onClose, onApply, countFor }: { open: boolean; value: MenuFilter; onClose: () => void; onApply: (f: MenuFilter) => void; countFor?: (f: MenuFilter) => number }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);
  const toggle = (k: FilterKey) => setDraft((d) => ({ ...d, tags: d.tags.includes(k) ? d.tags.filter((x) => x !== k) : [...d.tags, k] }));
  const count = countFor ? countFor(draft) : null;
  return (
    <Sheet open={open} onClose={onClose} title="Sắp xếp & lọc">
      <div className="overflow-y-auto overscroll-contain px-4 pb-2">
        <p className="mb-2 text-[13px] font-semibold text-[var(--qr-muted)]">Sắp xếp</p>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Sắp xếp">
          {SORTS.map(({ key, label, icon: Icon }) => {
            const on = draft.sort === key;
            return (
              <motion.button
                whileTap={{ scale: 0.96 }}
                key={key}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setDraft((d) => ({ ...d, sort: key }))}
                className={cn('flex min-h-14 items-center gap-2.5 rounded-[14px] px-3 text-left text-[14px] font-semibold transition-colors', on ? 'bg-[var(--qr-solid)] text-[var(--qr-on-solid)]' : 'shadow-[inset_0_0_0_1px_var(--qr-line)]')}
              >
                <Icon size={22} className="shrink-0" />
                {label}
              </motion.button>
            );
          })}
        </div>
        <p className="mb-2 mt-5 text-[13px] font-semibold text-[var(--qr-muted)]">Lọc theo</p>
        <div className="flex flex-wrap gap-2">
          {TAGS.map((t) => {
            const on = draft.tags.includes(t.key);
            return (
              <motion.button whileTap={{ scale: 0.95 }} key={t.key} type="button" aria-pressed={on} onClick={() => toggle(t.key)} className={cn('min-h-11 rounded-full px-4 text-[14px] transition-shadow', on ? 'font-bold text-[var(--qr-fire)] shadow-[inset_0_0_0_1.5px_var(--qr-fire)]' : 'font-medium shadow-[inset_0_0_0_1px_var(--qr-line)]')}>
                {t.label}
              </motion.button>
            );
          })}
        </div>
      </div>
      <div className="flex gap-3 px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-5">
        <button type="button" onClick={() => setDraft(EMPTY_FILTER)} className={cn(Q.btnGhost, 'min-h-[52px] flex-1')}>Bỏ lọc</button>
        <button type="button" disabled={count === 0} onClick={() => onApply(draft)} className={cn(Q.btn, 'min-h-[52px] flex-1')}>{count == null ? 'Áp dụng' : count === 0 ? 'Không có món' : `Xem ${count} món`}</button>
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- Theo dõi món: giai đoạn của đơn */

export type Stage = 'sent' | 'cooking' | 'ready' | 'served';
export const STAGES: Stage[] = ['sent', 'cooking', 'ready', 'served'];

/** Giai đoạn chung của các món chưa hủy trong đơn (theo trạng thái món thật). */
export function orderStage(order: OrderView | null): Stage | null {
  const items = (order?.items ?? []).filter((i) => i.status !== 'cancelled');
  if (!items.length) return null;
  const n = (s: string) => items.filter((i) => i.status === s).length;
  if (n('served') === items.length) return 'served';
  if (n('unconfirmed') + n('pending') + n('cooking') === 0) return 'ready';
  // Còn món chờ / đang làm: bếp đã bắt tay (có món đang làm hoặc đã xong) → Đang nấu, chưa thì Đã gửi.
  if (n('cooking') + n('done') + n('served') > 0) return 'cooking';
  return 'sent';
}

export const STAGE_TEXT: Record<Stage, { title: string; sub: string; short: string }> = {
  sent: { title: 'Đã gửi món!', sub: 'Nhân viên sẽ xác nhận rồi chuyển xuống bếp.', short: 'Chờ xác nhận' },
  cooking: { title: 'Bếp đang làm món', sub: 'Nhân viên sẽ mang món ra bàn khi xong.', short: 'Bếp đang làm' },
  ready: { title: 'Món đã xong', sub: 'Nhân viên đang mang món ra bàn của bạn.', short: 'Đã xong' },
  served: { title: 'Chúc ngon miệng!', sub: 'Tất cả món đã được mang ra. Cần thêm gì cứ gọi món nhé.', short: 'Đã mang ra' },
};

/** Tranh động theo giai đoạn của đơn (Lottie tô màu Royal Beef, xem qrScene.tsx). */
export function StageArt({ art, className, compact, size }: { art: StageAnim; className?: string; compact?: boolean; size?: number }) {
  return <StageLottie name={art} className={className} compact={compact} size={size} />;
}
