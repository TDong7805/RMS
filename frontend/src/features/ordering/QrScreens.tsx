import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotionConfig, useScroll, useTransform } from 'motion/react';
import { ArrowLeft, BellRinging, Check, CornersOut, NotePencil, Pepper, Scales, WarningCircle, X } from '@phosphor-icons/react';
import { DishImage, PopularCard, Q, SPICY_TEXT, SPRING, STAGES, STAGE_TEXT, StageArt, Stepper, isVeg, orderStage, hhmm, vnd, type Stage } from '@/features/ordering/QrParts';
import { AnimatedNumber, Lottie } from '@/features/ordering/qrMotion';
import { RECOMMENDED_DONENESS, buildNote, dishOptions } from '@/features/ordering/dishOptions';
import { portionOf, shortDishName } from '@/lib/dishName';
import { ITEM_STATUS, firstStepLabel } from '@/features/ordering/qrStatus';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { lockScroll } from '@/features/ordering/scrollLock';
import type { CartLine, CustomerRequest, MenuDish, OrderItem, OrderView } from '@/types';

/* Màn hình toàn trang của trang đặt món: chi tiết món, giỏ món, đã gửi bếp, món của tôi (theo dõi món). */

const lockBody = lockScroll;

/** Kéo phần đầu màn hình xuống để đóng (do Screen cung cấp cho ScreenHeader). */
const DragStart = createContext<((e: ReactPointerEvent) => void) | null>(null);

/** Khung màn hình trượt từ dưới lên, phủ cột giữa như điện thoại; kéo phần đầu xuống để đóng. */
export function Screen({ children, label, onClose }: { children: ReactNode; label: string; onClose?: () => void }) {
  useEffect(lockBody, []);
  useEffect(() => { toast.dismiss(); }, []);
  const drag = useDragControls();
  const start = useCallback((e: ReactPointerEvent) => drag.start(e), [drag]);
  return (
    <motion.div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={label} initial={{ backgroundColor: 'rgba(0,0,0,0)' }} animate={{ backgroundColor: 'rgba(0,0,0,0.35)' }} exit={{ backgroundColor: 'rgba(0,0,0,0)' }}>
      <motion.div
        className="relative mx-auto flex h-full max-w-[480px] flex-col overflow-hidden bg-[var(--qr-ground)]"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={SPRING}
        drag={onClose ? 'y' : false}
        dragListener={false}
        dragControls={drag}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.85 }}
        onDragEnd={(_, i) => onClose && (i.offset.y > 120 || i.velocity.y > 600) && onClose()}
      >
        <DragStart.Provider value={onClose ? start : null}>{children}</DragStart.Provider>
      </motion.div>
    </motion.div>
  );
}

/** Đầu màn hình: vạch kéo, nút quay lại + tiêu đề chữ đứng + (bên phải) "Bàn …". */
export function ScreenHeader({ title, onBack, table, right }: { title: string; onBack: () => void; table?: string; right?: ReactNode }) {
  const dragStart = useContext(DragStart);
  return (
    <header onPointerDown={(e) => dragStart?.(e)} className={cn('shrink-0 border-b border-[var(--qr-line)] px-3 pb-3 pt-2', dragStart && 'cursor-grab touch-none')}>
      <span className="mx-auto mb-2 block h-1 w-10 rounded-[12px] bg-[var(--qr-line)]" aria-hidden />
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Quay lại" onClick={onBack} onPointerDown={(e) => e.stopPropagation()} className={Q.iconBtn}><ArrowLeft size={20} weight="bold" /></button>
        <h1 className="qr-display min-w-0 flex-1 truncate text-[26px]">{title}</h1>
        {right ?? (table ? <p className="shrink-0 text-[13px] font-semibold text-[var(--qr-muted)]">Bàn {table}</p> : null)}
      </div>
    </header>
  );
}

/* ---------------------------------------------------------------- Chi tiết món (UC-KH-02) */

/** Hiện lần lượt từng khối nội dung khi màn chi tiết mở (chỉ trượt nhẹ, chữ luôn hiện). */
const STAGGER = { show: { transition: { staggerChildren: 0.04, delayChildren: 0.12 } } };
const RISE = { hide: { y: 14 }, show: { y: 0, transition: { type: 'spring', stiffness: 380, damping: 30 } } } as const;
const HERO_H = 330;

/**
 * Chi tiết món (hệ "Bếp than đêm"): ảnh món tràn ngang ở trên; phần nội dung là thẻ trượt lên đè ảnh (bo 4px góc trên).
 * Thứ tự: tên → giá + "Bán chạy #n" → hàng đặc điểm 3 ô (khẩu phần, độ cay, dị ứng) → mô tả → độ chín / sốt (bít tết) →
 * thành phần → "Gọi thêm cho món này" → ghi chú cho bếp. Cuộn qua ảnh: tên + giá dính lên thanh trên.
 * Thanh đáy luôn hiện: số lượng + nút cam "Thêm vào giỏ · tổng". Bấm "Thêm": nút đổi "Đã thêm" rồi màn thu xuống — món bay vào
 * giỏ sau khi màn đã đóng (do trang gọi), để hai hiệu ứng không chạy chồng gây giật.
 */
