import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRightLeft, Check, ChefHat, ClipboardCheck, List, Map as MapIcon, Merge, ShoppingBag, X } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { BlockError } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import {
  confirmOrder,
  getWaiterFloor,
  getWaiterOrder,
  waiterCloseTable,
  waiterMerge,
  waiterMergeTargets,
  waiterMove,
  waiterMoveTargets,
  waiterOpenTable,
  waiterSetGuests,
  WAITER_KEYS,
} from '@/api/waiter';
import { WaiterShell } from '@/features/waiter/WaiterShell';
import { MoveTableDialog } from '@/features/ordering/CashierDialogs';
import { areaWindow, CELL, elapsed, FloorCanvas, guestsOf, hhmm, ITEM_LABEL, PINK_CONFIRM, soonReservation, stateOf, TINT, type TableState } from '@/features/ordering/floorParts';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { CashierFloor, CashierOrderDetail, FloorTable, OrderItemStatus } from '@/types';
import { useWaiterLock } from '@/features/waiter/lock';

const VIEW_KEY = 'rms-waiter-view';
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/**
 * Trạng thái bàn theo cách nhìn của phục vụ. V37: tin nhắn của khách do thu ngân trả lời — phục vụ không có trạng thái
 * "Khách nhắn" (bỏ qua unreadMessages; máy chủ vốn gửi 0 cho phục vụ).
 */
type WaiterState = Exclude<TableState, 'calling'>;
const waiterState = (t: FloorTable): WaiterState => stateOf({ ...t, unreadMessages: 0 }) as WaiterState;

/** Thứ tự trên danh sách thẻ: việc cần làm ngay lên đầu. */
const PRIORITY: Record<WaiterState, number> = { confirm: 0, ready: 1, late: 2, payment: 3, occupied: 4, reserved: 5, available: 6, inactive: 7 };

/** Màu kiểu tô nhạt (giống sơ đồ Thu ngân, mẫu D 11/12/2026): nền nhạt + viền + chữ cùng màu. */
const LOOK: Record<WaiterState, { border: string; bg: string; fg: string; dashed?: boolean; label: string }> = {
  confirm: { ...PINK_CONFIRM, label: 'Chờ xác nhận' },
  ready: { ...TINT.ready, label: 'Có món xong' },
  late: { ...TINT.late, label: 'Bếp làm lâu' },
  payment: { ...TINT.calling, label: 'Chờ thanh toán' },
  occupied: { ...TINT.seated, label: 'Có khách' },
  reserved: { ...TINT.reserved, label: 'Đặt trước' },
  available: { ...TINT.free, label: 'Trống' },
  inactive: { ...TINT.inactive, label: 'Ngưng dùng' },
};
const LEGEND: WaiterState[] = ['confirm', 'ready', 'late', 'payment', 'occupied', 'reserved', 'available', 'inactive'];

/** Chữ trạng thái trên thẻ, kèm số món khi có. */
function stateText(t: FloorTable, st: WaiterState): string {
  const o = t.order;
  if (st === 'confirm') return `Chờ xác nhận · ${o!.unconfirmedCount} món`;
  if (st === 'ready') return `Có món xong · ${o!.readyCount} món`;
  if (st === 'late') return `Bếp làm lâu · ${o!.lateCount} món`;
  if (st === 'payment') return o?.locked ? 'Chờ thanh toán' : 'Khách gọi thanh toán';
  if (st === 'reserved') { const r = soonReservation(t) ?? t.reservation; return r ? `Đặt trước ${hhmm(r.time)}` : 'Đặt trước'; }
  return LOOK[st].label;
}

/**
 * Sơ đồ bàn của Nhân viên phục vụ (giao diện điện thoại) — /phuc-vu/so-do.
 *  - Mặc định: lưới thẻ bàn tô nhạt theo trạng thái, bàn cần xử lý lên đầu.
 *  - "Sơ đồ": vị trí thật như Quản lý đã xếp, tự thu vừa màn hình — để kê bàn ghế (quản lý sửa → cập nhật ngay).
 * Mở sẵn khu của ca đang làm (theo lịch ca); xem được khu khác. ?ban=<id> (từ trang Việc) → mở sẵn bàn đó.
 * Chạm bàn → bảng chi tiết (điện thoại: trượt từ dưới; máy tính bảng: khung bên phải): Mở bàn · Gọi món · Xác nhận · Chuyển / ghép.
 */
