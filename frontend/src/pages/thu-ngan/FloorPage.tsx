import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRightLeft, ExternalLink, Minus, Plus, Printer, Receipt, Search, Wallet, X } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { BlockError } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { CASHIER_RES_KEY, closeTable, getCashierFloor, getCashierOrder, getCashierReservation, getCashierReservations, getInvoice, openTable, setOrderGuests, type CashierReservation } from '@/api/ordering';
import { CashierShell, CASHIER_FLOOR_KEY } from '@/features/ordering/CashierShell';
import { CreateInvoiceDialog, MoveTableDialog, PaymentDialog, printInvoice, printProvisional } from '@/features/ordering/CashierDialogs';
import { CashierReservationDialog, todayStr } from '@/features/ordering/CashierReservationDialog';
import { CashierTopStrip } from '@/features/ordering/CashierTopStrip';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/cn';
import { TableChat } from '@/features/ordering/TableChat';
import { CELL, elapsed, FloorCanvas, guestsOf, hhmm, soonReservation, ITEM_LABEL, TINT, TINT_LEGEND, tintGroup, tintLabel, tintOf, tintState, type PlanWindow, type TintGroup } from '@/features/ordering/floorParts';
import { TableCodeNote } from '@/features/ordering/TableCodeNote';
import type { CashierFloor, CashierOrderDetail, FloorTable, Invoice } from '@/types';

export const CASHIER_KEYS = { floor: CASHIER_FLOOR_KEY, order: (id: string) => ['thu-ngan', 'order', id] as const };

/* ---------------------------------------------------------------- Trang */

const VIEW_KEY = 'rms-pos-floor-view';
type Floors = CashierFloor['floors'];

/**
 * UC-TN-01: màn POS một màn hình. 10/12/2026 (hướng "Dải việc trên, sơ đồ rộng"): trên cùng là dải "Cần làm ngay" +
 * lịch đặt hôm nay trên dải giờ (CashierTopStrip); dưới là sơ đồ cả tầng rộng hết màn (bàn tô nhạt + viền + chữ trạng
 * thái), tab tầng + chú thích; chạm bàn → khung chi tiết bên phải (món, tạm tính, lập hóa đơn, thu tiền…).
 */