export function DishDetailScreen({ dish, categoryName, best, onBack, onAdd, addonSlot }: {
  dish: MenuDish;
  categoryName?: string;
  best?: number;
  onBack: () => void;
  onAdd: (dish: MenuDish, qty: number, note: string) => void;
  /** Hàng "Gọi thêm cho món này" (món gọi thêm thêm vào giỏ thành dòng riêng). */
  addonSlot?: ReactNode;
}) {
  useEffect(lockBody, []);
  const reduce = useReducedMotionConfig();
  const drag = useDragControls();
  const opts = useMemo(() => dishOptions(categoryName, dish.name), [categoryName, dish.name]);
  const [chosen, setChosen] = useState<Record<string, string>>(() => Object.fromEntries(opts.groups.map((g) => [g.key, g.initial])));
  const [qty, setQty] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [extra, setExtra] = useState('');
  const [extraOpen, setExtraOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const [zoom, setZoom] = useState(false);
  const note = buildNote(opts.groups, chosen, picked, extra);
  const toggle = (n: string) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
  const ingredients = (dish.ingredients ?? '').split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  const portion = portionOf(dish.name);
  const title = shortDishName(dish.name) || dish.name;

  const scroller = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll({ container: scroller });
  const heroY = useTransform(scrollY, [0, HERO_H], [0, -HERO_H * 0.35]);
  const miniOpacity = useTransform(scrollY, [HERO_H - 120, HERO_H - 70], [0, 1]);
  const miniEvents = useTransform(miniOpacity, (v) => (v > 0.5 ? 'auto' : 'none'));

  const add = () => {
    if (added) return;
    setAdded(true);
    window.setTimeout(() => onAdd(dish, qty, note.slice(0, 200)), reduce ? 0 : 320);
  };
  const onImageBtn = 'grid h-11 w-11 place-items-center rounded-[12px] bg-[rgba(20,17,16,0.72)] text-[#ede6da] shadow-[inset_0_0_0_1px_rgba(237,230,218,0.35)]';

  return (
    <motion.div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={dish.name} initial={{ backgroundColor: 'rgba(0,0,0,0)' }} animate={{ backgroundColor: 'rgba(0,0,0,0.45)' }} exit={{ backgroundColor: 'rgba(0,0,0,0)' }} transition={{ duration: 0.25 }}>
      <motion.div
        className="relative mx-auto h-full max-w-[480px] overflow-hidden bg-[var(--qr-ground)]"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%', transition: { duration: 0.26, ease: [0.4, 0, 1, 1] } }}
        transition={{ type: 'spring', stiffness: 300, damping: 34 }}
        drag="y"
        dragListener={false}
        dragControls={drag}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.85 }}
        onDragEnd={(_, i) => (i.offset.y > 120 || i.velocity.y > 600) && onBack()}
      >
        {/* Ảnh món tràn ngang, trôi chậm hơn nội dung khi cuộn */}
        <motion.div aria-hidden className="absolute inset-x-0 top-0 touch-none" style={{ height: HERO_H, y: heroY }} onPointerDown={(e) => drag.start(e)}>
          <DishImage dish={dish} categoryName={categoryName} soldOut={dish.soldOut} className="h-full w-full" emojiSize={110} />
        </motion.div>

        {/* Thanh trên khi đã cuộn qua ảnh: quay lại + tên + giá */}
        <motion.div style={{ opacity: miniOpacity, pointerEvents: miniEvents }} className="absolute inset-x-0 top-0 z-30 flex h-16 items-center gap-3 border-b border-[var(--qr-line)] bg-[var(--qr-ground)] px-3">
          <button type="button" aria-label="Đóng" onClick={onBack} className={Q.iconBtn}><ArrowLeft size={20} weight="bold" /></button>
          <p className="min-w-0 flex-1 truncate text-[16px] font-semibold">{title}</p>
          <span className={cn(Q.price, 'text-[20px]')}>{vnd(dish.price)}</span>
        </motion.div>
        <div className="absolute inset-x-3 top-3 z-20 flex justify-between">
          <motion.button whileTap={{ scale: 0.9 }} type="button" aria-label="Đóng" onClick={onBack} className={onImageBtn}><ArrowLeft size={20} weight="bold" /></motion.button>
          {dish.image ? (
            <motion.button whileTap={{ scale: 0.9 }} type="button" aria-label="Xem ảnh lớn" onClick={() => setZoom(true)} className={onImageBtn}><CornersOut size={20} weight="bold" /></motion.button>
          ) : null}
        </div>

        <div ref={scroller} className="relative z-10 h-full overflow-y-auto overscroll-contain">
          <div style={{ height: HERO_H - 40 }} aria-hidden className="touch-none" onPointerDown={(e) => drag.start(e)} />
          <motion.div
            variants={STAGGER}
            initial={reduce ? false : 'hide'}
            animate="show"
            className="min-h-[60vh] rounded-t-[22px] bg-[var(--qr-ground)] px-4 pb-36 pt-5 shadow-[var(--qr-shadow-sheet)]"
          >
            <motion.section variants={RISE}>
              <h1 className="text-[24px] font-bold leading-tight">{title}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <span className={cn(Q.price, 'text-[30px]')}>{vnd(dish.price)}</span>
                {best ? <span className="rounded-full bg-[var(--qr-fire)] px-2.5 py-0.5 text-[12px] font-bold text-[var(--qr-on-fire)]">Bán chạy #{best}</span> : null}
              </div>
            </motion.section>

            {/* Hàng đặc điểm: 3 ô cùng kiểu nét (khẩu phần chỉ hiện khi tên có khối lượng) */}
            <motion.section variants={RISE} className={cn('mt-4 grid border-y border-[var(--qr-line)] py-3', portion ? 'grid-cols-3' : 'grid-cols-2')}>
              {portion ? <Fact icon={<Scales size={22} />} text={`Phần ${portion}`} /> : null}
              <Fact icon={<Pepper size={22} />} text={SPICY_TEXT[dish.spicyLevel] ?? 'Không cay'} />
              <Fact icon={<WarningCircle size={22} />} text={dish.allergens.length ? `Có ${dish.allergens.join(', ').toLowerCase()}` : 'Không có chất dễ dị ứng'} />
            </motion.section>

            {dish.description ? <motion.p variants={RISE} className="mt-4 text-[15px] leading-[1.6] text-[var(--qr-muted)] [text-wrap:pretty]">{dish.description}</motion.p> : null}
            {dish.allergens.length ? <motion.p variants={RISE} className="mt-2 text-[13px] font-semibold text-[var(--qr-text)]">Báo nhân viên nếu bạn dị ứng thực phẩm.</motion.p> : null}
            {isVeg(dish) ? <motion.p variants={RISE} className="mt-2 text-[13px] font-semibold text-[var(--qr-ok)]">Món chay</motion.p> : null}

            {dish.soldOut ? (
              <motion.p variants={RISE} className={cn(Q.card, 'mt-5 p-4 text-center text-[15px] font-semibold text-[var(--qr-muted)]')}>Món này hiện đã tạm hết</motion.p>
            ) : (
              opts.groups.map((g) => (
                <motion.section key={g.key} variants={RISE} className="mt-3 rounded-[16px] bg-[var(--qr-card)] px-3.5 pb-2 pt-3.5 shadow-[inset_0_0_0_1px_var(--qr-line)]">
                  <BlockTitle title={g.title} hint="Chọn 1" />
                  {g.doneness ? (
                    <Doneness value={chosen[g.key]} options={g.options} onChange={(v) => setChosen((c) => ({ ...c, [g.key]: v }))} />
                  ) : (
                    <OptionRows group={g.title} options={g.options} value={chosen[g.key]} onChange={(v) => setChosen((c) => ({ ...c, [g.key]: v }))} />
                  )}
                </motion.section>
              ))
            )}

            {ingredients.length ? (
              <motion.section variants={RISE} className="mt-3 rounded-[16px] bg-[var(--qr-card)] px-3.5 pb-2 pt-3.5 shadow-[inset_0_0_0_1px_var(--qr-line)]">
                <BlockTitle title="Thành phần" />
                <p className="mb-1.5 mt-1.5 text-[14px] leading-[1.6] text-[var(--qr-muted)]">{ingredients.join(' · ')}</p>
              </motion.section>
            ) : null}

            {dish.soldOut || !addonSlot ? null : <motion.section variants={RISE} className="mt-3 rounded-[16px] bg-[var(--qr-card)] px-3.5 pb-2 pt-3.5 shadow-[inset_0_0_0_1px_var(--qr-line)]">{addonSlot}</motion.section>}

            {dish.soldOut || !opts.quickNotes.length ? null : (
              <motion.section variants={RISE} className="mt-3 pb-3.5 rounded-[16px] bg-[var(--qr-card)] px-3.5 pb-2 pt-3.5 shadow-[inset_0_0_0_1px_var(--qr-line)]">
                <BlockTitle title="Ghi chú cho bếp" hint="Không bắt buộc" />
                <div className="mt-3 flex flex-wrap gap-2">
                  {opts.quickNotes.map((n) => (
                    <ChoicePill key={n} on={picked.includes(n)} multi onClick={() => toggle(n)}>{n}</ChoicePill>
                  ))}
                  {!extraOpen ? (
                    <motion.button whileTap={{ scale: 0.94 }} type="button" onClick={() => setExtraOpen(true)} className="min-h-11 rounded-[12px] px-3.5 text-[14px] font-medium text-[var(--qr-muted)] shadow-[inset_0_0_0_1px_var(--qr-line)] [border-style:dashed]">
                      Ghi chú khác
                    </motion.button>
                  ) : null}
                </div>
                <AnimatePresence initial={false}>
                  {extraOpen ? (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <textarea value={extra} maxLength={150} rows={2} autoFocus onChange={(e) => setExtra(e.target.value)} placeholder="Ghi chú khác cho bếp" aria-label="Ghi chú khác cho bếp" className={cn(Q.input, 'mt-3 resize-none')} />
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.section>
            )}
          </motion.div>
        </div>

        {dish.soldOut ? null : (
          <motion.div initial={reduce ? false : { y: 90 }} animate={{ y: 0 }} transition={{ ...SPRING, delay: 0.18 }} className="absolute inset-x-0 bottom-0 z-20 flex items-center gap-2.5 border-t border-[var(--qr-line)] bg-[var(--qr-ground)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
            <Stepper value={qty} onChange={setQty} min={1} />
            <motion.button whileTap={{ scale: 0.97 }} type="button" onClick={add} className={cn(Q.cta, 'relative flex-1 justify-between overflow-hidden px-4 transition-colors', added && 'bg-[var(--qr-ok)] text-white')}>
              <AnimatePresence mode="wait" initial={false}>
                {added ? (
                  <motion.span key="ok" initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mx-auto inline-flex items-center gap-1.5"><Check size={18} weight="bold" />Đã thêm</motion.span>
                ) : (
                  <motion.span key="add" exit={{ y: -18, opacity: 0 }} className="flex w-full items-center justify-between gap-2 whitespace-nowrap">
                    <span>Thêm vào giỏ</span>
                    <span className={cn(Q.price, 'text-[22px]')}><AnimatedNumber value={dish.price * qty} format={vnd} /></span>
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </motion.div>
        )}

        <AnimatePresence>{zoom && dish.image ? <ImageViewer src={dish.image} alt={dish.name} onClose={() => setZoom(false)} /> : null}</AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

/** Một ô trong hàng đặc điểm món: biểu tượng nét (một bộ, cùng độ dày) + chữ 13px. */
function Fact({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-1 text-center text-[13px] leading-snug text-[var(--qr-muted)]">
      <span className="text-[var(--qr-text)]" aria-hidden>{icon}</span>
      {text}
    </div>
  );
}

function BlockTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <p className="text-[15px] font-semibold">{title}</p>
      {hint ? <span className="text-[13px] font-medium text-[var(--qr-muted)]">{hint}</span> : null}
    </div>
  );
}

/** Ô chọn nhiều (ghi chú nhanh): cao 44px, bo 2px; đang chọn thì viền đậm màu chữ. */
function ChoicePill({ on, multi, onClick, children }: { on: boolean; group?: string; multi?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={on}
      onClick={onClick}
      whileTap={{ scale: 0.95 }}
      className={cn('min-h-11 rounded-[12px] px-3.5 text-[14px] transition-shadow duration-200', on ? 'font-semibold shadow-[inset_0_0_0_1.5px_var(--qr-text)]' : 'font-medium shadow-[inset_0_0_0_1px_var(--qr-line)]')}
    >
      {children}
    </motion.button>
  );
}

/** Chọn 1 dạng danh sách (vd. Sốt kèm): mỗi dòng 48px, nút tròn bên phải, kẻ nhạt giữa các dòng. */
function OptionRows({ group, options, value, onChange }: { group: string; options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="mt-2" role="radiogroup" aria-label={group}>
      {options.map((o) => {
        const on = value === o;
        return (
          <button key={o} type="button" role="radio" aria-checked={on} onClick={() => onChange(o)} className="flex h-12 w-full items-center justify-between border-b border-[var(--qr-line)] text-left text-[15px] last:border-0">
            <span className={on ? 'font-semibold' : undefined}>{o}</span>
            <span aria-hidden className={cn('h-5 w-5 rounded-full transition-shadow duration-200', on ? 'shadow-[inset_0_0_0_6px_var(--qr-text)]' : 'shadow-[inset_0_0_0_2px_var(--qr-line)]')} />
          </button>
        );
      })}
    </div>
  );
}

/**
 * Độ chín: 5 ô cao 48px (Tái → Chín kỹ). Ô đang chọn màu solid; ô bếp khuyên dùng có chấm màu lửa ở dưới,
 * kèm dòng "Bếp khuyên dùng …" (khuyến nghị chung, dữ liệu không có khuyến nghị riêng từng món).
 */
function Doneness({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="mt-3">
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label="Độ chín">
        {options.map((o) => {
          const on = o === value;
          const rec = o === RECOMMENDED_DONENESS;
          return (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o)}
              className={cn('relative grid h-12 place-items-center rounded-[12px] px-0.5 text-center text-[13px] font-semibold leading-tight transition-colors duration-200', on ? 'bg-[var(--qr-solid)] text-[var(--qr-on-solid)]' : 'shadow-[inset_0_0_0_1px_var(--qr-line)]')}
            >
              {o}
              {rec ? <span aria-hidden className="absolute -bottom-2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--qr-fire)]" /> : null}
            </button>
          );
        })}
      </div>
      <p className="mb-1.5 mt-3.5 text-[13px] text-[var(--qr-muted)]"><span className="text-[var(--qr-fire)]" aria-hidden>● </span>Bếp khuyên dùng {RECOMMENDED_DONENESS}</p>
    </div>
  );
}

function ImageViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [big, setBig] = useState(false);
  return (
    <motion.div className="absolute inset-0 z-50 grid place-items-center bg-black" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-label="Ảnh món">
      <button type="button" aria-label="Đóng ảnh" onClick={onClose} className="absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"><X size={20} weight="bold" /></button>
      <motion.img
        src={src}
        alt={alt}
        draggable={false}
        onDoubleClick={() => setBig((v) => !v)}
        onClick={() => setBig((v) => !v)}
        animate={{ scale: big ? 2.2 : 1 }}
        transition={SPRING}
        drag={big ? true : 'y'}
        dragConstraints={big ? { left: -200, right: 200, top: -260, bottom: 260 } : { top: 0, bottom: 0 }}
        dragElastic={big ? 0.2 : 0.7}
        onDragEnd={(_, i) => !big && (i.offset.y > 120 || i.velocity.y > 600) && onClose()}
        className="max-h-full w-full touch-none object-contain"
      />
      <p className="absolute bottom-6 text-[13px] text-white/80">Chạm để phóng to · kéo xuống để đóng</p>
    </motion.div>
  );
}

/* ---------------------------------------------------------------- Giỏ món (UC-KH-03) */

export function CartScreen({ table, lines, invalid, sending, suggestions, categoryOf, qtyOf, onBack, onChange, onRemove, onClear, onSend, onOpenDish, onAddDish, disabledReason, sendError }: {
  table: string;
  lines: CartLine[];
  invalid: Set<string>;
  sending: boolean;
  suggestions: MenuDish[];
  categoryOf: (dishId: string) => string | undefined;
  qtyOf: (dishId: string) => number;
  onBack: () => void;
  onChange: (key: string, patch: Partial<CartLine>) => void;
  onRemove: (key: string) => void;
  onClear: () => void;
  onSend: () => void;
  onOpenDish: (d: MenuDish, from: HTMLElement | null) => void;
  onAddDish: (d: MenuDish) => void;
  disabledReason: string | null;
  /** Lỗi lần gửi trước (mất mạng…): hiện ngay trên nút, nút đổi thành "Gửi lại". */
  sendError?: string | null;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  return (
    <Screen label="Giỏ của bạn" onClose={onBack}>
      <ScreenHeader title="Giỏ của bạn" onBack={onBack} table={table} />
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-6">
        {lines.length === 0 ? (
          <>
            <div className="pb-10 pt-4 text-center">
              <Lottie name="empty-cart" className="mx-auto h-[170px] w-[170px]" />
              <p className="mt-2 text-[16px] font-semibold">Giỏ đang trống</p>
              <p className="mt-1 text-[14px] text-[var(--qr-muted)]">Thêm vài món ngon để bắt đầu nhé</p>
              <button type="button" onClick={onBack} className={cn(Q.btn, 'mt-5 px-6')}>Xem thực đơn</button>
            </div>
            {suggestions.length ? (
              <section>
                <h2 className="qr-display mb-2 text-[22px]">Gợi ý món bán chạy</h2>
                <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
                  {suggestions.map((d, i) => (
                    <PopularCard key={d.id} index={i} dish={d} categoryName={categoryOf(d.id)} rank={i + 1} inCart={qtyOf(d.id)} onOpen={(el) => onOpenDish(d, el)} onAdd={() => onAddDish(d)} onChangeQty={() => onAddDish(d)} />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : (
          <div>
            <AnimatePresence initial={false}>
              {lines.map((l) => (
                <motion.div
                  key={l.key}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -60, height: 0, transition: { duration: 0.22 } }}
                  transition={SPRING}
                  className={cn('overflow-hidden border-b border-[var(--qr-line)] py-3.5', invalid.has(l.key) && 'my-1 rounded-[14px] px-3 shadow-[inset_0_0_0_1.5px_var(--qr-danger)]')}
                >
                  <div className="flex gap-3">
                    <DishImage dish={{ name: l.name, image: l.image }} categoryName={categoryOf(l.dishId)} className="h-16 w-16 shrink-0 rounded-[14px]" emojiSize={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="pt-0.5 text-[15px] font-semibold leading-snug">{l.name}</p>
                        {l.setId ? null : <button type="button" aria-label={`Ghi chú ${l.name}`} onClick={() => { setEditing(editing === l.key ? null : l.key); setDraft(l.note); }} className="-mr-1 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-[12px] text-[var(--qr-muted)]"><NotePencil size={20} /></button>}
                      </div>
                      {l.setId && l.parts ? (
                        <ul className="mt-0.5 space-y-0.5 text-[13px] leading-snug text-[var(--qr-muted)]">
                          {l.parts.map((p, k) => <li key={k}>{p.name}{p.qty > 1 ? ` ×${p.qty}` : ''}{p.note ? ` · ${p.note}` : ''}</li>)}
                        </ul>
                      ) : null}
                      {l.note && editing !== l.key ? <p className="line-clamp-2 text-[13px] text-[var(--qr-muted)]">{l.note}</p> : null}
                      {invalid.has(l.key) ? <p className="text-[13px] font-semibold text-[var(--qr-danger)]">{l.setId ? 'Set hiện chưa phục vụ được — vui lòng xóa khỏi giỏ' : 'Món đã hết — vui lòng xóa khỏi giỏ'}</p> : null}
                      <div className="mt-1.5 flex items-center justify-between">
                        <span className={cn(Q.price, 'text-[20px]')}><AnimatedNumber value={l.price * l.qty} format={vnd} /></span>
                        <Stepper value={l.qty} onChange={(v) => (v <= 0 ? onRemove(l.key) : onChange(l.key, { qty: v }))} size="sm" />
                      </div>
                    </div>
                  </div>
                  <AnimatePresence initial={false}>
                    {editing === l.key ? (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <p className="mb-1.5 mt-3 text-[13px] text-[var(--qr-muted)]">Ghi chú cho món này</p>
                        <textarea value={draft} maxLength={200} rows={2} onChange={(e) => setDraft(e.target.value)} placeholder="Ví dụ: ít cay, không hành" className={cn(Q.input, 'resize-none')} autoFocus />
                        <div className="mt-2 flex justify-end">
                          <button type="button" onClick={() => { onChange(l.key, { note: draft.trim() }); setEditing(null); }} className={cn(Q.btn, 'px-5 text-[14px]')}>Lưu</button>
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </motion.div>
              ))}
            </AnimatePresence>
            <motion.div layout className="pt-4">
              <div className="flex items-baseline justify-between"><span className="text-[15px] font-semibold">Tổng {count} món</span><span className={cn(Q.price, 'text-[28px]')}><AnimatedNumber value={total} format={vnd} /></span></div>
              <p className="mt-2 text-[14px] leading-[1.5] text-[var(--qr-muted)]">Món đã gửi chỉ hủy được khi bếp chưa bắt đầu làm. Thanh toán tại quầy.</p>
            </motion.div>
            <motion.button layout type="button" onClick={onClear} className="mt-3 min-h-11 w-full text-center text-[14px] font-semibold text-[var(--qr-danger)]">Xóa hết giỏ</motion.button>
          </div>
        )}
      </div>
      {lines.length ? (
        <div className="border-t border-[var(--qr-line)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
          {disabledReason ? <p className={cn(Q.card, 'mb-2 px-3 py-2.5 text-[14px] leading-[1.45] text-[var(--qr-text)] shadow-[inset_0_0_0_1.5px_var(--qr-fire)]')}>{disabledReason}</p> : null}
          {sendError && !disabledReason ? <p role="alert" className={cn(Q.card, 'mb-2 px-3 py-2.5 text-[14px] leading-[1.45] text-[var(--qr-text)] shadow-[inset_0_0_0_1.5px_var(--qr-danger)]')}>{sendError}</p> : null}
          <button type="button" disabled={sending || Boolean(disabledReason)} onClick={onSend} className={cn(Q.cta, 'w-full justify-between whitespace-nowrap')}>
            <span>{sending ? 'Đang gửi…' : `${sendError ? 'Gửi lại' : 'Gửi'} ${count} món`}</span>
            <span className={cn(Q.price, 'text-[22px]')}><AnimatedNumber value={total} format={vnd} /></span>
          </button>
        </div>
      ) : null}
    </Screen>
  );
}

/* ---------------------------------------------------------------- Đã gửi bếp */

const rise = (i: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { ...SPRING, delay: 0.15 + i * 0.07 } });

/** Sau khi gửi: tranh động + "Đã gửi món!" — nói đúng luồng: nhân viên xác nhận rồi mới chuyển xuống bếp. */
export function SentScreen({ count, total, lines, onMenu, onTrack }: { count: number; total: number; lines: { name: string; qty: number; note: string }[]; onMenu: () => void; onTrack: () => void }) {
  return (
    <Screen label="Đã gửi món">
      <StageArt art="sent" size={190} className="mt-[max(16px,env(safe-area-inset-top))] h-[250px] w-full shrink-0" />
      <div className="flex flex-1 flex-col px-5 text-center">
        <motion.h1 {...rise(0)} className="qr-display text-[30px]">Đã gửi món!</motion.h1>
        <motion.p {...rise(1)} className="mt-1 text-[15px] text-[var(--qr-muted)]">Nhân viên sẽ xác nhận rồi chuyển xuống bếp.</motion.p>
        <motion.div {...rise(2)} className={cn(Q.card, 'mt-5 p-4 text-left')}>
          <div className="flex justify-between text-[14px] text-[var(--qr-muted)]"><span>Vừa gửi</span><span>{count} món</span></div>
          <ul className="mt-2 max-h-[150px] space-y-1.5 overflow-y-auto">
            {lines.map((l, i) => (
              <li key={i} className="flex gap-2 text-[14px]">
                <b className="qr-display w-8 shrink-0 text-[17px]">{l.qty}×</b>
                <span className="min-w-0 flex-1">{l.name}{l.note ? <span className="block text-[13px] text-[var(--qr-muted)]">{l.note}</span> : null}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2.5 flex items-baseline justify-between border-t border-[var(--qr-line)] pt-2.5"><span className="text-[15px]">Tạm tính lần gọi này</span><span className={cn(Q.price, 'text-[22px]')}>{vnd(total)}</span></div>
        </motion.div>
        <motion.div {...rise(3)} className="mt-auto flex gap-3 pb-[max(20px,env(safe-area-inset-bottom))] pt-5">
          <button type="button" onClick={onMenu} className={cn(Q.btnGhost, 'flex-1')}>Về thực đơn</button>
          <button type="button" onClick={onTrack} className={cn(Q.btn, 'flex-1')}>Theo dõi món</button>
        </motion.div>
      </div>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Món của tôi (UC-KH-04 + theo dõi) */

/** Màu viền / chữ nhãn trạng thái từng món theo tone (ITEM_STATUS trong qrStatus.ts). */
const TONE_CLS: Record<'muted' | 'fire' | 'ok' | 'cancel', string> = {
  muted: 'text-[var(--qr-muted)] shadow-[inset_0_0_0_1px_var(--qr-line)]',
  fire: 'text-[var(--qr-fire)] shadow-[inset_0_0_0_1.5px_var(--qr-fire)]',
  ok: 'text-[var(--qr-ok)] shadow-[inset_0_0_0_1.5px_var(--qr-ok)]',
  cancel: 'text-[var(--qr-muted)] line-through shadow-[inset_0_0_0_1px_var(--qr-line)]',
};

/**
 * Thanh 4 bước của đơn: Chờ xác nhận (hoặc Đã xác nhận) → Bếp đang làm → Đã xong → Đã mang ra.
 * Vạch 4px, bước đã qua / đang ở màu lửa; nhãn 12px tự xuống dòng cân đối.
 */
function StageTracker({ stage, first }: { stage: Stage; first: string }) {
  const at = STAGES.indexOf(stage);
  const labels = [first, 'Đang làm', 'Đã xong', 'Đã mang ra'];
  return (
    <div className="mt-4 grid grid-cols-4 gap-2.5" aria-label={`Tiến độ: ${labels[at]}`}>
      {STAGES.map((s, i) => (
        <div key={s} className={cn('text-center text-[12px] font-semibold leading-[1.3] [text-wrap:balance]', i <= at ? 'text-[var(--qr-text)]' : 'text-[var(--qr-muted)]')}>
          <span className="mb-2 block h-1 overflow-hidden rounded-[12px] bg-[var(--qr-line)]">
            <motion.span className="block h-full bg-[var(--qr-fire)]" initial={false} animate={{ width: i <= at ? '100%' : '0%' }} transition={{ type: 'spring', stiffness: 120, damping: 22, delay: i * 0.08 }} />
          </span>
          {labels[i]}
        </div>
      ))}
    </div>
  );
}

export function MyOrderScreen({ table, order, support, payment, hasInvoice, onBack, onCancel, onStaff, onPayment, unsentCount = 0, onOpenCart }: {
  table: string;
  order: OrderView | null;
  support: CustomerRequest | null;
  payment: CustomerRequest | null;
  hasInvoice: boolean;
  onBack: () => void;
  onCancel: (item: OrderItem) => void;
  onStaff: () => void;
  onPayment: () => void;
  /** Số món còn trong giỏ chưa gửi (vd. lần gửi trước bị lỗi mạng): báo ở đầu màn, không để khách tưởng đã gửi. */
  unsentCount?: number;
  onOpenCart?: () => void;
}) {
  const stage = orderStage(order);
  const live = (order?.items ?? []).filter((i) => i.status !== 'cancelled');
  const first = firstStepLabel(live);
  // Bước 1 khi mọi món đã được xác nhận (chỉ còn chờ bếp): nói đúng là đã xác nhận, không còn "chờ xác nhận".
  const head = unsentCount > 0 && (stage === 'served' || stage === 'ready')
    ? { title: 'Còn món chưa gửi', sub: 'Các món đã gửi đã xong. Giỏ còn món chưa gửi, bạn mở giỏ và bấm Gửi nhé.' }
    : stage === 'sent' && first === 'Đã xác nhận' ? { title: 'Đã xác nhận', sub: 'Bếp sẽ bắt đầu làm món của bạn.' } : stage ? STAGE_TEXT[stage] : null;
  const batches = order ? [...new Set(order.items.map((i) => i.batchNo))].sort((a, b) => b - a) : [];
  const note = 'rounded-[14px] bg-[var(--qr-card)] px-3 py-2.5 text-[14px] leading-[1.45] shadow-[inset_0_0_0_1.5px_var(--qr-fire)]';
  return (
    <Screen label="Món của tôi" onClose={onBack}>
      <ScreenHeader title="Món của tôi" onBack={onBack} table={table} />
      <div className="flex-1 overflow-y-auto overscroll-contain pb-36">
        {stage && head ? (
          <div className="px-4">
            <StageArt art={stage} size={150} className="h-[190px] w-full" />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={head.title} initial={{ y: 10 }} animate={{ y: 0 }} exit={{ opacity: 0 }} className="pt-2 text-center">
                <h2 className="qr-display text-[26px]">{head.title}</h2>
                <p className="mt-0.5 text-[14px] text-[var(--qr-muted)]">{head.sub}</p>
              </motion.div>
            </AnimatePresence>
            <StageTracker stage={stage} first={first} />
          </div>
        ) : null}

        <div className="space-y-3 px-4 pt-5">
          {unsentCount > 0 ? (
            <div role="alert" className={cn(Q.card, 'flex items-center gap-3 px-3 py-2.5 shadow-[inset_0_0_0_1.5px_var(--qr-danger)]')}>
              <p className="min-w-0 flex-1 text-[14px] leading-[1.45]"><b className="font-semibold">Còn {unsentCount} món chưa gửi.</b> Nhân viên chưa nhận các món này.</p>
              {onOpenCart ? <button type="button" onClick={onOpenCart} className={cn(Q.cta, 'min-h-11 shrink-0 px-4 text-[14px]')}>Gửi ngay</button> : null}
            </div>
          ) : null}
          {order && order.unconfirmedCount > 0 ? (
            <p className={note}><b className="font-semibold">{order.unconfirmedCount} món đang chờ nhân viên xác nhận.</b> Nhân viên sẽ kiểm tra với bạn rồi chuyển món xuống bếp.</p>
          ) : null}
          {support ? (
            <p className={cn(note, 'flex items-center gap-2.5')}>
              <span className="qr-wiggle inline-flex text-[var(--qr-fire)]"><BellRinging size={20} /></span>
              {support.status === 'forwarded' ? `Nhân viên${support.assignedName ? ' ' + support.assignedName : ''} đang đến bàn bạn` : 'Đã gọi nhân viên, vui lòng chờ chút'}
            </p>
          ) : null}
          {order?.locked ? <p className={note}>Bàn đang chờ thanh toán, không gọi thêm hay hủy món được.</p> : null}

          {!order || order.items.length === 0 ? (
            <div className="py-6 text-center">
              <Lottie name="empty-cart" className="mx-auto h-[150px] w-[150px]" />
              <p className="mt-2 text-[16px] font-semibold">Bàn chưa gọi món nào</p>
              <p className="mt-1 text-[14px] text-[var(--qr-muted)]">Chọn món ở thực đơn rồi bấm gửi.</p>
              <button type="button" onClick={onBack} className={cn(Q.btn, 'mt-5 px-6')}>Xem thực đơn</button>
            </div>
          ) : (
            <>
              {/* Tóm tắt: mã đơn, tổng tạm tính (chỗ duy nhất khách thấy số tiền trước khi yêu cầu thanh toán) */}
              <div className={cn(Q.card, 'flex items-end justify-between gap-3 px-4 py-3.5')}>
                <div>
                  <p className="text-[13px] text-[var(--qr-muted)]">Tạm tính</p>
                  <p className={cn(Q.price, 'text-[28px]')}><AnimatedNumber value={order.subtotal} format={vnd} /></p>
                </div>
                <p className="pb-1 text-right text-[13px] font-semibold text-[var(--qr-muted)]">
                  {order.pendingCount ? `${order.pendingCount} món đang chuẩn bị` : live.length && live.every((i) => i.status === 'served') ? 'Đã mang ra hết' : 'Đã làm xong'}
                  <span className="block text-[12px] font-medium">Mã đơn {order.code}</span>
                </p>
              </div>
              {batches.map((b, bi) => {
                const items = order.items.filter((i) => i.batchNo === b);
                return (
                  <motion.div key={b} initial={{ y: 12 }} animate={{ y: 0 }} transition={{ ...SPRING, delay: bi * 0.05 }} className={cn(Q.card, 'px-3')}>
                    <div className="flex justify-between border-b border-[var(--qr-line)] py-2.5 text-[13px] text-[var(--qr-muted)]">
                      <span>Lần gọi thứ {b} · {hhmm(items[0].createdAt)}</span>
                      <span>{items.filter((i) => i.status !== 'cancelled').reduce((n, i) => n + i.qty, 0)} món</span>
                    </div>
                    {items.map((i) => {
                      const st = ITEM_STATUS[i.status];
                      return (
                        <div key={i.id} className="border-b border-[var(--qr-line)] py-3 last:border-0">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className={cn('text-[15px] font-semibold leading-snug', i.status === 'cancelled' && 'text-[var(--qr-muted)] line-through')}>{i.name}{i.qty > 1 ? ` ×${i.qty}` : ''}</p>
                              {i.setName ? <p className="text-[13px] font-semibold text-[var(--qr-fire)]">{i.setName}</p> : null}
                              {i.note ? <p className="text-[13px] text-[var(--qr-muted)]">{i.note}</p> : null}
                              {i.status === 'cancelled' && i.cancelReason ? <p className="text-[13px] text-[var(--qr-danger)]">{i.cancelSource === 'kitchen' ? 'Bếp báo: ' : ''}{i.cancelReason}</p> : null}
                            </div>
                            <div className="shrink-0 text-right">
                              <AnimatePresence mode="wait" initial={false}>
                                <motion.span key={i.status} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} transition={SPRING} className={cn('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold', TONE_CLS[st.tone])}>{st.label}</motion.span>
                              </AnimatePresence>
                              <p className="mt-1 text-[14px] font-semibold">{i.status === 'cancelled' || i.setId ? '' : vnd(i.price * i.qty)}</p>
                            </div>
                          </div>
                          {(i.status === 'pending' || i.status === 'unconfirmed') && !order.locked ? (
                            <button type="button" onClick={() => onCancel(i)} className={cn(Q.btnGhost, 'mt-2 min-h-10 px-3 text-[13px] text-[var(--qr-danger)]')}>{i.setId ? 'Hủy cả set' : 'Hủy món'}</button>
                          ) : null}
                        </div>
                      );
                    })}
                  </motion.div>
                );
              })}
            </>
          )}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex gap-2.5 border-t border-[var(--qr-line)] bg-[var(--qr-ground)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        <button type="button" onClick={onStaff} aria-label={support ? 'Đang chờ nhân viên' : 'Gọi nhân viên'} className={cn(Q.iconBtn, 'h-14 w-14 shrink-0', support && 'text-[var(--qr-fire)] shadow-[inset_0_0_0_1.5px_var(--qr-fire)]')}>
          <span className={cn('inline-flex', support && 'qr-wiggle')}><BellRinging size={22} /></span>
        </button>
        <button type="button" onClick={onBack} className={cn(Q.btnGhost, 'min-h-14 flex-[0.8] whitespace-nowrap px-3 text-[14px]')}>Gọi thêm món</button>
        <button type="button" onClick={onPayment} className={cn(Q.btn, 'min-h-14 flex-[1.2] whitespace-nowrap px-3 text-[14px]')}>{hasInvoice ? 'Xem hóa đơn' : payment ? 'Đã yêu cầu thanh toán' : 'Yêu cầu thanh toán'}</button>
      </div>
    </Screen>
  );
}