export default function WaiterFloorPage() {
  const q = useQuery({ queryKey: WAITER_KEYS.floor, queryFn: getWaiterFloor, refetchInterval: 15_000 });
  const [params, setParams] = useSearchParams();
  const [area, setArea] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(params.get('ban'));
  const [view, setView] = useState<'list' | 'map'>(() => (localStorage.getItem(VIEW_KEY) === 'map' ? 'map' : 'list'));
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => localStorage.setItem(VIEW_KEY, view), [view]);

  // Sơ đồ tự thu vừa chiều ngang khung chứa.
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(360);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBoxWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [view, q.data]);

  const f = q.data?.floor;
  const mine = q.data?.myAreaIds ?? [];
  const sel = f?.tables.find((t) => t.id === selected) ?? null;
  // Mở từ trang Việc: hiện đúng khu của bàn đó.
  const areaId = area ?? (sel && params.get('ban') ? sel.areaId : null) ?? mine[0] ?? f?.areas[0]?.id ?? null;
  const areaTables = useMemo(() => (f?.tables ?? []).filter((t) => t.areaId === areaId), [f, areaId]);
  const sorted = useMemo(
    () => [...areaTables].sort((a, b) => PRIORITY[waiterState(a)] - PRIORITY[waiterState(b)] || a.code.localeCompare(b.code, 'vi', { numeric: true })),
    [areaTables],
  );
  const counts = useMemo(() => {
    const c = Object.fromEntries(LEGEND.map((k) => [k, 0])) as Record<WaiterState, number>;
    areaTables.forEach((t) => c[waiterState(t)]++);
    return c;
  }, [areaTables]);
  // Sơ đồ chỉ cắt khung quanh khu đang xem (vùng khu + bàn của khu) rồi thu vừa chiều ngang → bàn to nhất có thể trên điện thoại.
  const areaInfo = f?.areas.find((a) => a.id === areaId);
  const win = areaWindow(f?.floors.find((x) => x.id === areaInfo?.floorId), areaInfo?.zone ?? null, areaTables);
  // Tối thiểu 0,4 (nút bàn vẫn ≥44px nhờ CSS chung khu phục vụ); khu rất rộng thì vuốt ngang.
  const fitZoom = Math.max(0.4, Math.min(1.1, (boxWidth - 8) / (win.cols * CELL)));

  const closePanel = () => {
    setSelected(null);
    if (params.get('ban')) { params.delete('ban'); setParams(params, { replace: true }); }
  };

  return (
    <WaiterShell title="Sơ đồ bàn" fill>
      {q.isError ? (
        <div className="p-4"><BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} /></div>
      ) : !f ? (
        <div className="grid flex-1 grid-cols-2 gap-3 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <section className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--bg-surface)] px-2 py-1.5">
              <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto [mask-image:linear-gradient(90deg,#000_88%,transparent)]" role="tablist" aria-label="Khu vực">
                {f.areas.map((a) => {
                  const list = f.tables.filter((t) => t.areaId === a.id);
                  const alert = list.some((t) => ['confirm', 'late', 'ready'].includes(waiterState(t)));
                  const on = a.id === areaId;
                  const my = mine.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      aria-label={`${a.name}${my ? ' (khu của bạn)' : ''}${alert ? ', có bàn cần xử lý' : ''}`}
                      onClick={() => { setArea(a.id); closePanel(); }}
                      className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-[6px] px-3.5 text-[14px] font-semibold transition-colors', on ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]')}
                    >
                      {a.name}
                      {my ? <span className={cn('rounded-[4px] px-1.5 text-[12px] font-bold', on ? 'bg-white text-[var(--accent)]' : 'bg-[var(--accent-soft)] text-[var(--accent)]')}>Của tôi</span> : null}
                      {alert ? <span className={cn('h-2 w-2 rounded-full', on ? 'bg-[var(--on-accent-alert)]' : 'bg-[var(--danger)]')} aria-hidden /> : null}
                    </button>
                  );
                })}
              </div>
              <div className="flex shrink-0 items-center rounded-[8px] border border-[var(--border)] p-0.5" role="group" aria-label="Kiểu xem">
                <button type="button" aria-pressed={view === 'list'} aria-label="Danh sách bàn" onClick={() => setView('list')} className={cn('grid place-items-center rounded-[6px]', view === 'list' ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)]')}><List size={18} aria-hidden /></button>
                <button type="button" aria-pressed={view === 'map'} aria-label="Sơ đồ vị trí bàn" onClick={() => setView('map')} className={cn('grid place-items-center rounded-[6px]', view === 'map' ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)]')}><MapIcon size={18} aria-hidden /></button>
              </div>
            </div>

            <div ref={boxRef} className="min-h-[55dvh] flex-1 overflow-auto p-3" onClick={() => view === 'map' && closePanel()}>
              {view === 'list' ? (
                sorted.length === 0 ? (
                  <p className="py-16 text-center text-[14px] text-[var(--text-muted)]">Khu vực này chưa có bàn.</p>
                ) : (
                  <div className={cn('grid grid-cols-2 gap-2.5', sel ? 'lg:grid-cols-3' : 'sm:grid-cols-3 lg:grid-cols-4')}>
                    {sorted.map((t) => <TableCard key={t.id} t={t} selected={selected === t.id} onClick={() => setSelected(t.id)} />)}
                  </div>
                )
              ) : (
                <FloorCanvas tint pinkConfirm floor={f} floorId={areaInfo?.floorId ?? ''} win={win} tables={areaTables} zoom={fitZoom} selected={selected} onSelect={(id) => (id === selected ? closePanel() : setSelected(id))} />
              )}
            </div>
            {view === 'map' ? (
              <footer className="flex shrink-0 flex-wrap gap-x-3 gap-y-1 border-t border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2" aria-label="Chú thích màu">
                {LEGEND.filter((k) => counts[k]).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--text-secondary)]">
                    <span className="h-3.5 w-3.5 rounded-[4px]" style={{ background: LOOK[k].bg, border: `2px ${LOOK[k].dashed ? 'dashed' : 'solid'} ${LOOK[k].border}` }} aria-hidden />
                    {LOOK[k].label} <b className="tabular-nums text-[var(--text-primary)]">{counts[k]}</b>
                  </span>
                ))}
              </footer>
            ) : null}
          </section>

          {sel ? <TablePanel key={sel.id} table={sel} floor={f} onClose={closePanel} /> : null}
        </div>
      )}
    </WaiterShell>
  );
}