export default function FloorPage() {
  const floor = useQuery({ queryKey: CASHIER_KEYS.floor, queryFn: getCashierFloor, refetchInterval: 10_000 });
  const today = todayStr();
  const reservations = useQuery({ queryKey: CASHIER_RES_KEY(today), queryFn: () => getCashierReservations(today), refetchInterval: 30_000 });
  const [view, setView] = useState<string>(() => localStorage.getItem(VIEW_KEY) ?? 'auto');
  const [selected, setSelected] = useState<string | null>(null);
  const [zoomAdj, setZoomAdj] = useState(0);
  const [resDialog, setResDialog] = useState<{ r: CashierReservation | null } | null>(null);
  // Bấm thông báo "Lịch đặt bàn mới" → /thu-ngan?lich=<id>: tải lịch đó (có thể ở ngày khác) rồi mở hộp lịch đặt.
  const [params, setParams] = useSearchParams();
  const lichId = params.get('lich');
  const linked = useQuery({ queryKey: ['thu-ngan', 'reservation', lichId], queryFn: () => getCashierReservation(lichId!), enabled: Boolean(lichId), retry: false });
  useEffect(() => {
    if (!lichId || linked.isFetching) return;
    if (linked.data) setResDialog({ r: linked.data });
    else if (linked.error) toast.error(linked.error instanceof Error ? linked.error.message : 'Không mở được lịch đặt');
    setParams((p) => { p.delete('lich'); return p; }, { replace: true });
  }, [lichId, linked.isFetching, linked.data, linked.error, setParams]);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => localStorage.setItem(VIEW_KEY, view), [view]);

  // Khung sơ đồ tự đo kích thước để tính mức thu phóng vừa khít.
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 900, h: 600 });
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [floor.data, selected]);

  const f = floor.data;
  const floors: Floors = f?.floors ?? [];
  const floorOf = (t: FloorTable) => f?.areas.find((a) => a.id === t.areaId)?.floorId ?? '';
  const tablesOf = (floorId: string) => (f?.tables ?? []).filter((t) => floorOf(t) === floorId);
  const sel = f?.tables.find((t) => t.id === selected) ?? null;
  // Khung mỗi tầng chỉ gồm vùng các khu + bàn (bỏ phần phòng trống) để bàn to hơn (critique 10/12, T1).
  const winOf = (x: Floors[number]): PlanWindow => contentWindow(x, f, tablesOf(x.id));
  // Thu phóng vừa khung: một tầng; hoặc nhiều tầng xếp ngang / dọc — chọn cách cho bàn to nhất.
  const PAD = 24;
  const fitFor = (list: Floors): { fit: number; layout: 'row' | 'col' } => {
    if (list.length === 0) return { fit: 1, layout: 'row' };
    const ws = list.map(winOf);
    if (list.length === 1) return { fit: Math.min((box.w - PAD) / (ws[0].cols * CELL), (box.h - PAD) / (ws[0].rows * CELL)), layout: 'row' };
    const gap = 20, label = 34;
    const zRow = Math.min((box.w - PAD - gap * (list.length - 1)) / (ws.reduce((s, x) => s + x.cols, 0) * CELL), (box.h - PAD - label) / (Math.max(...ws.map((x) => x.rows)) * CELL));
    const zCol = Math.min((box.w - PAD) / (Math.max(...ws.map((x) => x.cols)) * CELL), (box.h - PAD - (label + gap) * list.length) / (ws.reduce((s, x) => s + x.rows, 0) * CELL));
    return zRow >= zCol ? { fit: zRow, layout: 'row' } : { fit: zCol, layout: 'col' };
  };
  // "Tự chọn": màn đủ rộng để bàn vẫn đọc rõ chữ trạng thái (≥ 60%) thì hiện mọi tầng; không thì một tầng — tầng đang có việc cần xử lý trước.
  const busiest = [...floors].sort((a, b) => {
    const s = (id: string) => { const x = floorStats(tablesOf(id)); return x.payment * 3 + x.busy; };
    return s(b.id) - s(a.id);
  })[0];
  // "Tất cả tầng" chỉ có khi mọi tầng vừa khung ở ≥ 60% (chủ dự án chốt 11/12): màn quầy 1366–1536px không vừa thì ẩn tab,
  // xem từng tầng ở cỡ to — tab tầng vẫn có số "tính tiền", bấm "Cần làm ngay" tự nhảy đúng tầng.
  const autoAll = floors.length > 1 && fitFor(floors).fit >= MIN_ZOOM;
  const shown: Floors = view === 'all' && autoAll ? floors
    : floors.some((x) => x.id === view) ? floors.filter((x) => x.id === view)
    : autoAll ? floors
    // Không vừa hết (vd. khung bàn vừa mở làm sơ đồ hẹp lại): hiện tầng của bàn đang chọn, không thì tầng nhiều việc nhất.
    : sel && floors.some((x) => x.id === floorOf(sel)) ? floors.filter((x) => x.id === floorOf(sel))
    : busiest ? [busiest] : [];
  const { fit, layout } = fitFor(shown);
  const pick = (t: FloorTable) => {
    setSelected(t.id);
    if (shown.length === 1 && floorOf(t) !== shown[0].id) setView(floorOf(t));
  };
  // Bấm thông báo "Bàn … nhờ mở bàn" → /thu-ngan?ban=<id>: chọn bàn đó (mở khung chi tiết để mở bàn / xem tin nhắn).
  const banId = params.get('ban');
  const banTable = banId ? f?.tables.find((t) => t.id === banId) : undefined;
  useEffect(() => {
    if (!banId || !f) return;
    if (banTable) pick(banTable);
    else toast.error('Không tìm thấy bàn trên sơ đồ');
    setParams((p) => { p.delete('ban'); return p; }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [banId, f]);
  // Không thu nhỏ dưới 60%: dưới mức đó bàn mất chữ trạng thái và nhỏ hơn vùng chạm 44px — sơ đồ cuộn thay vì co (T1).
  const zoom = Math.max(MIN_ZOOM, Math.min(2, +(fit + zoomAdj).toFixed(2))); // #31: phóng to tới 200%

  const counts = useMemo(() => {
    const c = Object.fromEntries(TINT_LEGEND.map((k) => [k, 0])) as Record<TintGroup, number>;
    (f?.tables ?? []).forEach((t) => { const g = tintGroup(t); if (g in c) c[g]++; });
    return c;
  }, [f]);
  const seated = (f?.tables ?? []).reduce((s, t) => s + (guestsOf(t) ?? 0), 0);
  // Bàn đang có khách nhưng chưa ghi số khách (mở qua QR) — không để "0 khách" gây hiểu nhầm (#7).
  const unknownGuests = (f?.tables ?? []).filter((t) => t.order && guestsOf(t) == null).length;

  return (
    <CashierShell fill toolbar={f ? <TableSearch tables={f.tables} onPick={pick} /> : null}>
      {floor.isError ? (
        <div className="p-6"><BlockError onRetry={() => void floor.refetch()} retrying={floor.isFetching} /></div>
      ) : !f ? (
        <div className="grid flex-1 grid-cols-4 gap-4 p-6">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
      ) : (
        <>
          <CashierTopStrip floor={f} reservations={reservations.data} onPickTable={pick} onOpenReservation={(r) => setResDialog({ r })} onAddReservation={() => setResDialog({ r: null })} />
          <div className="relative flex min-h-0 flex-1">
            {/* Sơ đồ */}
            <section className="flex min-w-0 flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2 px-4 pb-2 pt-3 xl:px-5">
                <div className="no-scrollbar flex min-w-0 gap-1.5 overflow-x-auto" role="group" aria-label="Chọn tầng">
                  {autoAll ? (
                    <FloorTab active={shown.length > 1} onClick={() => setView('all')} title="Tất cả tầng" stats={floorStats(f.tables)} />
                  ) : null}
                  {floors.map((x) => (
                    <FloorTab key={x.id} active={shown.length === 1 && shown[0].id === x.id} onClick={() => setView(x.id)} title={x.name} stats={floorStats(tablesOf(x.id))} />
                  ))}
                </div>
                <span className="flex-1" />
                <ul aria-label="Chú thích màu bàn" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                  <li className="font-semibold text-[var(--text-primary)]">Số bàn:</li>
                  {TINT_LEGEND.filter((k) => counts[k] || ['free', 'seated', 'reserved'].includes(k)).map((k) => (
                    <li key={k} className="inline-flex shrink-0 items-center gap-1.5">
                      <span aria-hidden className="h-3 w-3 rounded-[3px]" style={{ background: TINT[k].bg, border: `2px ${TINT[k].dashed ? 'dashed' : 'solid'} ${TINT[k].border}` }} />
                      {k === 'reserved' ? 'Đang giữ bàn' : TINT[k].label} <b className="font-mono text-[var(--text-primary)]">{counts[k]}</b>
                    </li>
                  ))}
                  <li className="inline-flex shrink-0 items-center gap-1.5 border-l border-[var(--border)] pl-3" title="Tổng số khách đang ngồi (theo số khách đã nhập / phiếu đặt bàn)">
                    <b className="font-mono text-[var(--text-primary)]">{seated === 0 && unknownGuests > 0 ? '?' : seated}</b> khách đang ngồi
                    {unknownGuests > 0 ? <span className="text-[var(--text-muted)]">· {unknownGuests} bàn chưa ghi số khách</span> : null}
                  </li>
                </ul>
              </div>
              <div className="relative min-h-0 flex-1">
                <div className={cn('absolute bottom-4 right-4 z-10 flex items-center gap-0.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-0.5 shadow-[var(--shadow-soft)] xl:right-5', sel && 'max-xl:right-[396px]')}>
                  <button type="button" aria-label="Thu nhỏ" disabled={zoom <= MIN_ZOOM} onClick={() => setZoomAdj((z) => +(Math.max(MIN_ZOOM - fit, z - 0.1)).toFixed(2))} className="grid h-11 w-11 place-items-center rounded-[5px] hover:bg-[var(--bg-hover)] disabled:opacity-40"><Minus size={16} /></button>
                  <button type="button" onClick={() => setZoomAdj(0)} className="h-11 min-w-16 rounded-[5px] px-1.5 text-center font-mono text-[12px] font-semibold hover:bg-[var(--bg-hover)]" title="Vừa khung">{zoomAdj ? `${Math.round(zoom * 100)}%` : 'Vừa khung'}</button>
                  <button type="button" aria-label="Phóng to" onClick={() => setZoomAdj((z) => +(z + 0.1).toFixed(2))} className="grid h-11 w-11 place-items-center rounded-[5px] hover:bg-[var(--bg-hover)]"><Plus size={16} /></button>
                </div>
              {/* Màn hẹp hơn 1280: khung bàn nổi đè lên sơ đồ (không ép sơ đồ hẹp lại); chừa lề phải để cuộn bàn ra khỏi chỗ bị che. */}
              <div ref={boxRef} className={cn('absolute inset-0 overflow-auto px-4 pb-4 xl:px-5', sel && 'max-xl:scroll-pr-[396px]')} onClick={() => setSelected(null)}>
                <div className={cn('flex w-max min-w-full gap-5', layout === 'col' ? 'flex-col items-center' : 'items-start justify-center', sel && 'max-xl:pr-[380px]')}>
                  {shown.map((x) => (
                    <div key={x.id} className="shrink-0" data-floor={x.name}>
                      {shown.length > 1 ? (
                        <p className="mb-1.5 flex items-center gap-2 text-[14px] font-bold">
                          {x.name}<span className="text-[12px] font-medium text-[var(--text-muted)]">{statsText(floorStats(tablesOf(x.id)))}</span>
                        </p>
                      ) : null}
                      <FloorCanvas floor={f} floorId={x.id} win={winOf(x)} tables={tablesOf(x.id)} zoom={zoom} tableScale={1.1} tint selected={selected} onSelect={(id) => setSelected(id === selected ? null : id)} />
                    </div>
                  ))}
                </div>
              </div>
              </div>
            </section>

            {/* Khung chi tiết bàn — mở ra khi chạm bàn */}
            {sel ? (
              <aside aria-label={`Bàn ${sel.code}`} className="absolute inset-y-0 right-0 z-20 flex w-[380px] max-w-full shrink-0 flex-col border-l border-[var(--border)] bg-[var(--bg-surface)] shadow-[var(--shadow-overlay)] xl:static xl:shadow-none">
                <TablePanel key={sel.id} table={sel} floor={f} onClose={() => setSelected(null)} />
              </aside>
            ) : null}
          </div>

          {resDialog ? <CashierReservationDialog key={resDialog.r?.id ?? 'new'} floor={f} reservation={resDialog.r} open onClose={() => setResDialog(null)} /> : null}
        </>
      )}
    </CashierShell>
  );
}

/**
 * #32: gõ mã bàn rồi Enter để mở ngay bảng của bàn đó (phím "/" để nhảy vào ô tìm). Khớp đúng mã trước, rồi mã bắt đầu bằng.
 */
function TableSearch({ tables, onPick }: { tables: FloorTable[]; onPick: (t: FloorTable) => void }) {
  const [q, setQ] = useState('');
  const [miss, setMiss] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const go = () => {
    const k = q.trim().toLowerCase();
    if (!k) return;
    const t = tables.find((x) => x.code.toLowerCase() === k) ?? tables.find((x) => x.code.toLowerCase().startsWith(k));
    setMiss(!t);
    if (t) { onPick(t); setQ(''); ref.current?.blur(); }
  };
  return (
    <label className="relative flex items-center" title='Gõ mã bàn rồi Enter · phím tắt "/"'>
      <Search size={15} className="pointer-events-none absolute left-2.5 text-[var(--on-accent-muted)]" aria-hidden />
      <input
        ref={ref}
        value={q}
        onChange={(e) => { setQ(e.target.value); setMiss(false); }}
        onKeyDown={(e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') { setQ(''); ref.current?.blur(); } }}
        placeholder="Tìm bàn"
        aria-label="Tìm bàn theo mã"
        aria-invalid={miss || undefined}
        className={cn('h-11 w-[150px] rounded-[6px] border bg-white/10 pl-8 pr-2 text-[14px] text-white placeholder:text-[var(--on-accent-muted)] focus:bg-white/15 focus:outline-none xl:w-[200px]', miss ? 'border-[var(--danger-border)]' : 'border-white/20 focus:border-white')}
      />
    </label>
  );
}

type Stats = { busy: number; total: number; payment: number };
const floorStats = (tables: FloorTable[]): Stats => ({
  busy: tables.filter((t) => t.order).length,
  total: tables.length,
  payment: tables.filter((t) => tintState(t) === 'payment').length,
});
const statsText = (s: Stats) => `${s.busy} có khách${s.payment ? ` · ${s.payment} gọi tính tiền` : ''}`;

const MIN_ZOOM = 0.6;
/** Khung một tầng gồm vùng các khu đã vẽ + mọi bàn, nới 1 ô mỗi phía (không vượt tầng). Tầng chưa vẽ gì → cả tầng. */
function contentWindow(fl: Floors[number], f: CashierFloor | undefined, tables: FloorTable[]): PlanWindow {
  const boxes = [
    ...(f?.areas ?? []).filter((a) => a.floorId === fl.id && a.zone).map((a) => a.zone!),
    ...tables.map((t) => ({ x: t.x, y: t.y, w: 1, h: 1 })),
  ];
  if (!boxes.length) return { x: 0, y: 0, cols: fl.cols, rows: fl.rows };
  const x1 = Math.max(0, Math.min(...boxes.map((b) => b.x)) - 1), y1 = Math.max(0, Math.min(...boxes.map((b) => b.y)) - 1);
  const x2 = Math.min(fl.cols, Math.max(...boxes.map((b) => b.x + b.w)) + 1), y2 = Math.min(fl.rows, Math.max(...boxes.map((b) => b.y + b.h)) + 1);
  return { x: x1, y: y1, cols: x2 - x1, rows: y2 - y1 };
}

function FloorTab({ active, onClick, title, stats }: { active: boolean; onClick: () => void; title: string; stats: Stats }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn('relative inline-flex h-11 shrink-0 items-center gap-2 rounded-[6px] border px-3.5 text-left', active ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]')}
    >
      <span className="leading-tight">
        <span className="block text-[14px] font-bold">{title}</span>
        <span className={cn('block text-[12px]', active ? 'text-white/85' : 'text-[var(--text-muted)]')}>{stats.busy}/{stats.total} có khách</span>
      </span>
      {stats.payment ? <span className="rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-[12px] font-bold text-[var(--marigold-text)]">{stats.payment} tính tiền</span> : null}
    </button>
  );
}

/* ---------------------------------------------------------------- Mở bàn */

/**
 * Bàn chưa mở: chọn số khách (không bắt buộc) rồi "Mở bàn" — từ lúc này mã QR của bàn mới gửi được món.
 * Bàn có khách đặt trước: nút "Khách đã đến – Mở bàn" lấy luôn số khách từ phiếu đặt và chuyển phiếu sang Đã đến.
 */
function OpenTableBox({ table, onOpened }: { table: FloorTable; onOpened: (d: CashierOrderDetail) => void }) {
  const [guests, setGuests] = useState<number | null>(null);
  const open = useMutation({
    mutationFn: (v: { reservationId?: string; guests: number | null }) => openTable(table.id, v.guests, v.reservationId),
    onSuccess: (d) => { toast.success(`Đã mở bàn ${table.code} — khách quét mã QR để gọi món`); onOpened(d); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không mở được bàn'),
  });
  const res = table.reservation;
  return (
    <div className="space-y-3 rounded-[8px] border border-[var(--border)] p-3">
      <p className="text-[13.5px] text-[var(--text-secondary)]">Bàn chưa mở — mã QR trên bàn chỉ xem được thực đơn. Mở bàn khi khách đã ngồi để khách gọi món.</p>
      {res ? (
        <Button className="w-full" loading={open.isPending && Boolean(open.variables?.reservationId)} onClick={() => open.mutate({ reservationId: res.id, guests: null })}>
          Khách đã đến – Mở bàn ({res.guests} khách)
        </Button>
      ) : null}
      <div>
        <p className="mb-1.5 text-[12.5px] font-semibold">Số khách <span className="font-normal text-[var(--text-muted)]">(không bắt buộc)</span></p>
        <div className="grid grid-cols-8 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <button key={n} type="button" aria-pressed={guests === n} onClick={() => setGuests(guests === n ? null : n)} className={cn('h-11 rounded-[6px] font-mono text-[14px] font-bold transition-colors', guests === n ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]', n > table.seats && guests !== n && 'text-[var(--text-muted)]')}>{n}</button>
          ))}
        </div>
      </div>
      <Button variant={res ? 'outline' : 'primary'} className="w-full" loading={open.isPending && !open.variables?.reservationId} onClick={() => open.mutate({ guests })}>
        {res ? 'Mở bàn cho khách khác' : 'Mở bàn'}
      </Button>
    </div>
  );
}

