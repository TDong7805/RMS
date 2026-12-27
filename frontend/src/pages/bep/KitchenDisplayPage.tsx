import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, ChefHat, CircleCheckBig, Ellipsis, HandPlatter, Keyboard, ListChecks, MessageSquareText, Play, Plus, RotateCcw, Search, Timer, Trash2, Volume2, Wifi, WifiOff, X } from 'lucide-react';
import {
  completeItems,
  getKitchenOrder,
  getKitchenQueue,
  getSoldOutDishes,
  KITCHEN_STREAM,
  kitchenCancelItem,
  setDishSoldOut,
  startItems,
  kitchenServeItems, kitchenUnserveItems,
  undoItem,
} from '@/api/ordering';
import { beep, beepCancel, unlockAudio, useLiveEvents } from '@/features/ordering/live';
import { KitchenBrand, KitchenLogoutDialog, KitchenMenu, KitchenMenuButton, kBtnGhost, kIconBtn, kInput } from '@/features/ordering/KitchenShell';
import {
  DEFAULT_KDS_SETTINGS,
  KDS_COLORS,
  MAX_THRESHOLDS,
  TEXT_SIZES,
  isOverdue,
  thresholdFor,
  waitLabel,
  useKdsSettings,
  type KdsColor,
  type KdsSettings,
  type KdsTextSize,
  type KdsThreshold,
} from '@/features/ordering/kdsSettings';
import '@/features/ordering/kds-theme.css';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import type { KitchenCancelReason, KitchenItem, KitchenQueue } from '@/types';

type View = 'table' | 'dish';
type Lane = 'pending' | 'cooking';
type MobileCol = Lane | 'ready';

const KEYS = { queue: ['bep', 'queue'] as const, dishes: ['bep', 'dishes'] as const };

const minutesSince = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
const clock = (d: Date) => d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const hhmm = (iso: string | null) => (iso ? clock(new Date(iso)) : '');
const CANCEL_BY: Record<string, string> = { customer: 'Khách hủy', cashier: 'Thu ngân hủy' };
/** Món đã xong quá số phút này mà chưa mang đi → báo đỏ (món đang nguội). */
const PASS_LATE_MIN = 5;

function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/* ---------------------------------------------------------------- Nhóm món: mỗi bàn một thẻ trong từng cột, trong thẻ chia theo đợt gọi */

interface Batch {
  batchNo: number;
  createdAt: string;
  items: KitchenItem[];
  /** Món khách / thu ngân vừa hủy trong đợt này (nhãn Đã hủy). */
  changed: KitchenItem[];
}

interface TableTicket {
  /** Khóa thẻ: cột + đơn (một bàn có thể nằm ở cả hai cột khi khách gọi thêm). */
  key: string;
  lane: Lane;
  orderId: string;
  first: KitchenItem;
  /** Đợt cũ ở trên (bếp làm món chờ lâu trước). */
  batches: Batch[];
  active: KitchenItem[];
  oldest: string;
}

function groupByTable(lane: Lane, items: KitchenItem[], changed: KitchenItem[]): TableTicket[] {
  const orders = new Map<string, Map<number, Batch>>();
  const firsts = new Map<string, KitchenItem>();
  const batchOf = (i: KitchenItem) => {
    const byBatch = orders.get(i.orderId) ?? new Map<number, Batch>();
    orders.set(i.orderId, byBatch);
    const b = byBatch.get(i.batchNo) ?? { batchNo: i.batchNo, createdAt: i.createdAt, items: [], changed: [] };
    byBatch.set(i.batchNo, b);
    if (i.createdAt < b.createdAt) b.createdAt = i.createdAt;
    return b;
  };
  items.forEach((i) => {
    if (!firsts.has(i.orderId)) firsts.set(i.orderId, i);
    batchOf(i).items.push(i);
  });
  // Món vừa hủy chỉ hiện trên thẻ của bàn còn món (bàn hết món thì không giữ thẻ lại).
  changed.filter((i) => orders.has(i.orderId)).forEach((i) => batchOf(i).changed.push(i));
  return [...orders.entries()]
    .map(([orderId, byBatch]) => {
      const batches = [...byBatch.values()].sort((a, b) => a.batchNo - b.batchNo);
      const active = batches.flatMap((b) => b.items);
      const oldest = active.reduce((m, i) => (i.createdAt < m ? i.createdAt : m), active[0].createdAt);
      return { key: `${lane}:${orderId}`, lane, orderId, first: firsts.get(orderId)!, batches, active, oldest };
    })
    .sort((a, b) => a.oldest.localeCompare(b.oldest));
}

/**
 * Màn hình bếp (UC-BEP-01..05) — kiểu màn hình hiển thị trong bếp (KDS), 3 cột theo trạng thái:
 * Mới gọi (nút Bắt đầu) · Đang làm (✓ từng món, nút Xong cả bàn) · Chờ mang ra (nút Đã mang đi).
 * Đồng hồ chờ đổi màu theo mốc tự chỉnh, lọc danh mục, dải Tổng hợp món dưới đáy, phím tắt, cài đặt riêng từng máy.
 * Chốt lần 2 Bếp 11/12/2026 (mẫu .impeccable/mocks/bep/ba-cot.html).
 */