/** Thẻ bàn trên danh sách: mã bàn to, chữ trạng thái, dòng phụ (khách, món xong thêm, tạm tính / khách đặt). */
function TableCard({ t, selected, onClick }: { t: FloorTable; selected: boolean; onClick: () => void }) {
  const st = waiterState(t);
  const look = LOOK[st];
  const o = t.order;
  const g = guestsOf(t);
  const r = !o ? soonReservation(t) ?? t.reservation : null;
  const text = stateText(t, st);
  const extraReady = o && st !== 'ready' && o.readyCount > 0 ? o.readyCount : 0;
  const sub =
    st === 'payment' ? 'Thu ngân đang làm hóa đơn'
    : o ? [g ? `${g} khách` : null, st === 'occupied' ? formatCurrency(o.subtotal) : null].filter(Boolean).join(' · ')
    : st === 'reserved' && r ? `${r.customerName} · ${r.guests} khách`
    : `${t.seats} ghế`;
  const tinted = st !== 'available' && st !== 'inactive';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`Bàn ${t.code}: ${text}${extraReady ? `, ${extraReady} món xong` : ''}`}
      data-table={t.code}
      className={cn(
        'flex min-h-[104px] flex-col gap-1.5 rounded-[8px] p-2.5 text-left transition-transform active:scale-[0.98]',
        selected && 'ring-[3px] ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-page)]',
      )}
      style={{ background: look.bg, border: `${tinted ? 2 : 1.5}px ${look.dashed ? 'dashed' : 'solid'} ${look.border}` }}
    >
      <span className="flex items-start justify-between gap-1">
        <span className={cn('text-[24px] font-extrabold leading-none', st === 'inactive' ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]')}>{t.code}</span>
        {o ? <span className="text-[12.5px] font-bold tabular-nums text-[var(--text-secondary)]">{elapsed(o.openedAt)}</span> : null}
      </span>
      <span className="text-[13px] font-bold leading-tight" style={{ color: look.fg }}>{text}</span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--text-secondary)]">
        {extraReady ? <span className="inline-flex items-center gap-1 font-bold text-[var(--success)]"><span className="h-2 w-2 rounded-full bg-[var(--success)]" aria-hidden />{extraReady} món xong</span> : null}
        {sub ? <span className="truncate">{sub}</span> : null}
      </span>
    </button>
  );
}