/* ---------------------------------------------------------------- Bảng bên phải: một bàn */


function TablePanel({ table: t, floor, onClose }: { table: FloorTable; floor: CashierFloor; onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const st = tintOf(t);
  const orderId = t.order?.id ?? '';
  const detail = useQuery({ queryKey: CASHIER_KEYS.order(orderId), queryFn: () => getCashierOrder(orderId), enabled: Boolean(orderId), refetchInterval: 10_000 });
  const [moveOpen, setMoveOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const areaName = floor.areas.find((a) => a.id === t.areaId)?.name ?? '';

  const apply = (d: CashierOrderDetail) => {
    qc.setQueryData(CASHIER_KEYS.order(orderId), d);
    void qc.invalidateQueries({ queryKey: CASHIER_KEYS.floor });
  };
  const guests = useMutation({
    mutationFn: (n: number | null) => setOrderGuests(orderId, n),
    onSuccess: apply,
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không lưu được'),
  });
  const openPay = useMutation({ mutationFn: getInvoice, onSuccess: setPaying, onError: (e) => toast.error(e instanceof Error ? e.message : 'Không mở được hóa đơn') });
  const close = useMutation({
    mutationFn: closeTable,
    onSuccess: () => { toast.success(`Đã đóng bàn ${t.code}`); void qc.invalidateQueries({ queryKey: ['thu-ngan'] }); onClose(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không đóng được bàn'),
  });

  const d = detail.data;
  const o = d?.order;
  const editable = o?.status === 'open' && !o.locked;
  const g = d ? d.guests : t.order?.guests ?? null;
  const resGuests = t.reservation?.guests ?? null;
  const soon = !t.order ? soonReservation(t) : null;
  const activeItems = (o?.items ?? []).filter((i) => i.status !== 'cancelled');
  const waitingKitchen = activeItems.filter((i) => i.status === 'unconfirmed' || i.status === 'pending' || i.status === 'cooking').reduce((n, i) => n + i.qty, 0);
  // Yêu cầu thanh toán (V37: gọi nhân viên thành Nhắn nhà hàng — khung TableChat ở trên).
  const payReqs = (d?.requests ?? []).filter((r) => r.type === 'payment');

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-start gap-3 border-b border-[var(--border)] p-4">
        <span className="grid h-12 min-w-12 place-items-center rounded-[8px] px-2 text-[17px] font-bold" style={{ background: st.bg, color: st.fg, border: `2px ${st.dashed ? 'dashed' : 'solid'} ${st.border}` }}>{t.code}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-bold">Bàn {t.code}</h2>
          <p className="text-[12.5px] text-[var(--text-muted)]">{areaName} · {t.seats} ghế · <span className="font-semibold" style={{ color: st.fg }}>{tintLabel(t)}</span></p>
        </div>
        <button type="button" aria-label="Đóng" onClick={onClose} className="-mr-1 -mt-1 grid h-11 w-11 place-items-center rounded-[6px] hover:bg-[var(--bg-hover)]"><X size={18} /></button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {/* Nhắn nhà hàng (V37): khung tin nhắn của bàn (ẩn khi bàn chưa có tin). */}
        <TableChat tableId={t.id} />
        {!t.order ? (
          <>
            {soon || t.reservation ? (
              <div className="rounded-[8px] border border-[var(--plum-border)] bg-[var(--plum-soft)] p-3">
                <p className="text-[15px] font-bold">{t.reservation!.customerName} · {t.reservation!.guests} khách</p>
                <p className="text-[13px] text-[var(--text-secondary)]">Đến lúc {hhmm(t.reservation!.time)}</p>
              </div>
            ) : null}
            {t.status === 'inactive' ? (
              <p className="rounded-[8px] bg-[var(--bg-subtle)] p-3 text-[13.5px] text-[var(--text-secondary)]">Bàn đang ngừng phục vụ.</p>
            ) : (
              <OpenTableBox table={t} onOpened={(x) => { apply(x); void qc.invalidateQueries({ queryKey: CASHIER_KEYS.floor }); }} />
            )}
          </>
        ) : (
          <>
            <TableCodeNote code={d?.tablePin} />
            <div className="grid grid-cols-2 gap-2">
              <Info label="Giờ vào" value={hhmm(t.order.openedAt)} hint={`Đã ngồi ${elapsed(t.order.openedAt)}`} />
              <Info label="Tạm tính" value={formatCurrency(o?.subtotal ?? t.order.subtotal)} accent />
            </div>

            <div>
              <p className="mb-1.5 flex items-baseline justify-between text-[13px] font-semibold">
                Số khách
                <span className="font-normal text-[var(--text-muted)]">{g ? `${g}/${t.seats} ghế` : resGuests ? `Theo phiếu đặt: ${resGuests}` : 'Chưa nhập'}</span>
              </p>
              <div className="grid grid-cols-8 gap-1.5">
                {Array.from({ length: Math.max(8, Math.min(12, t.seats)) }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={guests.isPending || o?.status !== 'open'}
                    onClick={() => guests.mutate(n === g ? null : n)}
                    className={cn('h-11 rounded-[6px] font-mono text-[14px] font-bold transition-colors disabled:opacity-50', n === g ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]', n > t.seats && n !== g && 'text-[var(--text-muted)]')}
                    aria-pressed={n === g}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {d && payReqs.length ? (
              // Chỉ là dòng báo; nút Lập hóa đơn / Thu tiền nằm ở chân khung (một nút duy nhất, T5).
              <p className="rounded-[8px] border border-[var(--marigold)] bg-[var(--marigold-tint)] px-3 py-2.5 text-[13.5px] font-semibold text-[var(--marigold-text)]">
                Khách gọi tính tiền lúc {hhmm(payReqs[0].createdAt)}
              </p>
            ) : null}

            {d?.invoice ? (
              <div className="flex items-center justify-between rounded-[8px] bg-[var(--warning-soft)] p-3 text-[13.5px]">
                <span><b>Hóa đơn {d.invoice.code}</b> · {formatCurrency(d.invoice.total)} · {d.invoice.status === 'paid' ? 'đã thanh toán' : 'chưa thanh toán'}</span>
              </div>
            ) : null}

            <div>
              <p className="mb-1.5 flex items-baseline justify-between text-[13px] font-semibold">
                Món ({activeItems.length})
                {t.order.lateCount ? <span className="font-semibold text-[var(--danger-text)]">{t.order.lateCount} món chờ quá {floor.lateMinutes} phút</span> : null}
              </p>
              {!o ? <Skeleton className="h-24" /> : (
                <ul className="divide-y divide-[var(--border)] rounded-[8px] border border-[var(--border)]">
                  {groupItems(activeItems).map((i) => (
                    <li key={i.id} className="flex items-center gap-2 px-3 py-2 text-[13.5px]">
                      <span className="min-w-0 flex-1"><b className="font-mono">{i.qty}</b> {i.name}{i.note ? <span className="text-[var(--text-muted)]"> · {i.note}</span> : null}</span>
                      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold', i.status === 'served' ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)]' : i.status === 'done' ? 'bg-[var(--success-soft)] text-[var(--success)]' : i.status === 'cooking' ? 'bg-[var(--warning-soft)] text-[var(--warning)]' : 'bg-[var(--info-soft)] text-[var(--info)]')}>{ITEM_LABEL[i.status]}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>

      {t.order && o && activeItems.length === 0 && o.status === 'open' && !o.locked ? (
        <div className="space-y-2 border-t border-[var(--border)] p-3">
          <p className="text-[12.5px] text-[var(--text-muted)]">Bàn đã mở, khách chưa gọi món. Khách quét mã QR trên bàn để gọi món.</p>
          <Button variant="outline" className="w-full" leadingIcon={<X size={15} />} loading={close.isPending} onClick={() => close.mutate(o.id)}>Đóng bàn</Button>
        </div>
      ) : t.order && o ? (
        <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] p-3">
          {/* Báo trước ngay ở khung bàn (cùng điều kiện máy chủ chặn lập hóa đơn) thay vì chỉ khi mở hộp (X10, 11/12). */}
          {waitingKitchen && d?.invoice?.status !== 'unpaid' ? (
            <p className="col-span-2 rounded-[6px] bg-[var(--marigold-tint)] px-3 py-2 text-[13px] text-[var(--marigold-text)]">
              Còn <b>{waitingKitchen}</b> món bếp chưa làm xong — chờ bếp xong mới lập hóa đơn được.
            </p>
          ) : null}
          <Button variant="outline" leadingIcon={<Printer size={15} />} onClick={() => printProvisional(o)}>In tạm tính</Button>
          <Button variant="outline" leadingIcon={<ArrowRightLeft size={15} />} disabled={o.status !== 'open'} onClick={() => setMoveOpen(true)}>Chuyển bàn</Button>
          <Button variant="ghost" leadingIcon={<ExternalLink size={15} />} onClick={() => navigate(`/thu-ngan/don/${o.id}`)}>Xem đơn đầy đủ</Button>
          {d?.invoice?.status === 'unpaid' ? (
            <Button leadingIcon={<Wallet size={15} />} loading={openPay.isPending} onClick={() => openPay.mutate(d.invoice!.id)}>Thu tiền</Button>
          ) : (
            <Button leadingIcon={<Receipt size={15} />} disabled={!editable} onClick={() => setInvoiceOpen(true)}>Lập hóa đơn</Button>
          )}
        </div>
      ) : null}

      {o ? (
        <>
          <MoveTableDialog open={moveOpen} order={o} onClose={() => setMoveOpen(false)} onDone={(x) => { apply(x); onClose(); }} />
          <CreateInvoiceDialog
            orderId={o.id}
            open={invoiceOpen}
            onClose={() => setInvoiceOpen(false)}
            onCreated={(inv) => {
              setInvoiceOpen(false);
              setPaying(inv);
              void detail.refetch();
              void qc.invalidateQueries({ queryKey: CASHIER_KEYS.floor });
            }}
          />
          <PaymentDialog
            invoice={paying}
            onClose={() => setPaying(null)}
            onPaid={(inv) => {
              setPaying(null);
              void qc.invalidateQueries({ queryKey: ['thu-ngan'] });
              toast.success(`Bàn ${inv.tableCode} đã thanh toán`, { action: { label: 'In hóa đơn', onClick: () => printInvoice(inv) } });
              onClose();
            }}
          />
        </>
      ) : null}
    </div>
  );
}

/** Gộp các dòng cùng món + ghi chú + trạng thái (khách gửi nhiều lần cùng một món) thành một dòng cộng số lượng (T10). */
function groupItems<T extends { id: string; name: string; note?: string | null; status: string; qty: number }>(items: T[]): T[] {
  const out: T[] = [];
  for (const i of items) {
    const same = out.find((x) => x.name === i.name && (x.note ?? '') === (i.note ?? '') && x.status === i.status);
    if (same) same.qty += i.qty;
    else out.push({ ...i });
  }
  return out;
}

function Info({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <div className="rounded-[8px] bg-[var(--bg-subtle)] p-3">
      <p className="text-[12px] text-[var(--text-muted)]">{label}</p>
      <p className={cn('font-mono text-[18px] font-bold', accent && 'text-[var(--accent)]')}>{value}</p>
      {hint ? <p className="text-[12px] text-[var(--text-muted)]">{hint}</p> : null}
    </div>
  );
}
