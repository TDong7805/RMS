import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarPlus, ChevronLeft, ChevronRight, UserX } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { openTable, setCashierReservationStatus, type CashierReservation } from '@/api/ordering';
import { RES_STATUS } from '@/features/ordering/CashierReservationDialog';
import { hhmm, tintState } from '@/features/ordering/floorParts';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { CashierFloor, FloorTable } from '@/types';

/*
 * Dải trên của màn Thu ngân (10/12/2026, hướng "Dải việc trên, sơ đồ rộng"):
 * - Trái "Cần làm ngay": 2 việc gấp nhất (khách nhắn trước — V37, rồi gọi tính tiền / chờ thu tiền, rồi bàn chờ món lâu), còn lại gom "Xem thêm N".
 * - Phải: lịch đặt hôm nay trên dải giờ 6 tiếng quanh giờ hiện tại, vạch đỏ = bây giờ. Luôn đúng 2 hàng: mỗi lịch là một ô
 *   nhỏ ghi mã bàn đặt đúng giờ hẹn, trùng giờ thì lùi sang phải một chút; hết chỗ thì gom vào nút "+N". Bấm ô → thẻ nhỏ
 *   (tên khách, số khách, điện thoại, trễ bao lâu) với "Khách đã đến" / "Khách không đến" / "Xem lịch đặt".
 * - Critique 10/12: lịch chia 3 mức — chưa tới giờ (tím) · trễ còn giữ bàn ≤ 15 phút (viền đỏ đứt) · quá giờ giữ bàn
 *   (xám, không còn tính "chờ khách"). Ô bấm cao 36px + vùng chạm nới thêm cho đủ 44px trên màn cảm ứng.
 * - 27/12/2026 (người dùng yêu cầu): thanh kéo giữa dải này và sơ đồ bàn — kéo xuống thêm hàng ô lịch (2–6 hàng, nhớ lại
 *   lần sau) để thấy các lịch trùng giờ thay vì gom "+N"; "Cần làm ngay" hiện thêm việc theo số hàng. Nút ‹ › lùi / tiến
 *   khung giờ 3 tiếng, "Bây giờ" quay về khung quanh giờ hiện tại.
 */

/** Nhà hàng giữ bàn 15 phút sau giờ hẹn (lưu ý mặc định của form đặt bàn). */
export const HOLD_MS = 15 * 60_000;
const HOURS = 6;
const CHIP = 64;
const GAP = 4;
const MAX_NUDGE = 44;
const MORE_W = 40;
/** Hàng ô lịch: hàng đầu cách mép trên 24px (chừa mốc giờ), mỗi hàng cao 42px (ô 36 + khe 6). */
const LANE_H = 42;
const laneTop = (lane: number) => 24 + lane * LANE_H;
/** Chiều cao khung dải giờ theo số hàng (2 hàng = 102px như trước). */
const timelineH = (lanes: number) => 18 + lanes * LANE_H;
export const MIN_LANES = 2;
export const MAX_LANES = 6;
/** Mỗi lần bấm ‹ › dời khung giờ bao nhiêu tiếng. */
const STEP_H = 3;
/** Vùng chạm nới ra trên/dưới (vô hình) để ô 36px đủ 44px. */
const HIT = "relative before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']";