/* ---------------------------------------------------------------- Bảng một bàn */

const ITEM_TONE: Record<OrderItemStatus, string> = {
  unconfirmed: 'bg-[var(--pink-soft)] text-[var(--pink-text)]',
  pending: 'bg-[var(--info-soft)] text-[var(--info)]',
  cooking: 'bg-[var(--warning-soft)] text-[var(--warning)]',
  done: 'bg-[var(--success-soft)] text-[var(--success)]',
  served: 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
  cancelled: 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
};

/**
 * Khung chi tiết một bàn: hộp thoại (điện thoại: trượt từ dưới lên; từ 768px: khung cố định bên phải).
 * Esc / nút X / chạm nền tối để đóng; mở ra thì con trỏ vào nút đóng, Tab chỉ đi trong khung, đóng thì trả về thẻ bàn.
 */
function TablePanel({ table, floor, onClose }: { table: FloorTable; floor: CashierFloor; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  // Dữ liệu tự tải lại liên tục → giữ onClose mới nhất trong ref, hiệu ứng chỉ chạy một lần khi mở (không giật con trỏ).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      // Hộp thoại con (Chuyển / ghép bàn) đang mở: để nó tự xử lý phím.
      if (!ref.current || !ref.current.contains(document.activeElement)) return;
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), input, a[href], [tabindex]:not([tabindex="-1"])')];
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
      <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={onClose} aria-hidden />
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={`Bàn ${table.code}`}
        className="fixed inset-x-0 bottom-0 z-40 flex max-h-[85dvh] flex-col rounded-t-[12px] bg-[var(--bg-surface)] shadow-[var(--shadow-sheet)] md:static md:z-auto md:max-h-none md:w-[360px] md:shrink-0 md:rounded-none md:border-l md:border-[var(--border)] md:shadow-none"
      >
        <WaiterTablePanel table={table} floor={floor} onClose={onClose} />
      </aside>
    </>
  );
}