export default function KitchenDisplayPage() {
  const qc = useQueryClient();
  const { data: user } = useAuth();
  const now = useNow();
  const [settings, setSettings] = useKdsSettings();
  const [started, setStarted] = useState(() => sessionStorage.getItem('rms-kds-started') === '1');
  const [view, setView] = useState<View>('table');
  const [catTab, setCatTab] = useState('');
  const wide = useWide();
  const [mobileCol, setMobileCol] = useState<MobileCol>('pending');
  const [panel, setPanel] = useState<'menu' | 'soldOut' | 'settings' | null>(null);
  const [summary, setSummary] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [detailOrder, setDetailOrder] = useState<string | null>(null);
  const [moreTicket, setMoreTicket] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<KitchenItem | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  /** Số phím tắt trên thẻ chỉ hiện khi máy có bấm bàn phím (màn cảm ứng không thấy số). */
  const [keyboardUsed, setKeyboardUsed] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const seenChanged = useRef<Set<string> | null>(null);

  const queue = useQuery({ queryKey: KEYS.queue, queryFn: getKitchenQueue, refetchInterval: 10_000 });
  const { connected } = useLiveEvents(KITCHEN_STREAM, [KEYS.queue, KEYS.dishes]);
  const station = settings.stationCategories;
  const inStation = (i: KitchenItem) => station.length === 0 || station.includes(i.categoryId);

  // Món mới (chưa thấy lần trước) → nháy vài giây + âm báo. Món khách / thu ngân vừa hủy → âm báo riêng + thông báo.
  useEffect(() => {
    const data = queue.data;
    if (!data) return;
    const ids = new Set(data.items.map((i) => i.id));
    if (seen.current) {
      const fresh = data.items.filter((i) => i.status === 'pending' && !seen.current!.has(i.id) && inStation(i)).map((i) => i.id);
      if (fresh.length) {
        beep(2);
        setFlash((prev) => new Set([...prev, ...fresh]));
        setTimeout(() => setFlash((prev) => new Set([...prev].filter((id) => !fresh.includes(id)))), 6000);
      }
    }
    seen.current = ids;
    const changedIds = new Set(data.changed.map((i) => i.id));
    if (seenChanged.current) {
      const fresh = data.changed.filter((i) => !seenChanged.current!.has(i.id) && inStation(i));
      if (fresh.length) {
        beepCancel();
        fresh.forEach((i) => toast.warning(`Bàn ${i.tableCode}: ${CANCEL_BY[i.cancelSource ?? ''] ?? 'Đã hủy'} ${i.qty}× ${i.dishName}`));
      }
    }
    seenChanged.current = changedIds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue.data]);

  const setQueue = (q: KitchenQueue) => qc.setQueryData(KEYS.queue, q);
  const onError = (e: unknown) => {
    toast.error(e instanceof Error ? e.message : 'Thao tác không thành công');
    void qc.invalidateQueries({ queryKey: KEYS.queue });
  };
  const start = useMutation({ mutationFn: startItems, onSuccess: setQueue, onError });
  const complete = useMutation({ mutationFn: completeItems, onSuccess: setQueue, onError });
  const busy = start.isPending || complete.isPending;

  const all = useMemo(() => queue.data?.items ?? [], [queue.data]);
  const stationItems = all.filter(inStation);
  const items = stationItems.filter((i) => !catTab || i.categoryId === catTab);
  const pendingItems = items.filter((i) => i.status === 'pending');
  const cookingItems = items.filter((i) => i.status === 'cooking');
  const changed = (queue.data?.changed ?? []).filter((i) => inStation(i) && (!catTab || i.categoryId === catTab));
  const pendingOrders = new Set(pendingItems.map((i) => i.orderId));
  const freshTickets = groupByTable('pending', pendingItems, changed);
  const cookTickets = groupByTable('cooking', cookingItems, changed.filter((i) => !pendingOrders.has(i.orderId)));
  const cookingOrders = new Set(cookingItems.map((i) => i.orderId));
  const tickets = view === 'table' ? [...freshTickets, ...cookTickets] : [];
  const moreOf = moreTicket ? tickets.find((t) => t.key === moreTicket) ?? null : null;

  const categoryTabs = useMemo(() => {
    const counts = new Map<string, number>();
    stationItems.forEach((i) => counts.set(i.categoryId, (counts.get(i.categoryId) ?? 0) + i.qty));
    return (queue.data?.categories ?? []).filter((c) => (station.length === 0 || station.includes(c.id)) && (counts.get(c.id) || c.id === catTab))
      .map((c) => ({ ...c, count: counts.get(c.id) ?? 0 }));
  }, [stationItems, queue.data, station, catTab]);
  const stationNames = (queue.data?.categories ?? []).filter((c) => station.includes(c.id)).map((c) => c.name);

  const startTicket = (t: TableTicket) => {
    const ids = t.active.filter((i) => i.status === 'pending').map((i) => i.id);
    if (ids.length) start.mutate(ids);
  };
  const completeTicket = (t: TableTicket) => complete.mutate(t.active.map((i) => i.id));
  /** Phím Enter / nút lớn: Mới gọi → Bắt đầu, Đang làm → Xong. */
  const mainAction = (t: TableTicket) => (t.lane === 'pending' ? startTicket(t) : completeTicket(t));

  // Phím tắt (bàn phím rời): số 1–9, 0 = thẻ thứ 10 (đếm cột Mới gọi trước, rồi Đang làm); ← → chuyển thẻ; Space = bắt đầu; Enter = xong; Esc = bỏ chọn.
  const keyState = useRef({ tickets, selected, startTicket, mainAction });
  keyState.current = { tickets, selected, startTicket, mainAction };
  const blocked = !started || panel !== null || confirmLogout || summary || detailOrder !== null || moreTicket !== null || cancelTarget !== null || view !== 'table';
  useEffect(() => {
    if (blocked) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const { tickets: list, selected: sel } = keyState.current;
      const idx = list.findIndex((t) => t.key === sel);
      if (/^[0-9]$/.test(e.key)) {
        setKeyboardUsed(true);
        const n = e.key === '0' ? 9 : Number(e.key) - 1;
        if (list[n]) setSelected(list[n].key);
        e.preventDefault();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        setKeyboardUsed(true);
        if (!list.length) return;
        const next = idx < 0 ? 0 : (idx + (e.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length;
        setSelected(list[next].key);
        e.preventDefault();
      } else if (e.key === 'Escape') {
        setSelected(null);
      } else if ((e.key === ' ' || e.key === 'Enter') && idx >= 0) {
        e.preventDefault();
        const t = list[idx];
        if (e.key === ' ') keyState.current.startTicket(t);
        else keyState.current.mainAction(t);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [blocked]);

  // Thẻ đang chọn không còn (đã chuyển cột / xong hết) → bỏ chọn.
  const ticketKeys = tickets.map((t) => t.key).join('|');
  useEffect(() => {
    if (selected && !ticketKeys.split('|').includes(selected)) setSelected(null);
  }, [ticketKeys, selected]);

  const begin = () => {
    unlockAudio();
    beep(1);
    sessionStorage.setItem('rms-kds-started', '1');
    setStarted(true);
  };

  const qtyOf = (list: KitchenItem[]) => list.reduce((s, i) => s + i.qty, 0);
  const readyItems = (queue.data?.recent ?? []).filter(inStation);
  const readyShown = readyItems.filter((i) => !catTab || i.categoryId === catTab);
  const avg = queue.data?.avgMinutesToday;
  const zoom = TEXT_SIZES[settings.textSize].zoom;
  const boardStyle: CSSProperties = { zoom };
  const indexOf = (t: TableTicket) => tickets.findIndex((x) => x.key === t.key);

  const ticketCard = (t: TableTicket) => (
    <TableCard
      key={t.key}
      ticket={t}
      index={indexOf(t)}
      showKey={keyboardUsed}
      now={now}
      thresholds={settings.thresholds}
      flash={flash}
      selected={selected === t.key}
      busy={busy}
      alsoInOther={t.lane === 'pending' ? cookingOrders.has(t.orderId) : pendingOrders.has(t.orderId)}
      onSelect={() => setSelected(selected === t.key ? null : t.key)}
      onTable={() => setDetailOrder(t.orderId)}
      onMain={() => mainAction(t)}
      onDone={(ids) => complete.mutate(ids)}
      onMore={() => setMoreTicket(t.key)}
    />
  );

  const laneBody = (lane: Lane) => {
    if (queue.isError && !queue.data) {
      return (
        <div className="grid place-items-center py-10 text-center text-[16px] text-[var(--k-muted)]">
          <div>Không tải được dữ liệu<br /><button type="button" onClick={() => void queue.refetch()} className={cn(kBtnGhost, 'mt-3')}>Tải lại</button></div>
        </div>
      );
    }
    if (!queue.data) return <p className="py-10 text-center text-[var(--k-muted)]">Đang tải…</p>;
    const list = lane === 'pending' ? pendingItems : cookingItems;
    if (list.length === 0) {
      return (
        <div className="grid place-items-center py-12 text-center text-[var(--k-muted)]">
          <div>
            <ChefHat size={44} strokeWidth={1.3} className="mx-auto" aria-hidden />
            <p className="mt-2 text-[16px] font-semibold">
              {catTab || station.length ? (lane === 'pending' ? 'Không có món mới trong mục đang lọc' : 'Không có món đang làm trong mục đang lọc') : lane === 'pending' ? 'Chưa có món mới gọi' : 'Chưa có món đang làm'}
            </p>
          </div>
        </div>
      );
    }
    if (view === 'dish') return <DishLane lane={lane} items={list} now={now} thresholds={settings.thresholds} busy={busy} onMain={(ids) => (lane === 'pending' ? start.mutate(ids) : complete.mutate(ids))} />;
    return <div className="grid items-start gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(290px,1fr))]">{(lane === 'pending' ? freshTickets : cookTickets).map(ticketCard)}</div>;
  };

  const columns: { id: MobileCol; title: string; count: number; dot: string; hint?: string }[] = [
    { id: 'pending', title: 'Mới gọi', count: qtyOf(pendingItems), dot: 'var(--k-new)', hint: 'chờ lâu nhất lên đầu' },
    { id: 'cooking', title: 'Đang làm', count: qtyOf(cookingItems), dot: 'var(--k-cook)', hint: view === 'table' ? 'bấm ✓ từng món' : undefined },
    { id: 'ready', title: 'Chờ mang ra', count: qtyOf(readyShown), dot: 'var(--k-done)' },
  ];

  return (
    <div className="kds flex h-dvh flex-col" data-kds-mode={settings.mode}>
      {/* Thanh chàm trên cùng: ☰ · lọc danh mục · Theo bàn / Theo món · kết nối · đồng hồ */}
      <header className="flex min-h-16 shrink-0 items-center gap-3 bg-[var(--k-bar)] px-3 py-2 text-[var(--k-on-bar)] shadow-[inset_0_-2px_0_#e2582b]">
        <KitchenMenuButton onClick={() => setPanel('menu')} />
        <KitchenBrand onBar />
        {station.length ? (
          <button type="button" onClick={() => setPanel('settings')} className="min-h-11 shrink-0 rounded-lg border border-dashed border-[var(--k-bar-fill-2)] px-3 text-[14px] text-[var(--k-on-bar-muted)]" title="Danh mục màn hình này phụ trách (đổi trong Cài đặt)">
            Trạm: <b className="text-[var(--k-on-bar)]">{stationNames.join(', ') || '—'}</b>
          </button>
        ) : null}
        <div className="no-scrollbar kds-fade-end ml-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto" role="tablist" aria-label="Lọc danh mục">
          <CatTab active={!catTab} onClick={() => setCatTab('')} label={station.length ? 'Cả trạm' : 'Mọi danh mục'} count={stationItems.reduce((n, i) => n + i.qty, 0)} />
          {categoryTabs.map((c) => <CatTab key={c.id} active={catTab === c.id} onClick={() => setCatTab(catTab === c.id ? '' : c.id)} label={c.name} count={c.count} />)}
        </div>
        <div className="inline-flex shrink-0 rounded-lg bg-[var(--k-bar-fill)] p-0.5 text-[15px] font-semibold" role="group" aria-label="Cách xem">
          <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')} className={cn('min-h-11 rounded-md px-3.5', view === 'table' ? 'bg-white text-[var(--k-brand)]' : 'text-[var(--k-on-bar-muted)]')}>Theo bàn</button>
          <button type="button" aria-pressed={view === 'dish'} onClick={() => setView('dish')} className={cn('min-h-11 rounded-md px-3.5', view === 'dish' ? 'bg-white text-[var(--k-brand)]' : 'text-[var(--k-on-bar-muted)]')}>Theo món</button>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden text-right text-[12.5px] leading-tight text-[var(--k-on-bar-muted)] xl:block" title="Thời gian trung bình từ lúc khách gọi đến lúc bếp bấm xong, tính các món đã xong hôm nay">
            <Timer size={13} className="mr-1 inline align-[-2px]" aria-hidden />TB hôm nay<br />
            <b className="text-[16px] text-[var(--k-on-bar)]">{avg == null ? '—' : `${avg.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} phút`}</b>
          </span>
          <span className={cn('grid h-10 w-10 place-items-center rounded-lg', !connected && 'bg-[var(--k-danger)] text-[var(--k-danger-contrast)]')} title={connected ? 'Đang nhận món trực tiếp' : 'Mất kết nối – đang thử lại'} aria-label={connected ? 'Đang nhận món trực tiếp' : 'Mất kết nối'} role="img">
            {connected ? <Wifi size={20} aria-hidden /> : <WifiOff size={20} aria-hidden />}
          </span>
          <span className="text-[24px] font-extrabold tabular-nums">{clock(new Date(now))}</span>
        </div>
      </header>

      {/* #24: mất mạng mà đã có dữ liệu → giữ bảng món cũ, báo rõ bằng dải đỏ thay vì làm trắng bảng. */}
      {queue.data && (queue.isError || !connected) ? (
        <div role="status" className="flex shrink-0 items-center gap-3 bg-[var(--k-danger-soft)] px-4 py-2.5 text-[16px] font-semibold text-[var(--k-danger)]">
          <WifiOff size={22} aria-hidden />
          <span className="min-w-0 flex-1">
            Mất kết nối — đang hiện món lúc {new Date(queue.dataUpdatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}, món mới có thể chưa hiện. Đang thử lại…
          </span>
          <button type="button" onClick={() => void queue.refetch()} className={kBtnGhost}>Tải lại</button>
        </div>
      ) : null}

      {/* Màn hẹp (dưới 1024px): chọn một cột để xem */}
      {!wide ? (
        <div className="flex shrink-0 gap-1 border-b border-[var(--k-line)] bg-[var(--k-surface)] p-2" role="tablist" aria-label="Chọn cột">
          {columns.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={mobileCol === c.id} onClick={() => setMobileCol(c.id)} className={cn('inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-2 text-[15px] font-semibold', mobileCol === c.id ? 'bg-[var(--k-invert-bg)] text-[var(--k-invert-text)]' : 'text-[var(--k-muted)]')}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.dot }} aria-hidden />{c.title}<b className="tabular-nums">{c.count}</b>
            </button>
          ))}
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_300px]" style={boardStyle}>
        {columns.map((c) => (wide || mobileCol === c.id ? (
          <section key={c.id} aria-label={c.title} className="flex min-h-0 flex-col rounded-lg border border-[var(--k-line)] bg-[var(--k-column)]">
            {wide ? (
              <div className="flex shrink-0 items-center gap-2.5 px-3 py-2.5">
                <span className="h-3 w-3 rounded-full" style={{ background: c.dot }} aria-hidden />
                <h2 className="text-[18px] font-extrabold text-[var(--k-text)]">{c.title}</h2>
                <span className="text-[18px] font-extrabold tabular-nums">{c.count}</span>
                {c.hint ? <span className="ml-auto text-[13px] text-[var(--k-muted)]">{c.hint}</span> : null}
              </div>
            ) : null}
            <div className={cn('min-h-0 flex-1 overflow-y-auto px-2.5 pb-2.5', !wide && 'pt-2.5')}>
              {c.id === 'ready' ? <ReadyList recent={readyShown} now={now} onDone={setQueue} onError={onError} /> : laneBody(c.id)}
            </div>
          </section>
        ) : null))}
      </div>

      <SummaryStrip items={items} onOpen={() => setSummary(true)} />

      {!started ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[var(--k-bg)]">
          <div className="text-center">
            <span className="mx-auto grid h-20 w-20 place-items-center rounded-lg bg-[var(--k-brand)] text-[var(--k-on-brand)]"><ChefHat size={46} strokeWidth={1.5} aria-hidden /></span>
            <p className="rm-display mt-5 text-[40px]">Màn hình bếp</p>
            <p className="mt-1 text-[15px] text-[var(--k-muted)]">Bấm để bắt đầu và bật âm báo khi có món mới.</p>
            <button type="button" onClick={begin} className="mt-6 inline-flex min-h-14 items-center gap-2 rounded-lg bg-[var(--k-brand-strong)] px-8 text-[20px] font-bold text-[var(--k-on-brand)]"><Volume2 size={22} aria-hidden />Bắt đầu</button>
          </div>
        </div>
      ) : null}

      {panel === 'menu' ? (
        <KitchenMenu
          userName={user?.fullName ?? ''}
          soldOutCount={queue.data?.soldOutCount ?? 0}
          onClose={() => setPanel(null)}
          onSoldOut={() => setPanel('soldOut')}
          onSettings={() => setPanel('settings')}
          onLogout={() => { setPanel(null); setConfirmLogout(true); }}
        />
      ) : null}
      {panel === 'soldOut' ? <SoldOutPanel onClose={() => setPanel(null)} /> : null}
      {summary ? (
        <Panel title="Tổng hợp món" onClose={() => setSummary(false)}>
          <SummaryList active={items} ready={readyShown} />
        </Panel>
      ) : null}
      {moreOf ? (
        <TicketPanel
          ticket={moreOf}
          onClose={() => setMoreTicket(null)}
          onDetail={() => { setMoreTicket(null); setDetailOrder(moreOf.orderId); }}
          onStart={(ids) => start.mutate(ids)}
          onComplete={(ids) => complete.mutate(ids)}
          onCancel={(i) => { setMoreTicket(null); setCancelTarget(i); }}
        />
      ) : null}
      {panel === 'settings' ? <SettingsPanel settings={settings} categories={queue.data?.categories ?? []} onChange={setSettings} onClose={() => setPanel(null)} /> : null}
      {detailOrder ? <OrderPanel orderId={detailOrder} onClose={() => setDetailOrder(null)} /> : null}
      {cancelTarget ? <CancelDialog item={cancelTarget} onClose={() => setCancelTarget(null)} onDone={setQueue} /> : null}
      {confirmLogout ? <KitchenLogoutDialog onClose={() => setConfirmLogout(false)} /> : null}
    </div>
  );
}

function CatTab({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn('inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3.5 text-[15px] font-semibold', active ? 'bg-white text-[var(--k-brand)]' : 'bg-[var(--k-bar-fill)] text-[var(--k-on-bar-muted)] hover:bg-[var(--k-bar-fill-2)]')}
    >
      {label}<b className={cn('tabular-nums', active ? 'text-[var(--k-brand)]' : 'text-[var(--k-on-bar)]')}>{count}</b>
    </button>
  );
}