/** 125 phút → "2 giờ 5 phút". */
export const dur = (ms: number) => { const m = Math.round(ms / 60_000); return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`; };

const ACTIVE: CashierReservation['status'][] = ['pending', 'confirmed'];
/** ok = chưa tới giờ · wait = chưa tới giờ, chờ xác nhận · held = trễ, còn giữ bàn · over = quá giờ giữ bàn. */
type Tone = 'ok' | 'wait' | 'held' | 'over';
const toneOf = (r: CashierReservation, now: number): Tone => {
  const late = now - new Date(r.dateTime).getTime();
  if (late > HOLD_MS) return 'over';
  if (late > 0) return 'held';
  return r.status === 'pending' ? 'wait' : 'ok';
};
/** Lịch còn đang chờ khách: chưa xử lý và chưa quá giờ giữ bàn. */
const waiting = (r: CashierReservation, now: number) => ACTIVE.includes(r.status) && toneOf(r, now) !== 'over';
const TONE: Record<Tone, string> = {
  ok: 'border-[var(--plum-border)] bg-[var(--plum-soft)] text-[var(--plum-text)] hover:border-[var(--plum)]',
  wait: 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--text-muted)]',
  held: 'border-dashed border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger-text)] hover:border-solid',
  over: 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-muted)] line-through decoration-1 hover:border-[var(--text-muted)]',
};
const noteTone = (t: Tone) => (t === 'held' ? 'text-[var(--danger-text)]' : t === 'over' ? 'text-[var(--text-secondary)]' : 'text-[var(--text-muted)]');
function resNote(r: CashierReservation, now: number) {
  const diff = new Date(r.dateTime).getTime() - now;
  const base = diff < 0 ? (-diff <= HOLD_MS ? `Trễ ${dur(-diff)} · còn giữ bàn` : `Quá giờ giữ bàn · trễ ${dur(-diff)}`) : `Còn ${dur(diff)}`;
  return r.status === 'pending' ? `${base} · chờ xác nhận` : base;
}

/* ---------------------------------------------------------------- Cần làm ngay */

type Job = { t: FloorTable; kind: 'msg' | 'pay' | 'late' };
function jobsOf(floor: CashierFloor): Job[] {
  const msg = floor.tables.filter((t) => t.unreadMessages > 0);
  const pay = floor.tables.filter((t) => tintState(t) === 'payment').sort((a, b) => Number(Boolean(b.order?.locked)) - Number(Boolean(a.order?.locked)));
  const late = floor.tables.filter((t) => tintState(t) === 'late').sort((a, b) => (a.order!.openedAt).localeCompare(b.order!.openedAt));
  return [...msg.map((t) => ({ t, kind: 'msg' as const })), ...pay.map((t) => ({ t, kind: 'pay' as const })), ...late.map((t) => ({ t, kind: 'late' as const }))];
}

function JobRow({ job, floor, onPick }: { job: Job; floor: CashierFloor; onPick: (t: FloorTable) => void }) {
  const { t, kind } = job;
  const area = floor.areas.find((a) => a.id === t.areaId)?.name ?? '';
  return (
    <button
      type="button"
      onClick={() => onPick(t)}
      className={cn(
        'flex h-11 w-full items-center gap-2.5 rounded-[7px] border px-2.5 text-left text-[13px] transition-colors',
        kind === 'msg' ? 'border-[var(--accent)] bg-[var(--accent-tint)] hover:bg-[var(--accent-soft)]'
          : kind === 'pay' ? 'border-[var(--marigold)] bg-[var(--marigold-tint)] hover:bg-[var(--warning-soft)]' : 'border-[var(--danger-border)] bg-[var(--bg-surface)] hover:bg-[var(--danger-soft)]',
      )}
    >
      <b className="w-[52px] shrink-0 text-[15px]">{t.code}</b>
      <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--text-muted)]">
        {kind === 'msg' ? 'Khách nhắn' : kind === 'pay' ? (t.order?.locked ? 'Chờ thu tiền' : 'Gọi tính tiền') : `Chờ món lâu`} · {area}
      </span>
      {kind === 'msg' ? (
        <b className="shrink-0 text-[12px] text-[var(--accent)]">{t.unreadMessages} tin chưa đọc</b>
      ) : kind === 'pay' ? (
        <b className="shrink-0 font-mono text-[13px] text-[var(--marigold-text)]">{formatCurrency(t.order?.subtotal ?? 0)}</b>
      ) : (
        <b className="shrink-0 text-[12px] text-[var(--danger-text)]">{t.order?.lateCount} món chờ lâu</b>
      )}
    </button>
  );
}

function NowJobs({ floor, onPick, lanes }: { floor: CashierFloor; onPick: (t: FloorTable) => void; lanes: number }) {
  const jobs = jobsOf(floor);
  // Dải cao bao nhiêu hàng thì hiện bấy nhiêu việc (mỗi việc 44px + khe 6 ≈ một hàng ô lịch).
  const shown = Math.max(2, Math.floor((timelineH(lanes) + 6) / 50));
  const rest = jobs.slice(shown);
  return (
    <section aria-label="Cần làm ngay" className="flex w-[300px] shrink-0 flex-col gap-1.5 xl:w-[320px]">
      <div className="flex h-6 items-center gap-2">
        <h2 className="text-[13px] font-bold">Cần làm ngay {jobs.length ? <span className="font-medium text-[var(--text-muted)]">· {jobs.length} việc</span> : null}</h2>
        <span className="flex-1" />
        {rest.length ? (
          <Popover.Root>
            <Popover.Trigger className={cn(HIT, 'before:-inset-y-2.5 inline-flex h-6 items-center gap-0.5 rounded-[4px] px-1 text-[12px] font-semibold text-[var(--accent)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]')}>
              Xem thêm {rest.length} ({rest.slice(0, 2).map((j) => j.t.code).join(', ')}{rest.length > 2 ? '…' : ''})<ChevronRight size={14} aria-hidden />
            </Popover.Trigger>
            <PopBox>
              <p className="mb-2 text-[13px] font-bold">Việc còn lại</p>
              <div className="space-y-1.5">{rest.map((j) => <Popover.Close key={j.kind + j.t.id} asChild><div><JobRow job={j} floor={floor} onPick={onPick} /></div></Popover.Close>)}</div>
            </PopBox>
          </Popover.Root>
        ) : null}
      </div>
      {jobs.length === 0 ? (
        <p style={{ height: timelineH(lanes) - 8 }} className="grid place-items-center rounded-[7px] border border-dashed border-[var(--border-strong)] text-[13px] text-[var(--text-muted)]">Chưa có bàn nào nhắn, cần thu tiền hay chờ món lâu.</p>
      ) : (
        jobs.slice(0, shown).map((j) => <JobRow key={j.kind + j.t.id} job={j} floor={floor} onPick={onPick} />)
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- Dải giờ lịch đặt */

type Placed = { r: CashierReservation; x: number; lane: number };
type More = { list: CashierReservation[]; x: number; lane: number };

/**
 * Xếp ô lịch vào `lanes` hàng; hàng cuối chừa mép phải cho nút "+N sau …" (`lastLimit`), các hàng khác tới `width`.
 * Hết chỗ thì gom vào nút "+N" ở hàng cuối.
 */
function pack(list: CashierReservation[], xOf: (r: CashierReservation) => number, lanes: number, width: number, lastLimit: number) {
  const ends: number[] = Array.from({ length: lanes }, () => -Infinity);
  const last = lanes - 1;
  const limitOf = (lane: number) => (lane === last ? lastLimit : width);
  const placed: Placed[] = [];
  const more: More[] = [];
  for (const r of list) {
    const want = xOf(r);
    let done = false;
    for (let lane = 0; lane < lanes; lane++) {
      const x = Math.max(want, ends[lane] + GAP);
      if (x - want <= MAX_NUDGE && x + CHIP <= limitOf(lane)) { placed.push({ r, x, lane }); ends[lane] = x + CHIP; done = true; break; }
    }
    if (done) continue;
    // Hết chỗ: gom vào nút "+N" gần nhất phía sau (tạo mới nếu chưa có, nằm ở hàng cuối, không vượt mép).
    const prev = more[more.length - 1];
    if (prev && prev.x >= want - CHIP) prev.list.push(r);
    else { const x = Math.min(ends[last] + GAP, lastLimit - MORE_W); more.push({ list: [r], x, lane: last }); ends[last] = x + MORE_W; }
  }
  return { placed, more };
}

/**
 * Thẻ một lịch đặt. "Khách đã đến" theo cùng quy tắc với khung bàn (bàn trống, lịch chưa xử lý — chờ xác nhận hay
 * đã xác nhận đều được, máy chủ nhận cả hai); "Khách không đến" cho lịch đã xác nhận mà đã qua giờ hẹn (như hộp lịch đặt).
 * Làm xong thì đóng thẻ.
 */
function ReservationCard({ r, floor, now, onPickTable, onOpen, onDone }: { r: CashierReservation; floor: CashierFloor; now: number; onPickTable: (t: FloorTable) => void; onOpen: (r: CashierReservation) => void; onDone: () => void }) {
  const qc = useQueryClient();
  const table = floor.tables.find((t) => t.id === r.tableId || t.code === r.tableCode);
  const free = Boolean(table && !table.order && table.status !== 'inactive');
  const tone = toneOf(r, now);
  const canArrive = free && ACTIVE.includes(r.status);
  const canNoShow = r.status === 'confirmed' && (tone === 'held' || tone === 'over');
  const arrive = useMutation({
    mutationFn: () => openTable(table!.id, null, r.id),
    onSuccess: () => { toast.success(`Đã mở bàn ${table!.code} cho khách ${r.customerName}`); void qc.invalidateQueries({ queryKey: ['thu-ngan'] }); onDone(); onPickTable(table!); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không mở được bàn'),
  });
  const noShow = useMutation({
    mutationFn: () => setCashierReservationStatus(r.id, 'no_show'),
    onSuccess: () => { toast.success(`Đã ghi khách ${r.customerName} không đến`); void qc.invalidateQueries({ queryKey: ['thu-ngan'] }); onDone(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không lưu được'),
  });
  return (
    <div className="space-y-1">
      <p className="text-[14px] font-bold">{r.tableCode ?? 'Chưa xếp bàn'} · {r.customerName}</p>
      <p className="text-[12px] text-[var(--text-muted)]">{r.guests} khách · hẹn {hhmm(r.dateTime)} · <span className={cn('font-semibold', noteTone(tone))}>{resNote(r, now)}</span></p>
      <p className="text-[12px] text-[var(--text-muted)]">{r.phone} · {r.areaName}{r.note ? ` · ${r.note}` : ''}</p>
      <div className="grid grid-cols-2 gap-1.5 pt-2">
        {canArrive ? (
          <Button loading={arrive.isPending} onClick={() => arrive.mutate()}>Khách đã đến</Button>
        ) : table ? (
          <Popover.Close asChild><Button variant="outline" onClick={() => onPickTable(table)}>Xem bàn {table.code}</Button></Popover.Close>
        ) : null}
        {canNoShow ? (
          <Button variant="outline" leadingIcon={<UserX size={15} />} loading={noShow.isPending} className={table ? '' : 'col-span-2'} onClick={() => noShow.mutate()}>Khách không đến</Button>
        ) : null}
        <Popover.Close asChild><Button variant={canArrive ? 'ghost' : 'outline'} className={cn((table ? 1 : 0) + (canNoShow ? 1 : 0) !== 1 && 'col-span-2')} onClick={() => onOpen(r)}>Xem lịch đặt</Button></Popover.Close>
      </div>
    </div>
  );
}

/** Một ô lịch trên dải giờ + thẻ nổi (mở/đóng có kiểm soát để tự đóng khi đã xử lý xong). */
function ResChip({ p, floor, now, onPickTable, onOpen }: { p: Placed; floor: CashierFloor; now: number; onPickTable: (t: FloorTable) => void; onOpen: (r: CashierReservation) => void }) {
  const [open, setOpen] = useState(false);
  const { r, x, lane } = p;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`${r.tableCode ?? 'Chưa xếp bàn'}, ${r.customerName}, ${hhmm(r.dateTime)}, ${resNote(r, now)}`}
        className={cn(HIT, 'absolute z-[2] h-9 rounded-[6px] border text-[13px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] data-[state=open]:outline data-[state=open]:outline-2 data-[state=open]:outline-offset-1 data-[state=open]:outline-[var(--accent)]', TONE[toneOf(r, now)])}
        style={{ left: x, top: laneTop(lane), width: CHIP, position: 'absolute' }}
      >
        {r.tableCode ?? '—'}
      </Popover.Trigger>
      <PopBox><ReservationCard r={r} floor={floor} now={now} onPickTable={onPickTable} onOpen={onOpen} onDone={() => setOpen(false)} /></PopBox>
    </Popover.Root>
  );
}

function ResList({ list, now, onOpen }: { list: CashierReservation[]; now: number; onOpen: (r: CashierReservation) => void }) {
  return (
    <ul className="max-h-[320px] space-y-1 overflow-y-auto">
      {list.map((r) => {
        const done = !ACTIVE.includes(r.status);
        return (
          <li key={r.id}>
            <Popover.Close asChild>
              <button type="button" onClick={() => onOpen(r)} className="flex min-h-10 w-full items-center gap-2.5 rounded-[6px] px-2 text-left text-[13px] hover:bg-[var(--bg-hover)]">
                <b className="w-11 shrink-0 font-mono">{hhmm(r.dateTime)}</b>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate font-semibold">{r.tableCode ?? 'Chưa xếp'} · {r.customerName} · {r.guests} khách</span>
                  {done ? null : <span className={cn('block truncate text-[12px]', noteTone(toneOf(r, now)))}>{resNote(r, now)}</span>}
                </span>
                {done ? <span className={cn('shrink-0 rounded-[4px] px-2 py-0.5 text-[12px] font-semibold', RES_STATUS[r.status].cls)}>{RES_STATUS[r.status].label}</span> : null}
              </button>
            </Popover.Close>
          </li>
        );
      })}
    </ul>
  );
}

function PopBox({ children, width = 280 }: { children: ReactNode; width?: number }) {
  return (
    <Popover.Portal>
      <Popover.Content side="bottom" align="start" sideOffset={6} collisionPadding={12} style={{ width }} className="z-[60] rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-[var(--text-primary)] shadow-[var(--shadow-overlay)]">
        {children}
      </Popover.Content>
    </Popover.Portal>
  );
}

function Timeline({ floor, reservations, onPickTable, onOpen, onAdd, lanes }: {
  lanes: number;
  floor: CashierFloor;
  reservations: CashierReservation[] | undefined;
  onPickTable: (t: FloorTable) => void;
  onOpen: (r: CashierReservation) => void;
  onAdd: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(id); }, []);

  // ‹ › dời khung giờ (tiếng, so với khung quanh giờ hiện tại); 0 = khung mặc định.
  const [shift, setShift] = useState(0);
  const d = new Date(now);
  const baseH = Math.max(0, Math.min(24 - HOURS, d.getHours() - 2));
  const startH = Math.max(0, Math.min(24 - HOURS, baseH + shift));
  const moveBy = (h: number) => setShift(Math.max(0, Math.min(24 - HOURS, startH + h)) - baseH);
  const day0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const t0 = day0 + startH * 3_600_000, t1 = t0 + HOURS * 3_600_000;
  const xOf = (iso: string) => ((new Date(iso).getTime() - t0) / (t1 - t0)) * width;

  const all = useMemo(() => [...(reservations ?? [])].sort((a, b) => a.dateTime.localeCompare(b.dateTime)), [reservations]);
  const active = all.filter((r) => ACTIVE.includes(r.status));
  const waitingCount = active.filter((r) => waiting(r, now)).length;
  // Lịch chưa xử lý nằm trước khung giờ đang xem → gom vào một nút (khung mặc định: toàn lịch đã quá giờ giữ bàn).
  const before = active.filter((r) => new Date(r.dateTime).getTime() < t0);
  const beforeOverdue = before.every((r) => toneOf(r, now) === 'over');
  const after = active.filter((r) => new Date(r.dateTime).getTime() >= t1);
  const inside = active.filter((r) => { const t = new Date(r.dateTime).getTime(); return t >= t0 && t < t1; });
  const done = all.filter((r) => !ACTIVE.includes(r.status));
  const afterLabel = `+${after.length} sau ${String(startH + HOURS).padStart(2, '0')}:00`;
  const afterW = after.length ? afterLabel.length * 7 + 20 : 0;
  const { placed, more } = pack(inside, (r) => Math.max(0, Math.min(width - CHIP, xOf(r.dateTime))), lanes, width, width - (afterW ? afterW + GAP : 0));
  const perHour = Array.from({ length: HOURS }, (_, i) => inside.filter((r) => new Date(r.dateTime).getHours() === startH + i).length);
  const nowX = ((now - t0) / (t1 - t0)) * width;
  const colW = width / HOURS;
  // Mốc giờ nằm sát vạch "bây giờ" thì ẩn chữ (giữ đường kẻ) để nhãn giờ đỏ không đè lên (T2).
  const tickHidden = (i: number) => { const tx = i * colW; const w = perHour[i] ? 86 : 44; return nowX > tx - 30 && nowX < tx + w + 30; };

  return (
    <section aria-label="Lịch đặt bàn hôm nay" className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <h2 className="text-[13px] font-bold">Lịch đặt hôm nay <span className="font-medium text-[var(--text-muted)]">· {waitingCount} lịch chờ khách</span></h2>
        <div className="flex items-center gap-0.5" role="group" aria-label="Khung giờ đang xem">
          <button type="button" aria-label={`Xem khung giờ trước (${STEP_H} tiếng)`} title="Khung giờ trước" disabled={startH === 0} onClick={() => moveBy(-STEP_H)} className={cn(HIT, 'grid h-8 w-8 place-items-center rounded-[6px] border border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]')}><ChevronLeft size={16} aria-hidden /></button>
          <span className="min-w-[92px] text-center font-mono text-[12px] font-semibold text-[var(--text-secondary)]" aria-live="polite">{String(startH).padStart(2, '0')}:00–{String(startH + HOURS).padStart(2, '0')}:00</span>
          <button type="button" aria-label={`Xem khung giờ kế tiếp (${STEP_H} tiếng)`} title="Khung giờ kế tiếp" disabled={startH === 24 - HOURS} onClick={() => moveBy(STEP_H)} className={cn(HIT, 'grid h-8 w-8 place-items-center rounded-[6px] border border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]')}><ChevronRight size={16} aria-hidden /></button>
          {startH !== baseH ? <button type="button" onClick={() => setShift(0)} className={cn(HIT, 'ml-1 h-8 rounded-[6px] px-2 text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]')}>Bây giờ</button> : null}
        </div>
        {before.length ? (
          <Popover.Root>
            <Popover.Trigger className={cn(HIT, 'before:-inset-y-3 h-6 rounded-[4px] px-1 text-[12px] font-semibold hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]', beforeOverdue ? 'text-[var(--danger-text)]' : 'text-[var(--text-secondary)]')}>{beforeOverdue ? `${before.length} lịch quá giờ chưa xử lý` : `${before.length} lịch trước ${String(startH).padStart(2, '0')}:00`}</Popover.Trigger>
            <PopBox width={320}><p className="mb-2 text-[13px] font-bold">{beforeOverdue ? 'Quá giờ giữ bàn, chưa ghi khách đến / không đến' : `Lịch chưa xử lý trước ${String(startH).padStart(2, '0')}:00`}</p><ResList list={before} now={now} onOpen={onOpen} /></PopBox>
          </Popover.Root>
        ) : null}
        <span className="flex-1" />
        {done.length ? (
          <Popover.Root>
            <Popover.Trigger className={cn(HIT, 'before:-inset-y-1.5 h-8 rounded-[6px] px-2 text-[12px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]')}>Đã xử lý ({done.length})</Popover.Trigger>
            <PopBox width={340}><p className="mb-2 text-[13px] font-bold">Lịch đã xử lý hôm nay</p><ResList list={done} now={now} onOpen={onOpen} /></PopBox>
          </Popover.Root>
        ) : null}
        <Button size="sm" variant="outline" className={cn(HIT, 'before:-inset-y-1.5')} leadingIcon={<CalendarPlus size={14} />} onClick={onAdd}>Thêm lịch</Button>
      </div>

      <div ref={ref} className="relative" style={{ height: timelineH(lanes) }}>
        {/* Mốc giờ + số lịch mỗi giờ */}
        <div className="absolute inset-x-0 top-0 grid h-[18px] text-[12px] text-[var(--text-muted)]" style={{ gridTemplateColumns: `repeat(${HOURS}, 1fr)` }}>
          {perHour.map((n, i) => (
            <span key={i} className="border-l border-[var(--border)] pl-1.5">
              <span className={cn(tickHidden(i) && 'invisible')}>{String(startH + i).padStart(2, '0')}:00{n ? ` · ${n} lịch` : ''}</span>
            </span>
          ))}
        </div>
        <div aria-hidden className="absolute inset-x-0 bottom-0 top-[22px] grid" style={{ gridTemplateColumns: `repeat(${HOURS}, 1fr)` }}>
          {perHour.map((_, i) => <span key={i} className="border-l border-[var(--border)]" />)}
        </div>
        {nowX >= 0 && nowX <= width ? (
          <div aria-hidden className="absolute bottom-0 top-[18px] z-[1] w-[2px] bg-[var(--danger)]" style={{ left: nowX }}>
            <span className="absolute -top-[18px] -translate-x-1/2 rounded-[4px] bg-[var(--danger)] px-1.5 font-mono text-[12px] font-bold leading-4 text-white">{hhmm(new Date(now).toISOString())}</span>
          </div>
        ) : null}
        {placed.map((p) => <ResChip key={p.r.id} p={p} floor={floor} now={now} onPickTable={onPickTable} onOpen={onOpen} />)}
        {more.map((m, i) => (
          <Popover.Root key={i}>
            <Popover.Trigger aria-label={`Thêm ${m.list.length} lịch`} className={cn(HIT, 'z-[2] grid h-9 place-items-center rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-[12px] font-bold text-[var(--text-secondary)] hover:border-[var(--accent)]')} style={{ position: 'absolute', left: m.x, top: laneTop(m.lane), width: MORE_W }}>
              +{m.list.length}
            </Popover.Trigger>
            <PopBox width={320}><ResList list={m.list} now={now} onOpen={onOpen} /></PopBox>
          </Popover.Root>
        ))}
        {after.length ? (
          <Popover.Root>
            <Popover.Trigger className={cn(HIT, 'z-[2] h-9 rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[12px] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)]')} style={{ position: 'absolute', right: 0, top: laneTop(lanes - 1), width: afterW }}>{afterLabel}</Popover.Trigger>
            <PopBox width={320}><ResList list={after} now={now} onOpen={onOpen} /></PopBox>
          </Popover.Root>
        ) : null}
        {reservations && active.length === 0 ? (
          <p className="absolute inset-x-0 top-[36px] text-center text-[13px] text-[var(--text-muted)]">Hôm nay chưa có lịch đặt nào đang chờ khách.</p>
        ) : inside.length === 0 && after.length && startH === baseH ? (
          // Khung giờ đang xem trống (vd. sáng sớm / đêm): nói thẳng lịch kế tiếp thay vì để một dải trống (X7, 11/12).
          <p className="absolute inset-x-0 top-[30px] flex justify-center text-[13px] text-[var(--text-secondary)]">
            <button type="button" onClick={() => onOpen(after[0])} className="inline-flex min-h-11 items-center gap-1 rounded-[6px] px-3 hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">
              Chưa có lịch trong mấy giờ tới · Lịch tiếp theo <b className="font-mono text-[var(--text-primary)]">{hhmm(after[0].dateTime)}</b>
              {after[0].tableCode ? <> · bàn <b className="text-[var(--text-primary)]">{after[0].tableCode}</b></> : null} · {after[0].customerName}
            </button>
          </p>
        ) : reservations && inside.length === 0 && active.length ? (
          <p className="absolute inset-x-0 top-[36px] text-center text-[13px] text-[var(--text-muted)]">Không có lịch chờ khách trong khung giờ này.</p>
        ) : null}
      </div>
    </section>
  );
}

const LANES_KEY = 'rms-pos-strip-lanes';
const clampLanes = (n: number) => Math.max(MIN_LANES, Math.min(MAX_LANES, Math.round(n)));

/**
 * Thanh kéo ngang giữa dải lịch và sơ đồ bàn: kéo lên / xuống đổi số hàng ô lịch (bắt theo từng hàng), nhấp đúp để
 * chuyển nhanh thu gọn ↔ mở rộng, bàn phím ↑ ↓ / Home / End.
 */
function StripResizer({ lanes, onChange }: { lanes: number; onChange: (n: number) => void }) {
  const drag = useRef<{ y: number; lanes: number } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Kéo lên / xuống để thu gọn hoặc mở rộng dải lịch đặt"
      aria-valuemin={MIN_LANES}
      aria-valuemax={MAX_LANES}
      aria-valuenow={lanes}
      aria-valuetext={`${lanes} hàng lịch`}
      tabIndex={0}
      title="Kéo để thu gọn / mở rộng lịch · nhấp đúp để chuyển nhanh"
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, lanes }; }}
      onPointerMove={(e) => { if (drag.current) onChange(clampLanes(drag.current.lanes + (e.clientY - drag.current.y) / LANE_H)); }}
      onPointerUp={(e) => { drag.current = null; e.currentTarget.releasePointerCapture(e.pointerId); }}
      onPointerCancel={() => { drag.current = null; }}
      onDoubleClick={() => onChange(lanes === MIN_LANES ? MAX_LANES : MIN_LANES)}
      onKeyDown={(e) => {
        const next = e.key === 'ArrowDown' ? lanes + 1 : e.key === 'ArrowUp' ? lanes - 1 : e.key === 'Home' ? MIN_LANES : e.key === 'End' ? MAX_LANES : null;
        if (next !== null) { e.preventDefault(); onChange(clampLanes(next)); }
      }}
      className="group relative z-[3] flex h-3 shrink-0 cursor-row-resize touch-none select-none items-center justify-center border-b border-[var(--border)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] focus-visible:bg-[var(--accent-soft)] focus-visible:outline-none before:absolute before:inset-x-0 before:-inset-y-2 before:content-['']"
    >
      <span aria-hidden className="h-[4px] w-12 rounded-full bg-[var(--border-strong)] transition-colors group-hover:bg-[var(--accent)] group-focus-visible:bg-[var(--accent)]" />
    </div>
  );
}

export function CashierTopStrip(props: {
  floor: CashierFloor;
  reservations: CashierReservation[] | undefined;
  onPickTable: (t: FloorTable) => void;
  onOpenReservation: (r: CashierReservation) => void;
  onAddReservation: () => void;
}) {
  const [lanes, setLanes] = useState(() => clampLanes(Number(localStorage.getItem(LANES_KEY)) || MIN_LANES));
  useEffect(() => localStorage.setItem(LANES_KEY, String(lanes)), [lanes]);
  return (
    <>
      <div className="flex shrink-0 gap-5 bg-[var(--bg-surface)] px-4 pb-2 pt-3 xl:px-5">
        <NowJobs floor={props.floor} onPick={props.onPickTable} lanes={lanes} />
        <Timeline floor={props.floor} reservations={props.reservations} onPickTable={props.onPickTable} onOpen={props.onOpenReservation} onAdd={props.onAddReservation} lanes={lanes} />
      </div>
      <StripResizer lanes={lanes} onChange={setLanes} />
    </>
  );
}