function WaiterTablePanel({ table: t, floor, onClose }: { table: FloorTable; floor: CashierFloor; onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const st = waiterState(t);
  const look = LOOK[st];
  const orderId = t.order?.id ?? '';
  const detail = useQuery({ queryKey: WAITER_KEYS.order(orderId), queryFn: () => getWaiterOrder(orderId), enabled: Boolean(orderId), refetchInterval: 10_000 });
  const [moveOpen, setMoveOpen] = useState<'move' | 'merge' | null>(null);
  const [guestsPick, setGuestsPick] = useState<number | null>(null);
  const [editGuests, setEditGuests] = useState(false);
  const areaName = floor.areas.find((a) => a.id === t.areaId)?.name ?? '';

  const refresh = () => void qc.invalidateQueries({ queryKey: WAITER_KEYS.all });
  const apply = (d: CashierOrderDetail) => {
    qc.setQueryData(WAITER_KEYS.order(d.order.id), d);
    refresh();
  };
  const onErr = (e: unknown) => toast.error(errText(e, 'Không lưu được'));
  const { guard } = useWaiterLock();

  const open = useMutation({
    mutationFn: guard((v: { reservationId?: string; guests: number | null }) => waiterOpenTable(t.id, v.guests, v.reservationId)),
    onSuccess: (d: CashierOrderDetail) => { toast.success(`Đã mở bàn ${t.code} — khách quét mã QR để gọi món`); apply(d); },
    onError: onErr,
  });
  const guests = useMutation({ mutationFn: guard((n: number | null) => waiterSetGuests(orderId, n)), onSuccess: (d: CashierOrderDetail) => { apply(d); setEditGuests(false); }, onError: onErr });
  const close = useMutation({
    mutationFn: guard(waiterCloseTable),
    onSuccess: () => { toast.success(`Đã đóng bàn ${t.code}`); refresh(); onClose(); },
    onError: onErr,
  });
  const confirm = useMutation({
    mutationFn: guard(() => confirmOrder(orderId)),
    onSuccess: () => { toast.success(`Đã xác nhận đơn bàn ${t.code} — món chuyển xuống bếp`); void detail.refetch(); refresh(); },
    onError: (e) => { onErr(e); void detail.refetch(); },
  });

  const d = detail.data;
  const o = d?.order;
  const g = d ? d.guests : t.order?.guests ?? null;
  const activeItems = (o?.items ?? []).filter((i) => i.status !== 'cancelled');
  const ready = activeItems.filter((i) => i.status === 'done');
  const unconfirmed = activeItems.filter((i) => i.status === 'unconfirmed');
  const payment = (d?.requests ?? []).some((r) => r.type === 'payment') || t.paymentRequest;
  const soon = !t.order ? soonReservation(t) : null;
  const guestShown = g ?? guestsOf(t);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-[var(--border-strong)] md:hidden" aria-hidden />
      <div className="flex items-start gap-3 border-b border-[var(--border)] p-3">
        <span className="grid h-12 min-w-12 place-items-center rounded-[6px] px-2 text-[17px] font-extrabold text-[var(--text-primary)]" style={{ background: look.bg, border: `2px ${look.dashed ? 'dashed' : 'solid'} ${look.border}` }}>{t.code}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-bold">Bàn {t.code}</h2>
          <p className="text-[13px] text-[var(--text-secondary)]">{areaName} · {t.seats} ghế · <span className="font-semibold" style={{ color: look.fg }}>{stateText(t, st)}</span></p>
        </div>
        <button type="button" data-autofocus aria-label="Đóng" onClick={onClose} className="grid place-items-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"><X size={20} aria-hidden /></button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {!t.order ? (
          <>
            {t.reservation ? (
              <div className="rounded-[8px] border-2 border-dashed border-[var(--plum)] bg-[var(--bg-surface)] p-3">
                <p className="text-[13px] font-bold text-[var(--plum-text)]">Khách đặt bàn{soon ? '' : ' (chưa tới giờ)'}</p>
                <p className="mt-0.5 text-[15px] font-bold">{t.reservation.customerName} · {t.reservation.guests} khách</p>
                <p className="text-[13px] text-[var(--text-secondary)]">Đến lúc {hhmm(t.reservation.time)}</p>
              </div>
            ) : null}
            {t.status === 'inactive' ? (
              <p className="rounded-[8px] bg-[var(--bg-subtle)] p-3 text-[13.5px] text-[var(--text-secondary)]">Bàn đang ngừng phục vụ.</p>
            ) : (
              <div className="space-y-3">
                <p className="text-[13px] text-[var(--text-secondary)]">Mở bàn khi khách đã ngồi — từ lúc này mã QR trên bàn mới gọi món được.</p>
                {t.reservation ? (
                  <Button data-waiter-action className="h-12 w-full text-[15px]" loading={open.isPending && Boolean(open.variables?.reservationId)} onClick={() => open.mutate({ reservationId: t.reservation!.id, guests: null })}>
                    Khách đặt trước đã đến ({t.reservation.guests} khách)
                  </Button>
                ) : null}
                <div>
                  <p className="mb-1.5 text-[13px] font-semibold">Số khách <span className="font-normal text-[var(--text-muted)]">(không bắt buộc)</span></p>
                  <div className="grid grid-cols-6 gap-1.5">
                    {Array.from({ length: Math.max(6, Math.min(12, t.seats)) }, (_, i) => i + 1).map((n) => (
                      <button key={n} type="button" aria-pressed={guestsPick === n} onClick={() => setGuestsPick(guestsPick === n ? null : n)} className={cn('rounded-[6px] text-[15px] font-bold tabular-nums', guestsPick === n ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]')}>{n}</button>
                    ))}
                  </div>
                </div>
                <Button data-waiter-action variant={t.reservation ? 'outline' : 'primary'} className="h-12 w-full text-[15px]" loading={open.isPending && !open.variables?.reservationId} onClick={() => open.mutate({ guests: guestsPick })}>
                  {t.reservation ? 'Mở bàn cho khách khác' : 'Mở bàn'}
                </Button>
              </div>
            )}
          </>
        ) : (
          <>
            {unconfirmed.length ? (
              <div className="rounded-[8px] border-2 border-[var(--pink)] bg-[var(--pink-soft)] p-3">
                <p className="flex items-center gap-1.5 text-[13.5px] font-bold text-[var(--pink-text)]"><ClipboardCheck size={15} aria-hidden /> Khách vừa gọi {unconfirmed.length} món — chờ bạn xác nhận</p>
                <ul className="mt-1.5 space-y-0.5 text-[13.5px]">
                  {unconfirmed.map((i) => <li key={i.id}><b className="tabular-nums">{i.qty}×</b> {i.name}{i.note ? <span className="text-[var(--text-secondary)]"> · {i.note}</span> : null}</li>)}
                </ul>
                <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
                  <Button data-waiter-action leadingIcon={<Check size={15} aria-hidden />} loading={confirm.isPending} onClick={() => confirm.mutate()}>Xác nhận, chuyển bếp</Button>
                  <Button variant="outline" onClick={() => navigate(`/phuc-vu?order=${orderId}`)}>Bỏ bớt món…</Button>
                </div>
              </div>
            ) : null}
            {payment ? <p className="rounded-[8px] bg-[var(--warning-soft)] p-3 text-[13.5px] text-[var(--marigold-text)]">Khách đã yêu cầu thanh toán — thu ngân đang xử lý hóa đơn.</p> : null}
            {ready.length ? (
              <p className="flex items-center gap-2 rounded-[8px] border border-[var(--success)] bg-[var(--success-soft)] p-3 text-[13.5px] font-semibold text-[var(--success)]">
                <ChefHat size={16} className="shrink-0" aria-hidden />{ready.length} món bếp đã xong — ra bếp lấy món (bếp bấm “Đã mang đi”)
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-[8px] bg-[var(--bg-subtle)] p-2.5">
                <p className="text-[12.5px] text-[var(--text-muted)]">Giờ vào</p>
                <p className="text-[16px] font-bold tabular-nums">{hhmm(t.order.openedAt)} <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">· {elapsed(t.order.openedAt)}</span></p>
              </div>
              <div className="rounded-[8px] bg-[var(--bg-subtle)] p-2.5">
                <p className="text-[12.5px] text-[var(--text-muted)]">Tạm tính</p>
                <p className="text-[16px] font-bold tabular-nums text-[var(--accent)]">{formatCurrency(o?.subtotal ?? t.order.subtotal)}</p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[13px] font-semibold">
                Món ({activeItems.length})
                {t.order.lateCount ? <span className="ml-2 font-bold text-[var(--danger-text)]">{t.order.lateCount} món chờ bếp quá {floor.lateMinutes} phút</span> : null}
              </p>
              {!o ? <Skeleton className="h-20" /> : activeItems.length === 0 ? (
                <p className="rounded-[8px] bg-[var(--bg-subtle)] p-3 text-[13px] text-[var(--text-secondary)]">Khách chưa gọi món. Khách quét mã QR trên bàn, hoặc bấm “Gọi món cho khách” để gọi giúp.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)] rounded-[8px] border border-[var(--border)]">
                  {activeItems.map((i) => (
                    <li key={i.id} className="flex items-center gap-2 px-3 py-2 text-[13.5px]">
                      <span className="min-w-0 flex-1"><b className="tabular-nums">{i.qty}×</b> {i.name}{i.note ? <span className="text-[var(--text-secondary)]"> · {i.note}</span> : null}</span>
                      <span className={cn('shrink-0 rounded-[4px] px-2 py-0.5 text-[12px] font-semibold', ITEM_TONE[i.status])}>{ITEM_LABEL[i.status]}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Số khách: gọn một dòng, bấm "Đổi" mới hiện các số (tránh chạm nhầm khi đang bưng đồ — mỗi lần chọn là lưu ngay). */}
            <div className="rounded-[8px] border border-[var(--border)] p-2.5">
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 text-[13.5px]">
                  <span className="font-semibold">Số khách:</span>{' '}
                  {g ? <><b className="tabular-nums">{g}</b> / {t.seats} ghế{g > t.seats ? <span className="text-[var(--marigold-text)]"> — nhiều hơn số ghế</span> : null}</> : guestShown ? `theo phiếu đặt ${guestShown}` : <span className="text-[var(--text-muted)]">chưa nhập</span>}
                </p>
                {o?.status === 'open' ? (
                  <button type="button" aria-expanded={editGuests} onClick={() => setEditGuests((v) => !v)} className="shrink-0 rounded-[6px] border border-[var(--border-strong)] px-3 text-[13px] font-semibold text-[var(--accent)]">{editGuests ? 'Xong' : 'Đổi'}</button>
                ) : null}
              </div>
              {editGuests ? (
                <div className="mt-2 grid grid-cols-6 gap-1.5">
                  {Array.from({ length: Math.max(6, Math.min(12, t.seats)) }, (_, i) => i + 1).map((n) => (
                    <button data-waiter-action key={n} type="button" disabled={guests.isPending} onClick={() => guests.mutate(n === g ? null : n)} aria-pressed={n === g} className={cn('rounded-[6px] text-[15px] font-bold tabular-nums disabled:opacity-50', n === g ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]')}>{n}</button>
                  ))}
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>

      {t.order && o && o.status === 'open' ? (
        <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button data-waiter-action className="col-span-2 h-12 text-[15px]" leadingIcon={<ShoppingBag size={17} aria-hidden />} disabled={o.locked} onClick={() => navigate(`/phuc-vu/goi-mon/${t.id}`)}>
            {o.locked ? 'Đang chờ thanh toán — không gọi thêm' : 'Gọi món cho khách'}
          </Button>
          <Button data-waiter-action variant="outline" leadingIcon={<ArrowRightLeft size={15} aria-hidden />} onClick={() => setMoveOpen('move')}>Chuyển bàn</Button>
          <Button data-waiter-action variant="outline" leadingIcon={<Merge size={15} aria-hidden />} disabled={o.locked} onClick={() => setMoveOpen('merge')}>Ghép bàn</Button>
          {activeItems.length === 0 && !o.locked ? (
            <Button data-waiter-action variant="ghost" className="col-span-2" leadingIcon={<X size={15} aria-hidden />} loading={close.isPending} onClick={() => close.mutate(o.id)}>Đóng bàn (khách chưa gọi món)</Button>
          ) : null}
        </div>
      ) : null}

      {o ? (
        <MoveTableDialog
          open={moveOpen !== null}
          mode={moveOpen ?? 'move'}
          order={o}
          loadTargets={moveOpen === 'merge' ? waiterMergeTargets : waiterMoveTargets}
          submit={guard(moveOpen === 'merge' ? waiterMerge : waiterMove)}
          targetsKey={['phuc-vu', moveOpen === 'merge' ? 'merge-targets' : 'move-targets']}
          onClose={() => setMoveOpen(null)}
          onDone={(x) => { apply(x); onClose(); }}
        />
      ) : null}
    </div>
  );
}