/** Ô đồng hồ chờ: tô theo mốc màu đã vượt (chỉ chỗ này và viền thẻ nói "trễ"). */
function Clock({ minutes, thresholds, size = 'lg', quiet }: { minutes: number; thresholds: KdsThreshold[]; size?: 'lg' | 'sm'; quiet?: boolean }) {
  const t = thresholdFor(minutes, thresholds);
  /** quiet = đồng hồ phụ (từng đợt): chỉ tô màu, không ⚠ / nháy để thẻ không có hai dấu trễ. */
  const overdue = !quiet && isOverdue(minutes, thresholds);
  const style = t ? { background: KDS_COLORS[t.color].bg, color: KDS_COLORS[t.color].text } : undefined;
  return (
    <span
      className={cn('shrink-0 rounded-md font-extrabold tabular-nums', size === 'lg' ? 'px-2.5 py-0.5 text-[22px] leading-snug' : 'px-1.5 text-[14px]', !t && 'bg-[var(--k-surface-2)] text-[var(--k-muted)]', overdue && 'kds-overdue')}
      style={style}
      title={`Đã chờ ${minutes} phút${overdue ? ' — trễ rất lâu' : ''}`}
    >
      {overdue ? '⚠ ' : ''}{waitLabel(minutes)}
    </span>
  );
}

function NoteBox({ text }: { text: string }) {
  return (
    <p className="mt-1.5 flex items-start gap-1.5 rounded-md border-[1.5px] border-[var(--k-text)] px-2 py-1 text-[16px] font-bold leading-snug">
      <MessageSquareText size={16} className="mt-[3px] shrink-0" aria-hidden /><span className="min-w-0">{text}</span>
    </p>
  );
}

function ItemTags({ item: i }: { item: KitchenItem }) {
  if (!i.setName && !i.recalledAt) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {i.setName ? <span className="rounded bg-[var(--k-fill)] px-1.5 text-[12.5px] font-bold text-[var(--k-muted)]" title="Món thuộc set khách gọi">Set · {i.setName.replace(/^Set /, '')}</span> : null}
      {i.recalledAt ? <span className="inline-flex items-center gap-1 rounded bg-[var(--k-recall)] px-1.5 text-[12.5px] font-bold text-[var(--k-on-recall)]" title={`Bếp trả lại lúc ${hhmm(i.recalledAt)}`}><RotateCcw size={12} aria-hidden />Gọi lại</span> : null}
    </div>
  );
}

interface TableCardProps {
  ticket: TableTicket;
  index: number;
  showKey: boolean;
  now: number;
  thresholds: KdsThreshold[];
  flash: Set<string>;
  selected: boolean;
  busy: boolean;
  /** Bàn này còn món ở cột kia (khách gọi thêm khi đợt trước đang làm). */
  alsoInOther: boolean;
  onSelect: () => void;
  onTable: () => void;
  onMain: () => void;
  onDone: (ids: string[]) => void;
  onMore: () => void;
}

/**
 * Thẻ của một bàn trong một cột. Nút lớn luôn ở cuối thẻ: cột Mới gọi = Bắt đầu, cột Đang làm = Xong cả bàn.
 * Cột Đang làm có ô ✓ từng món để xong lẻ; việc ít dùng (bắt đầu / hủy từng món, xem đơn) nằm trong nút "…".
 */
function TableCard({ ticket, index, showKey, now, thresholds, flash, selected, busy, alsoInOther, onSelect, onTable, onMain, onDone, onMore }: TableCardProps) {
  const mins = minutesSince(ticket.oldest, now);
  const late = thresholdFor(mins, thresholds);
  const overdue = isOverdue(mins, thresholds);
  const isNew = ticket.lane === 'pending';
  /** Số phần (không phải số dòng món) — khớp số ở đầu cột và dải dưới đáy. */
  const n = ticket.active.reduce((sum, i) => sum + i.qty, 0);
  const multi = ticket.batches.length > 1;
  return (
    <article
      onClick={onSelect}
      aria-selected={selected}
      data-table={ticket.first.tableCode}
      className={cn('flex cursor-pointer flex-col overflow-hidden rounded-lg bg-[var(--k-surface)] shadow-[var(--k-shadow)]', overdue ? 'border-4' : late ? 'border-2' : 'border border-[var(--k-line-strong)]', selected && 'outline outline-[3px] outline-offset-2 outline-[color:var(--k-brand)]')}
      style={late ? { borderColor: KDS_COLORS[late.color].bg } : undefined}
    >
      <header className="flex items-start gap-2 px-3 pb-1.5 pt-2.5">
        {showKey && index >= 0 && index < 10 ? <span className="mt-1.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-[var(--k-fill-2)] text-[13px] font-bold tabular-nums" title={`Phím ${(index + 1) % 10}`}>{(index + 1) % 10}</span> : null}
        <button type="button" onClick={(e) => { e.stopPropagation(); onTable(); }} className="min-w-0 flex-1 rounded-md text-left" title="Xem chi tiết đơn">
          <p className="truncate text-[26px] font-extrabold leading-tight">{ticket.first.tableCode}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-[var(--k-muted)]">
            <span>{ticket.first.areaName} · gọi {hhmm(ticket.oldest)}</span>
            {alsoInOther ? (
              <span className={cn('rounded px-1.5 text-[12.5px] font-bold', isNew ? 'bg-[var(--k-cook-soft)] text-[var(--k-cook-text)]' : 'bg-[var(--k-new-soft)] text-[var(--k-new-text)]')}>
                {isNew ? 'Có món đang làm' : 'Có món mới gọi thêm'}
              </span>
            ) : null}
          </p>
        </button>
        <Clock minutes={mins} thresholds={thresholds} />
      </header>

      <div className="flex-1">
        {ticket.batches.map((b) => (
          <section key={b.batchNo} className={cn('border-t border-[var(--k-line)]', b.items.some((i) => flash.has(i.id)) && 'kds-flash')}>
            {multi || b.batchNo > 1 ? (
              <div className="flex items-center gap-2 bg-[var(--k-surface-2)] px-3 py-1.5 text-[13.5px] font-bold text-[var(--k-muted)]">
                <span>Đợt {b.batchNo} · {hhmm(b.createdAt)}</span>
                {b.batchNo > 1 && isNew ? <span className="rounded bg-[var(--k-new-soft)] px-1.5 text-[12.5px] text-[var(--k-new-text)]">Gọi thêm</span> : null}
                {multi && b.items.length ? <span className="ml-auto"><Clock minutes={minutesSince(b.createdAt, now)} thresholds={thresholds} size="sm" quiet /></span> : null}
              </div>
            ) : null}
            <ul>
              {b.items.map((i) => (
                <li key={i.id} className={cn('grid items-start gap-2 px-3 py-2', isNew ? 'grid-cols-[30px_1fr]' : 'grid-cols-[30px_1fr_48px]')}>
                  <span className="text-center text-[22px] font-extrabold leading-tight tabular-nums">{i.qty}</span>
                  <div className="min-w-0">
                    <p className="text-[20px] font-bold leading-snug">{i.dishName}</p>
                    <ItemTags item={i} />
                    {i.note ? <NoteBox text={i.note} /> : null}
                  </div>
                  {!isNew ? (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Xong ${i.dishName}`}
                      title="Xong món này"
                      onClick={(e) => { e.stopPropagation(); onDone([i.id]); }}
                      className="grid h-12 w-12 place-items-center rounded-lg border-2 border-[var(--k-line-strong)] text-[var(--k-muted)] hover:border-[var(--k-done)] hover:bg-[var(--k-done-soft)] hover:text-[var(--k-done-text)] disabled:opacity-50"
                    >
                      <Check size={24} strokeWidth={2.75} aria-hidden />
                    </button>
                  ) : null}
                </li>
              ))}
              {b.changed.map((i) => (
                <li key={i.id} className="grid grid-cols-[30px_1fr] items-start gap-2 bg-[var(--k-danger-soft)] px-3 py-2">
                  <span className="text-center text-[18px] font-bold text-[var(--k-danger)] line-through">{i.qty}</span>
                  <div className="min-w-0">
                    <p className="text-[17px] font-semibold text-[var(--k-danger)] line-through">{i.dishName}</p>
                    <p className="mt-0.5 text-[13.5px] font-semibold text-[var(--k-danger)]">{CANCEL_BY[i.cancelSource ?? ''] ?? 'Đã hủy'} lúc {hhmm(i.cancelledAt)} · {i.startedAt ? 'dừng làm món này' : 'không làm món này'}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="flex gap-2 px-3 pb-3 pt-2" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onMore} aria-label={`Thêm thao tác bàn ${ticket.first.tableCode}`} title={isNew ? 'Bắt đầu / hủy từng món, xem đơn' : 'Xong từng món, xem đơn'} className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-lg border border-[var(--k-line-strong)] text-[var(--k-muted)] hover:bg-[var(--k-fill)]">
          <Ellipsis size={22} aria-hidden />
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onMain}
          className={cn('inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-lg text-[18px] font-extrabold disabled:opacity-60', isNew ? 'bg-[var(--k-new)] text-[var(--k-on-new)]' : 'bg-[var(--k-done)] text-[var(--k-on-done)]')}
        >
          {isNew ? <><Play size={18} fill="currentColor" aria-hidden />Bắt đầu{n > 1 ? ` (${n})` : ''}</> : <><Check size={20} strokeWidth={3} aria-hidden />{ticket.active.length > 1 ? `Xong cả bàn (${n})` : n > 1 ? `Xong (${n})` : 'Xong'}</>}
        </button>
      </div>
    </article>
  );
}

/** Nút "…" của thẻ: từng món có nút chữ rõ ràng (Hủy · Bắt đầu · Xong) + xem chi tiết đơn. */
function TicketPanel({ ticket, onClose, onDetail, onStart, onComplete, onCancel }: {
  ticket: TableTicket;
  onClose: () => void;
  onDetail: () => void;
  onStart: (ids: string[]) => void;
  onComplete: (ids: string[]) => void;
  onCancel: (i: KitchenItem) => void;
}) {
  return (
    <Panel title={`Bàn ${ticket.first.tableCode} · ${ticket.lane === 'pending' ? 'món mới gọi' : 'món đang làm'}`} onClose={onClose}>
      <ul className="flex-1 overflow-y-auto">
        {ticket.batches.filter((b) => b.items.length).map((b) => (
          <li key={b.batchNo}>
            <p className="flex items-center gap-2 border-b border-[var(--k-line)] bg-[var(--k-surface-2)] px-4 py-1.5 text-[14px] font-bold text-[var(--k-muted)]">
              Đợt {b.batchNo} · gọi {hhmm(b.createdAt)}
              {b.batchNo > 1 && ticket.lane === 'pending' ? <span className="rounded bg-[var(--k-new-soft)] px-1.5 text-[12.5px] text-[var(--k-new-text)]">Gọi thêm</span> : null}
            </p>
            <ul className="divide-y divide-[var(--k-line)]">
        {b.items.map((i) => {
          const cooking = i.status === 'cooking';
          return (
            <li key={i.id} className="px-4 py-3">
              <div className="flex items-start gap-2">
                <span className="min-w-[28px] text-[20px] font-extrabold tabular-nums">{i.qty}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[18px] font-bold leading-snug">{i.dishName}</p>
                  <ItemTags item={i} />
                  {i.note ? <NoteBox text={i.note} /> : null}
                </div>
              </div>
              {/* #25: Hủy tách sang trái để không bấm nhầm với Xong khi tay ướt. */}
              <div className="mt-2 flex items-center gap-2 pl-9">
                {/* V41: món đang làm cũng hủy được (làm hỏng, hết nguyên liệu giữa chừng) — nguyên liệu vẫn trừ kho. */}
                <button type="button" onClick={() => onCancel(i)} className={cn(kBtnGhost, 'text-[var(--k-danger)]')}><X size={17} aria-hidden />Hủy món</button>
                <span className="flex-1" />
                {!cooking ? <button type="button" onClick={() => onStart([i.id])} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--k-new-soft)] px-3.5 text-[15px] font-bold text-[var(--k-new-text)]"><Play size={16} fill="currentColor" aria-hidden />Bắt đầu</button> : null}
                <button type="button" onClick={() => onComplete([i.id])} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--k-done-soft)] px-3.5 text-[15px] font-bold text-[var(--k-done-text)]"><Check size={17} strokeWidth={3} aria-hidden />Xong</button>
              </div>
            </li>
          );
        })}
            </ul>
          </li>
        ))}
      </ul>
      <div className="border-t border-[var(--k-line)] p-3">
        <button type="button" onClick={onDetail} className={cn(kBtnGhost, 'w-full')}>Xem chi tiết đơn của bàn</button>
      </div>
    </Panel>
  );
}

/** Gộp cùng bàn + cùng ghi chú thành một ô "T01 ×3" (ghi chú khác nhau thì để riêng). */
function byTable(items: KitchenItem[]) {
  const m = new Map<string, { key: string; tableCode: string; note: string; qty: number }>();
  items.forEach((i) => {
    const key = `${i.orderId}|${i.note}`;
    const c = m.get(key) ?? { key, tableCode: i.tableCode, note: i.note, qty: 0 };
    c.qty += i.qty;
    m.set(key, c);
  });
  return [...m.values()];
}

/** Cách xem "Theo món" trong một cột: gộp cùng món ở mọi bàn (để nấu một lần cho nhiều bàn). */
function DishLane({ lane, items, now, thresholds, busy, onMain }: { lane: Lane; items: KitchenItem[]; now: number; thresholds: KdsThreshold[]; busy: boolean; onMain: (ids: string[]) => void }) {
  const groups = [...items.reduce((m, i) => m.set(i.dishId, [...(m.get(i.dishId) ?? []), i]), new Map<string, KitchenItem[]>()).values()]
    .sort((a, b) => a[0].createdAt.localeCompare(b[0].createdAt));
  const isNew = lane === 'pending';
  return (
    <div className="grid items-start gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(290px,1fr))]">
      {groups.map((g) => {
        const mins = minutesSince(g[0].createdAt, now);
        const late = thresholdFor(mins, thresholds);
        return (
          <article key={g[0].dishId} className={cn('overflow-hidden rounded-lg bg-[var(--k-surface)] shadow-[var(--k-shadow)]', late ? 'border-2' : 'border border-[var(--k-line-strong)]')} style={late ? { borderColor: KDS_COLORS[late.color].bg } : undefined}>
            <div className="p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[20px] font-bold leading-snug">{g[0].dishName}</p>
                <span className="text-[26px] font-extrabold tabular-nums">×{g.reduce((s, i) => s + i.qty, 0)}</span>
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-[13.5px] text-[var(--k-muted)]">Chờ lâu nhất <Clock minutes={mins} thresholds={thresholds} size="sm" /></p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {byTable(g).map((c) => (
                  <span key={c.key} className="rounded-md bg-[var(--k-surface-2)] px-2 py-1 text-[15px]">
                    <b>{c.tableCode}</b> ×{c.qty}{c.note ? <b className="ml-1 inline-block rounded border border-[var(--k-text)] px-1">{c.note}</b> : null}
                  </span>
                ))}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => onMain(g.map((i) => i.id))}
                className={cn('mt-3 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg text-[17px] font-extrabold disabled:opacity-60', isNew ? 'bg-[var(--k-new)] text-[var(--k-on-new)]' : 'bg-[var(--k-done)] text-[var(--k-on-done)]')}
              >
                {isNew ? <><Play size={17} fill="currentColor" aria-hidden />Bắt đầu ({g.reduce((n, i) => n + i.qty, 0)})</> : <><Check size={19} strokeWidth={3} aria-hidden />Xong ({g.reduce((n, i) => n + i.qty, 0)})</>}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** Dải dưới đáy: "Đang chờ làm" gộp số lượng từng món (mới + đang làm), bấm để mở bảng đầy đủ. */
function SummaryStrip({ items, onOpen }: { items: KitchenItem[]; onOpen: () => void }) {
  const rows = useMemo(() => {
    const m = new Map<string, { name: string; qty: number }>();
    items.forEach((i) => {
      const r = m.get(i.dishId) ?? { name: i.dishName, qty: 0 };
      r.qty += i.qty;
      m.set(i.dishId, r);
    });
    return [...m.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name, 'vi'));
  }, [items]);
  return (
    <button type="button" onClick={onOpen} className="flex min-h-12 shrink-0 items-center gap-4 border-t border-[var(--k-line-strong)] bg-[var(--k-surface)] px-4 py-2 text-left hover:bg-[var(--k-surface-2)]" aria-label="Mở tổng hợp món">
      <span className="shrink-0 text-[14px] font-bold text-[var(--k-muted)]">Đang chờ làm</span>
      <span className="flex min-w-0 flex-1 gap-5 overflow-hidden">
        {rows.length ? rows.slice(0, 14).map((r) => (
          <span key={r.name} className="whitespace-nowrap text-[15px]"><b className="mr-1 text-[17px] font-extrabold tabular-nums">{r.qty}</b>{r.name}</span>
        )) : <span className="text-[15px] text-[var(--k-muted)]">Chưa có món nào</span>}
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-[14px] font-bold text-[var(--k-brand)]"><ListChecks size={17} aria-hidden />Xem hết</span>
    </button>
  );
}

/**
 * Bàn phím cho bảng / hộp thoại tự làm của màn bếp (audit 11/12, PCN-04): mở → con trỏ vào ô [data-autofocus],
 * Tab chỉ đi vòng trong hộp, Esc đóng, đóng xong trả con trỏ về chỗ cũ.
 */
function useDialogKeys(box: RefObject<HTMLDivElement>, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close.current(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const list = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')];
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!box.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); back?.focus?.(); };
  }, [box]);
}

function Panel({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useDialogKeys(box, onClose);
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" tabIndex={-1} aria-hidden className="absolute inset-0 cursor-default bg-[var(--k-overlay)]" onClick={onClose} />
      <div ref={box} className={cn('relative flex h-full w-full flex-col bg-[var(--k-surface)] shadow-2xl', wide ? 'max-w-[520px]' : 'max-w-[460px]')}>
        <div className="flex items-center justify-between border-b border-[var(--k-line)] px-4 py-3">
          <p className="text-[18px] font-bold">{title}</p>
          <button type="button" aria-label="Đóng" data-autofocus onClick={onClose} className={kIconBtn}><X size={20} aria-hidden /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Món đã xong đang chờ mang đi — mỗi bàn một khối (gộp các đợt), bàn chờ lâu nhất ở trên.
 * Bếp bấm **Đã mang đi** khi món rời bếp (khách thấy "Đã mang ra"); bấm xong nhầm thì **Trả lại** (trong 30 phút) — món quay lại hàng chờ với nhãn GỌI LẠI.
 */
function ReadyList({ recent, now, onDone, onError }: { recent: KitchenItem[]; now: number; onDone: (q: KitchenQueue) => void; onError: (e: unknown) => void }) {
  const [busy, setBusy] = useState(false);
  const groups = useMemo(() => {
    const m = new Map<string, KitchenItem[]>();
    recent.forEach((i) => m.set(i.orderId, [...(m.get(i.orderId) ?? []), i]));
    const first = (l: KitchenItem[]) => l.reduce((x, i) => ((i.completedAt ?? '') < x ? i.completedAt ?? '' : x), l[0].completedAt ?? '');
    return [...m.values()].sort((a, b) => first(a).localeCompare(first(b)));
  }, [recent]);
  const recall = async (i: KitchenItem) => {
    setBusy(true);
    try {
      onDone(await undoItem(i.id));
      toast.success(`Đã trả lại ${i.dishName} về hàng chờ`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  const serve = async (list: KitchenItem[]) => {
    setBusy(true);
    try {
      const ids = list.map((i) => i.id);
      onDone(await kitchenServeItems(ids));
      // Bấm nhầm: 10 giây để Hoàn tác — món quay lại cột Chờ mang ra.
      toast.success(list.length > 1 ? `${list[0].tableCode}: đã mang đi ${list.length} món` : `${list[0].tableCode}: đã mang đi ${list[0].dishName}`, {
        duration: 10_000,
        action: {
          label: 'Hoàn tác',
          onClick: () => {
            kitchenUnserveItems(ids).then((q) => {
              onDone(q);
              toast.success(`${list[0].tableCode}: đã đưa ${list.length > 1 ? `${list.length} món` : list[0].dishName} về Chờ mang ra`);
            }, onError);
          },
        },
      });
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  const canRecall = (i: KitchenItem) => !i.completedAt || now - new Date(i.completedAt).getTime() < 30 * 60_000;
  if (groups.length === 0) {
    return (
      <div className="grid place-items-center py-12 text-center text-[var(--k-muted)]">
        <div><CircleCheckBig size={40} strokeWidth={1.4} className="mx-auto" aria-hidden /><p className="mt-2 text-[15px]">Chưa có món nào chờ mang đi</p></div>
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      {groups.map((list) => {
        const oldest = list.reduce((x, i) => ((i.completedAt ?? '') < x ? i.completedAt ?? '' : x), list[0].completedAt ?? '');
        const wait = oldest ? minutesSince(oldest, now) : 0;
        return (
          <section key={list[0].orderId} data-ready={list[0].tableCode} className="overflow-hidden rounded-lg border border-[var(--k-line-strong)] bg-[var(--k-surface)] shadow-[var(--k-shadow)]">
            <header className="flex items-center gap-2 px-3 pb-1 pt-2.5">
              <p className="min-w-0 flex-1 truncate"><b className="text-[24px] font-extrabold leading-none">{list[0].tableCode}</b> <span className="text-[13px] text-[var(--k-muted)]">· {list[0].areaName}</span></p>
              <span className={cn('rounded-md px-1.5 text-[14px] font-bold tabular-nums', wait >= PASS_LATE_MIN ? 'bg-[var(--k-danger)] text-[var(--k-danger-contrast)]' : 'bg-[var(--k-surface-2)] text-[var(--k-muted)]')} title={wait >= PASS_LATE_MIN ? `Xong ${wait} phút chưa mang đi — món đang nguội` : `Đã xong ${wait} phút`}>{wait >= PASS_LATE_MIN ? '⚠ ' : ''}xong {waitLabel(wait)}</span>
            </header>
            <ul className="divide-y divide-[var(--k-line)]">
              {list.map((i) => (
                <li key={i.id} className="px-3 py-2">
                  <div className="flex items-start gap-2">
                    <span className="min-w-[24px] text-[18px] font-extrabold leading-snug tabular-nums">{i.qty}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[17px] font-bold leading-snug">{i.dishName}</p>
                      {i.note ? <NoteBox text={i.note} /> : null}
                    </div>
                  </div>
                  {/* Trả lại (bấm xong nhầm) để bên trái, mang riêng món này để bên phải — không nằm sát nhau. */}
                  {canRecall(i) || list.length > 1 ? (
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      {canRecall(i) ? (
                        <button type="button" disabled={busy} title="Bấm xong nhầm — trả về cột Đang làm" onClick={() => void recall(i)} className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[14px] font-semibold text-[var(--k-muted)] hover:bg-[var(--k-fill)] disabled:opacity-50"><RotateCcw size={16} aria-hidden />Trả lại</button>
                      ) : <span />}
                      {list.length > 1 ? (
                        <button type="button" disabled={busy} aria-label={`Mang riêng ${i.dishName}`} onClick={() => void serve([i])} className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--k-done-soft)] px-3 text-[14px] font-bold text-[var(--k-done-text)] disabled:opacity-50"><Check size={17} strokeWidth={3} aria-hidden />Mang món này</button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="p-2">
              <button type="button" disabled={busy} onClick={() => void serve(list)} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[var(--k-done)] text-[17px] font-extrabold text-[var(--k-on-done)] disabled:opacity-60">
                <HandPlatter size={19} aria-hidden />{list.length > 1 ? `Mang đi cả bàn (${list.reduce((n, i) => n + i.qty, 0)})` : 'Đã mang đi'}
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Tổng hợp món (cho người điều phối gọi "3 Ribeye, 2 lẩu"): gom số lượng từng món theo trạng thái. */
function SummaryList({ active, ready }: { active: KitchenItem[]; ready: KitchenItem[] }) {
  const rows = useMemo(() => {
    const m = new Map<string, { name: string; pending: number; cooking: number; done: number }>();
    [...active, ...ready].forEach((i) => {
      const r = m.get(i.dishId) ?? { name: i.dishName, pending: 0, cooking: 0, done: 0 };
      if (i.status === 'pending') r.pending += i.qty;
      else if (i.status === 'cooking') r.cooking += i.qty;
      else r.done += i.qty;
      m.set(i.dishId, r);
    });
    return [...m.values()].sort((a, b) => b.pending + b.cooking - (a.pending + a.cooking) || a.name.localeCompare(b.name, 'vi'));
  }, [active, ready]);
  if (rows.length === 0) return <p className="p-6 text-center text-[var(--k-muted)]">Chưa có món nào</p>;
  const cell = (n: number, color: string) => <td className="px-2 py-2 text-right last:pr-3 text-[17px] font-bold tabular-nums" style={n ? { color } : undefined}>{n || <span className="text-[var(--k-muted)]">·</span>}</td>;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <table className="w-full table-fixed text-[15px]">
        <thead className="sticky top-0 bg-[var(--k-surface-2)] text-[13px] text-[var(--k-muted)]">
          <tr><th className="px-3 py-2 text-left">Món</th><th className="w-[48px] whitespace-nowrap px-2 py-2 text-right">Mới</th><th className="w-[78px] whitespace-nowrap px-2 py-2 text-right">Đang làm</th><th className="w-[96px] whitespace-nowrap px-2 py-2 pr-3 text-right">Chờ mang ra</th></tr>
        </thead>
        <tbody className="divide-y divide-[var(--k-line)]">
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="px-3 py-2 font-semibold leading-snug">{r.name}</td>
              {cell(r.pending, 'var(--k-new-text)')}
              {cell(r.cooking, 'var(--k-cook-text)')}
              {cell(r.done, 'var(--k-done-text)')}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function useWide() {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="inline-flex flex-wrap rounded-lg bg-[var(--k-fill)] p-0.5 text-[14px] font-semibold" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cn('min-h-11 rounded-md px-3.5', value === o.value ? 'bg-[var(--k-invert-bg)] text-[var(--k-invert-text)]' : 'text-[var(--k-muted)]')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Cài đặt riêng của màn hình này (lưu trong máy): nền, cỡ chữ, mốc màu cảnh báo, trạm (danh mục phụ trách). */
function SettingsPanel({ settings, categories, onChange, onClose }: { settings: KdsSettings; categories: { id: string; name: string }[]; onChange: (p: Partial<KdsSettings>) => void; onClose: () => void }) {
  const th = settings.thresholds;
  const setTh = (next: KdsThreshold[]) => onChange({ thresholds: next });
  const usedColors = new Set(th.map((t) => t.color));
  const addTh = () => {
    const color = (Object.keys(KDS_COLORS) as KdsColor[]).find((c) => !usedColors.has(c)) ?? 'red';
    setTh([...th, { minutes: (th[th.length - 1]?.minutes ?? 0) + 10, color }]);
  };
  const toggleCat = (id: string) =>
    onChange({ stationCategories: settings.stationCategories.includes(id) ? settings.stationCategories.filter((x) => x !== id) : [...settings.stationCategories, id] });
  return (
    <Panel title="Cài đặt màn hình này" onClose={onClose} wide>
      <div className="flex-1 space-y-6 overflow-y-auto p-4 text-[14px]">
        <p className="rounded-lg bg-[var(--k-fill)] px-3 py-2 text-[13px] text-[var(--k-muted)]">Cài đặt lưu trên máy này — mỗi màn hình bếp (bếp nóng, quầy pha chế…) có thể cài khác nhau.</p>

        <Field label="Nền">
          <Segmented label="Nền" value={settings.mode} options={[{ value: 'light', label: 'Sáng' }, { value: 'dark', label: 'Tối' }]} onChange={(mode) => onChange({ mode })} />
        </Field>
        <Field label="Cỡ chữ">
          <Segmented label="Cỡ chữ" value={settings.textSize} options={(Object.keys(TEXT_SIZES) as KdsTextSize[]).map((k) => ({ value: k, label: TEXT_SIZES[k].label }))} onChange={(textSize) => onChange({ textSize })} />
        </Field>

        <Field label="Mốc màu cảnh báo" hint={`Đồng hồ chờ và viền thẻ đổi màu khi món chờ quá số phút. Tối đa ${MAX_THRESHOLDS} mốc.`}>
          <div className="space-y-2">
            {th.map((t, idx) => (
              <div key={`${idx}-${t.minutes}-${t.color}`} className="flex flex-wrap items-center gap-2">
                <span className="text-[var(--k-muted)]">Từ</span>
                <input
                  type="number"
                  min={1}
                  max={600}
                  defaultValue={t.minutes}
                  aria-label={`Mốc ${idx + 1}: số phút`}
                  onBlur={(e) => {
                    const v = Math.round(Number(e.target.value));
                    if (!Number.isFinite(v) || v < 1) { e.target.value = String(t.minutes); return; }
                    if (v !== t.minutes) setTh(th.map((x, j) => (j === idx ? { ...x, minutes: v } : x)));
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  className={cn(kInput, 'w-20 tabular-nums')}
                />
                <span className="text-[var(--k-muted)]">phút →</span>
                <div className="flex gap-1">
                  {(Object.keys(KDS_COLORS) as KdsColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={KDS_COLORS[c].label}
                      title={KDS_COLORS[c].label}
                      aria-pressed={t.color === c}
                      onClick={() => setTh(th.map((x, j) => (j === idx ? { ...x, color: c } : x)))}
                      className={cn('h-11 w-11 rounded-full border-[3px]', t.color === c ? 'border-[var(--k-text)]' : 'border-transparent')}
                      style={{ background: KDS_COLORS[c].bg }}
                    />
                  ))}
                </div>
                <button type="button" aria-label={`Xóa mốc ${idx + 1}`} onClick={() => setTh(th.filter((_, j) => j !== idx))} className="grid h-11 w-11 place-items-center rounded-lg text-[var(--k-muted)] hover:bg-[var(--k-danger-soft)] hover:text-[var(--k-danger)]"><Trash2 size={17} aria-hidden /></button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-1">
              {th.length < MAX_THRESHOLDS ? <button type="button" onClick={addTh} className={kBtnGhost}><Plus size={16} aria-hidden />Thêm mốc</button> : null}
              <button type="button" onClick={() => setTh(DEFAULT_KDS_SETTINGS.thresholds)} className="min-h-11 rounded-lg px-3 text-[var(--k-muted)] hover:bg-[var(--k-fill)]">Khôi phục mặc định (10 / 20 / 30 phút)</button>
            </div>
          </div>
        </Field>

        <Field label="Danh mục màn này phụ trách" hint="Chỉ hiện và báo âm cho món thuộc các danh mục đã chọn (ví dụ quầy pha chế chỉ chọn Đồ uống). Không chọn = tất cả.">
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => {
              const on = settings.stationCategories.includes(c.id);
              return (
                <button key={c.id} type="button" aria-pressed={on} onClick={() => toggleCat(c.id)} className={cn('inline-flex min-h-11 items-center gap-1 rounded-lg border px-3.5 font-semibold', on ? 'border-transparent bg-[var(--k-brand-strong)] text-[var(--k-on-brand)]' : 'border-[var(--k-line-strong)]')}>
                  {on ? <Check size={15} strokeWidth={3} aria-hidden /> : null}{c.name}
                </button>
              );
            })}
            {settings.stationCategories.length ? <button type="button" onClick={() => onChange({ stationCategories: [] })} className="min-h-11 rounded-lg px-3 text-[var(--k-muted)] hover:bg-[var(--k-fill)]">Bỏ chọn (tất cả)</button> : null}
          </div>
        </Field>

        <Field label="Phím tắt (bàn phím rời)">
          <ul className="space-y-1.5 text-[13.5px]">
            {[
              ['1 … 9, 0', 'Chọn thẻ theo số ở góc thẻ (số hiện khi bấm bàn phím; đếm cột Mới gọi trước rồi Đang làm; 0 = thẻ thứ 10)'],
              ['← →', 'Chuyển sang thẻ trước / sau'],
              ['Space', 'Bắt đầu các món mới của thẻ đang chọn'],
              ['Enter', 'Làm nút lớn của thẻ đang chọn (Mới gọi: Bắt đầu · Đang làm: Xong)'],
              ['Esc', 'Bỏ chọn thẻ / đóng bảng'],
            ].map(([k, d]) => (
              <li key={k} className="flex gap-3"><kbd className="min-w-[78px] rounded-md border border-[var(--k-line)] bg-[var(--k-surface-2)] px-2 py-0.5 text-center font-mono text-[13px]">{k}</kbd><span className="text-[var(--k-muted)]">{d}</span></li>
            ))}
          </ul>
          <p className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-[var(--k-muted)]"><Keyboard size={14} aria-hidden />Chỉ dùng ở cách xem “Theo bàn”.</p>
        </Field>
      </div>
    </Panel>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[14.5px] font-bold">{label}</p>
      {hint ? <p className="mb-2 text-[13px] text-[var(--k-muted)]">{hint}</p> : null}
      {children}
    </div>
  );
}

/** UC-BEP-05: món tạm hết trong ngày. */
function SoldOutPanel({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const list = useQuery({ queryKey: KEYS.dishes, queryFn: getSoldOutDishes });
  const toggle = useMutation({
    mutationFn: ({ id, soldOut }: { id: string; soldOut: boolean }) => setDishSoldOut(id, soldOut),
    onSuccess: (d) => {
      toast.success(d.soldOut ? `${d.name} đã tạm hết` : `${d.name} đã bán lại`);
      if (d.soldOut && d.pendingCount) toast.warning(`Còn ${d.pendingCount} phần ${d.name} đang chờ chế biến`);
      void qc.invalidateQueries({ queryKey: KEYS.dishes });
      void qc.invalidateQueries({ queryKey: KEYS.queue });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không lưu được'),
  });
  const rows = (list.data ?? []).filter((d) => !keyword.trim() || d.name.toLowerCase().includes(keyword.trim().toLowerCase()));
  return (
    <Panel title="Món tạm hết hôm nay" onClose={onClose}>
      <div className="px-4 py-3">
        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--k-line-strong)] bg-[var(--k-surface)] px-3 focus-within:border-[var(--k-brand)] focus-within:ring-2 focus-within:ring-[var(--k-brand)]"><Search size={17} className="text-[var(--k-muted)]" aria-hidden /><input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Tìm món…" aria-label="Tìm món" className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-[var(--k-muted)]" /></label>
        <p className="mt-2 text-[13px] text-[var(--k-muted)]">Món tạm hết không gọi được trên trang đặt món. Tự bán lại vào đầu ngày hôm sau.</p>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {rows.map((d) => (
          <div key={d.id} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-[var(--k-fill)]">
            <div className="min-w-0 flex-1">
              <p className={cn('text-[16px] font-semibold', d.soldOut && 'text-[var(--k-danger)]')}>{d.name}{d.soldOut ? <span className="ml-2 rounded bg-[var(--k-danger-soft)] px-1.5 text-[12.5px] font-bold text-[var(--k-danger)]">Tạm hết</span> : null}</p>
              <p className="text-[13px] text-[var(--k-muted)]">{d.categoryName}{d.soldOut && d.soldOutBy ? ` · ${d.soldOutBy} đánh dấu` : ''}{d.pendingCount ? ` · ${d.pendingCount} phần đang chờ` : ''}</p>
            </div>
            <button
              type="button"
              aria-label={`${d.soldOut ? 'Bán lại' : 'Báo tạm hết'} ${d.name}`}
              disabled={toggle.isPending}
              onClick={() => toggle.mutate({ id: d.id, soldOut: !d.soldOut })}
              className={cn('inline-flex min-h-11 min-w-[124px] items-center justify-center rounded-lg border px-3 text-[14px] font-bold disabled:opacity-50', d.soldOut ? 'border-[var(--k-done)] text-[var(--k-done-text)] hover:bg-[var(--k-done-soft)]' : 'border-[var(--k-danger)] text-[var(--k-danger)] hover:bg-[var(--k-danger-soft)]')}
            >
              {d.soldOut ? 'Bán lại' : 'Báo tạm hết'}
            </button>
          </div>
        ))}
      </div>
    </Panel>
  );
}

const STATUS_TEXT: Record<string, string> = { pending: 'Chờ', cooking: 'Đang làm', done: 'Đã xong', served: 'Đã mang ra', cancelled: 'Đã hủy' };

/** UC-BEP-02: chi tiết đơn của bàn (không hiện giá). */
function OrderPanel({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['bep', 'order', orderId], queryFn: () => getKitchenOrder(orderId), refetchInterval: 10_000 });
  const o = q.data;
  return (
    <Panel title={o ? `Bàn ${o.tableCode} · ${o.code}` : 'Chi tiết đơn'} onClose={onClose}>
      <div className="flex-1 overflow-y-auto p-4">
        {!o ? <p className="text-[var(--k-muted)]">Đang tải…</p> : o.status !== 'open' ? <p className="text-[var(--k-muted)]">Đơn đã đóng</p> : (
          [...new Set(o.items.map((i) => i.batchNo))].map((b) => (
            <div key={b} className="mb-4">
              <p className="mb-1 text-[14px] font-bold text-[var(--k-muted)]">Đợt {b}</p>
              {o.items.filter((i) => i.batchNo === b).map((i) => (
                <div key={i.id} className="flex items-start justify-between gap-3 border-b border-[var(--k-line)] py-2">
                  <div>
                    <p className={cn('text-[16px] font-semibold', i.status === 'cancelled' && 'text-[var(--k-muted)] line-through')}>{i.qty}× {i.name}</p>
                    {i.note ? <NoteBox text={i.note} /> : null}
                  </div>
                  <span className="shrink-0 text-[13px] text-[var(--k-muted)]">{STATUS_TEXT[i.status]}</span>
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </Panel>
  );
}

const REASONS: { key: KitchenCancelReason; label: string; cooking?: boolean }[] = [
  { key: 'out_of_stock', label: 'Hết nguyên liệu' },
  { key: 'bad_quality', label: 'Nguyên liệu không đạt' },
  { key: 'made_wrong', label: 'Làm hỏng / làm sai', cooking: true },
  { key: 'other', label: 'Khác' },
];

/**
 * UC-BEP-04: hủy món kèm lý do; có thể đánh dấu món tạm hết.
 * V41: món đang làm cũng hủy được — ghi "hủy sau khi làm", nguyên liệu đã dùng vẫn trừ kho.
 */
function CancelDialog({ item, onClose, onDone }: { item: KitchenItem; onClose: () => void; onDone: (q: KitchenQueue) => void }) {
  const cooking = item.status === 'cooking';
  const [reason, setReason] = useState<KitchenCancelReason>(cooking ? 'made_wrong' : 'out_of_stock');
  const [note, setNote] = useState('');
  const [markSoldOut, setMarkSoldOut] = useState(!cooking);
  const [error, setError] = useState('');
  const m = useMutation({
    mutationFn: () => kitchenCancelItem(item.id, reason, note, markSoldOut),
    onSuccess: (q) => {
      toast.success(`Đã hủy ${item.dishName} – ${item.tableCode}`);
      onDone(q);
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Không hủy được món'),
  });
  // PCN-04: Esc đóng hộp (trừ lúc đang gửi), Tab đi vòng trong hộp, đóng thì con trỏ về lại nút "…".
  const box = useRef<HTMLDivElement>(null);
  useDialogKeys(box, () => { if (!m.isPending) onClose(); });
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[var(--k-overlay)] p-4" role="dialog" aria-modal="true" aria-label="Hủy món">
      <div ref={box} className="w-full max-w-[440px] rounded-lg bg-[var(--k-surface)] p-5 shadow-2xl">
        <p className="text-[20px] font-bold">Hủy món?</p>
        <p className="mt-1 text-[15px] text-[var(--k-muted)]">{item.qty}× {item.dishName} – bàn {item.tableCode}. Thu ngân và khách sẽ được báo.</p>
        {cooking ? (
          <p className="mt-2 rounded-lg bg-[var(--k-danger-soft)] px-3 py-2 text-[14.5px] font-semibold text-[var(--k-danger)]">Món đang làm: nguyên liệu đã dùng vẫn trừ kho, ghi là hủy sau khi làm.</p>
        ) : null}
        <div className="mt-4 space-y-2">
          {REASONS.filter((r) => cooking || !r.cooking).map((r) => (
            <label key={r.key} className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 text-[16px]', reason === r.key ? 'border-[var(--k-brand)] bg-[var(--k-brand-soft)]' : 'border-[var(--k-line-strong)]')}>
              <input type="radio" name="reason" checked={reason === r.key} onChange={() => { setReason(r.key); setMarkSoldOut(r.key === 'out_of_stock'); setError(''); }} />
              {r.label}
            </label>
          ))}
          {reason === 'other' ? <input value={note} maxLength={200} onChange={(e) => { setNote(e.target.value); setError(''); }} placeholder="Nhập lý do" aria-label="Lý do khác" className={cn(kInput, 'w-full')} /> : null}
          <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={markSoldOut} onChange={(e) => setMarkSoldOut(e.target.checked)} />Đánh dấu món tạm hết hôm nay</label>
          {error ? <p className="text-[14px] text-[var(--k-danger)]">{error}</p> : null}
        </div>
        <div className="mt-5 flex gap-2">
          <button type="button" data-autofocus onClick={onClose} className="min-h-12 flex-1 rounded-lg bg-[var(--k-fill-2)] text-[16px] font-semibold">Đóng</button>
          <button type="button" disabled={m.isPending} onClick={() => (reason === 'other' && !note.trim() ? setError('Vui lòng nhập lý do') : m.mutate())} className="min-h-12 flex-1 rounded-lg bg-[var(--k-danger)] text-[16px] font-bold text-[var(--k-danger-contrast)] disabled:opacity-60">Hủy món</button>
        </div>
      </div>
    </div>
  );
}
