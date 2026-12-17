import type { CSSProperties, ReactNode } from 'react';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/cn';
import '@/features/ordering/pos-floor.css';
import type { CashierFloor, Floor, FloorTable, OrderItemStatus, Wall, WallKind, Zone } from '@/types';

/*
 * Sơ đồ bàn kiểu POS dùng chung cho Thu ngân (pages/thu-ngan/FloorPage) và Nhân viên phục vụ (pages/phuc-vu):
 * bàn vẽ đúng hình và vị trí Quản lý đã xếp (lưới), ghế quanh bàn, màu theo trạng thái, đồng hồ trên bàn.
 */

export const CELL = 128; // px ở mức 100%

/* ---------------------------------------------------------------- Trạng thái bàn trên sơ đồ */

export type TableState = 'available' | 'reserved' | 'occupied' | 'ready' | 'calling' | 'confirm' | 'payment' | 'late' | 'inactive';

// Bàn giao 4.4c: nền có chữ trắng phải đạt tương phản ≥ 4,5:1 (xanh lá / cam / xám đổi sang bậc đậm hơn cùng tông).
export const STATE: Record<TableState, { label: string; bg: string; fg: string }> = {
  available: { label: 'Trống', bg: '#e9edf1', fg: '#5b6673' },
  reserved: { label: 'Đặt trước', bg: '#7c3aed', fg: '#ffffff' },
  occupied: { label: 'Có khách', bg: '#2563eb', fg: '#ffffff' },
  ready: { label: 'Món chờ mang ra', bg: '#15803d', fg: '#ffffff' },
  calling: { label: 'Khách nhắn', bg: '#c2410c', fg: '#ffffff' },
  confirm: { label: 'Chờ xác nhận', bg: '#db2777', fg: '#ffffff' },
  payment: { label: 'Chờ thanh toán', bg: '#eab308', fg: '#1f1600' },
  late: { label: 'Quá giờ', bg: '#dc2626', fg: '#ffffff' },
  inactive: { label: 'Ngưng sử dụng', bg: '#6b7280', fg: '#ffffff' },
};
/** Tên trạng thái món — dùng chung sơ đồ thu ngân, trang đơn, khu phục vụ (#30: trước mỗi nơi gọi một kiểu). */
export const ITEM_LABEL: Record<OrderItemStatus, string> = {
  unconfirmed: 'Chờ xác nhận',
  pending: 'Chờ bếp',
  cooking: 'Đang làm',
  done: 'Xong – chờ mang ra',
  served: 'Đã mang ra',
  cancelled: 'Đã hủy',
};

/**
 * #43: sơ đồ của Quản lý (xem tổng quát) gom 9 trạng thái vận hành còn 5 màu: mọi việc cần nhân viên làm ngay
 * (chờ xác nhận, khách nhắn, món chờ mang, chờ thanh toán, quá giờ) chung một màu "Cần xử lý".
 * Màn thu ngân / phục vụ vẫn dùng đủ STATE để biết phải làm gì.
 */
export type SimpleState = 'available' | 'reserved' | 'occupied' | 'attention' | 'inactive';
export const SIMPLE_OF: Record<TableState, SimpleState> = {
  available: 'available',
  reserved: 'reserved',
  occupied: 'occupied',
  confirm: 'attention',
  calling: 'attention',
  ready: 'attention',
  payment: 'attention',
  late: 'attention',
  inactive: 'inactive',
};
/** Nhóm màu trên sơ đồ Quản lý: như SIMPLE_OF, thêm đơn mở quá một ngày → "Cần xử lý". */
export const simpleOf = (t: FloorTable): SimpleState => (isStale(t) && t.status !== 'inactive' ? 'attention' : SIMPLE_OF[stateOf(t)]);
export const SIMPLE_LEGEND: SimpleState[] = ['available', 'reserved', 'occupied', 'attention', 'inactive'];
export const SIMPLE_STATE: Record<SimpleState, { label: string; bg: string; fg: string }> = {
  available: STATE.available,
  reserved: STATE.reserved,
  occupied: STATE.occupied,
  attention: { label: 'Cần xử lý', bg: '#f97316', fg: '#1c0a00' },
  inactive: STATE.inactive,
};

/**
 * Kiểu "tô nhạt" của màn Thu ngân (10/12/2026, hướng "Dải việc trên, sơ đồ rộng"): bàn không tô đặc màu nữa mà là
 * nền nhạt + viền 2px + một chữ trạng thái. Màu theo bộ chàm của Quản lý; nhóm cùng màu thì phân biệt bằng chữ.
 * Quản lý (simple) vẫn dùng STATE ở trên; Phục vụ dùng TINT từ 11/12/2026 (bàn chờ xác nhận tô hồng — PINK_CONFIRM).
 */
export type TintGroup = 'free' | 'seated' | 'message' | 'ready' | 'calling' | 'late' | 'reserved' | 'inactive';
export const TINT: Record<TintGroup, { label: string; border: string; bg: string; fg: string; dashed?: boolean }> = {
  free: { label: 'Trống', border: 'var(--border-strong)', bg: 'var(--bg-surface)', fg: 'var(--text-muted)' },
  seated: { label: 'Có khách', border: 'var(--accent)', bg: 'var(--accent-soft)', fg: 'var(--accent)' },
  // Nhắn nhà hàng (V37): khách có tin chưa đọc — viền chàm đậm 3px + huy hiệu số tin ở góc dưới trái bàn.
  message: { label: 'Khách nhắn', border: 'var(--accent)', bg: 'var(--accent-soft)', fg: 'var(--accent)' },
  ready: { label: 'Món đã xong', border: 'var(--success)', bg: 'var(--success-soft)', fg: 'var(--success)' },
  calling: { label: 'Gọi tính tiền', border: 'var(--marigold)', bg: 'var(--warning-soft)', fg: 'var(--marigold-text)' },
  late: { label: 'Chờ món lâu', border: 'var(--danger)', bg: 'var(--danger-soft)', fg: 'var(--danger-text)' },
  reserved: { label: 'Đặt trước', border: 'var(--plum)', bg: 'var(--bg-surface)', fg: 'var(--plum-text)', dashed: true },
  inactive: { label: 'Ngưng sử dụng', border: 'var(--border-strong)', bg: 'var(--bg-subtle)', fg: 'var(--text-muted)' },
};
/** Trạng thái bàn theo cách nhìn của thu ngân (V37: "calling" = khách có tin nhắn chưa đọc). */
export function tintState(t: FloorTable): TableState {
  return stateOf(t);
}
export const TINT_OF: Record<TableState, TintGroup> = {
  available: 'free',
  reserved: 'reserved',
  occupied: 'seated',
  confirm: 'seated',
  ready: 'ready',
  calling: 'message',
  payment: 'calling',
  late: 'late',
  inactive: 'inactive',
};
export const tintGroup = (t: FloorTable): TintGroup => TINT_OF[tintState(t)];
export const TINT_LEGEND: TintGroup[] = ['free', 'seated', 'message', 'calling', 'late', 'ready', 'reserved'];
/** Khu Phục vụ: bàn có món khách gửi chờ xác nhận. */
export const PINK_CONFIRM = { label: 'Chờ xác nhận', border: 'var(--pink)', bg: 'var(--pink-soft)', fg: 'var(--pink-text)', dashed: false };
/** Bàn đặt trước mà đã quá giờ hẹn, khách chưa tới: viền đỏ đứt. */
const LATE_ARRIVAL = { border: 'var(--danger)', fg: 'var(--danger-text)' };
export const reservationLate = (t: FloorTable) => Boolean(!t.order && t.reservation && new Date(t.reservation.time).getTime() < Date.now());
/** Tên trạng thái ở khung chi tiết bàn (khớp chữ trên bàn kiểu tô nhạt). */
export const tintLabel = (t: FloorTable) => {
  const st = tintState(t);
  return st === 'occupied' ? 'Có khách' : st === 'available' ? 'Trống' : tintText(t);
};
/** Chữ ngắn dưới mã bàn ở kiểu tô nhạt. */
export function tintText(t: FloorTable): string {
  const st = tintState(t);
  if (st === 'available') return `${t.seats} ghế`;
  if (st === 'inactive') return 'Ngưng';
  if (st === 'reserved') {
    if (!t.reservation) return 'Đặt trước';
    // Quá giờ hẹn mà khách chưa tới: nói bằng chữ, không chỉ bằng màu đỏ (audit 11/12).
    const late = Math.floor((Date.now() - new Date(t.reservation.time).getTime()) / 60_000);
    return reservationLate(t) && late >= 1 ? `Trễ ${late} phút` : `đặt ${hhmm(t.reservation.time)}`;
  }
  if (st === 'confirm') return 'Chờ xác nhận';
  if (st === 'calling') return 'Khách nhắn';
  if (st === 'payment') return t.order?.locked ? 'Chờ thu tiền' : 'Gọi tính tiền';
  if (st === 'late') return 'Chờ món lâu';
  if (st === 'ready') return 'Món đã xong';
  return 'Có khách';
}
export function tintOf(t: FloorTable) {
  const g = TINT[tintGroup(t)];
  return reservationLate(t) && tintState(t) === 'reserved' ? { ...g, ...LATE_ARRIVAL } : g;
}

export const LEGEND: TableState[] = ['available', 'reserved', 'occupied', 'confirm', 'ready', 'calling', 'payment', 'late', 'inactive'];
export const SOON_MS = 2 * 60 * 60_000; // đặt bàn trong 2 giờ tới thì hiện trên bàn trống

export const minutesSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const DAY_MIN = 24 * 60;
const ddmm = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}`;
};
/** Đã ngồi bao lâu, dạng gọn trên sơ đồ: 45′, 1h20; quá một ngày thì ghi ngày mở đơn ("từ 16/11") thay vì "525h51". */
export const elapsed = (iso: string) => {
  const m = minutesSince(iso);
  if (m >= DAY_MIN) return `từ ${ddmm(iso)}`;
  return m < 60 ? `${m}′` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
};
/** Dạng đầy đủ cho khung chi tiết: "45 phút", "1 giờ 20 phút", "từ 16/11 (21 ngày)". */
export const elapsedLong = (iso: string) => {
  const m = minutesSince(iso);
  if (m >= DAY_MIN) return `từ ${ddmm(iso)} (${Math.floor(m / DAY_MIN)} ngày)`;
  if (m < 60) return `${m} phút`;
  return `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`;
};
/** Đơn mở quá một ngày: gần như chắc là quên đóng — sơ đồ Quản lý tính là "Cần xử lý". */
export const isStale = (t: FloorTable) => Boolean(t.order && minutesSince(t.order.openedAt) >= DAY_MIN);

/** Bàn trống có khách đặt sắp tới (trong 2 giờ tới, hoặc đã tới giờ nhưng chưa nhận bàn). */
export function soonReservation(t: FloorTable) {
  if (!t.reservation) return null;
  const diff = new Date(t.reservation.time).getTime() - Date.now();
  return diff <= SOON_MS ? t.reservation : null;
}

/** Ưu tiên việc cần làm ngay: món chờ xác nhận > khách gọi > chờ thanh toán > quá giờ > món chờ mang ra > có khách. */
/**
 * Tên trạng thái của MỘT bàn (#30): "Chờ thanh toán" chỉ khi đã lập hóa đơn (khớp trang đơn / danh sách đơn);
 * khách mới bấm gọi thanh toán, chưa có hóa đơn → "Khách gọi thanh toán" (đơn vẫn là "Đang mở").
 */
export function stateLabel(t: FloorTable): string {
  const st = stateOf(t);
  if (st === 'payment' && t.order && !t.order.locked) return 'Khách gọi thanh toán';
  return STATE[st].label;
}

export function stateOf(t: FloorTable): TableState {
  if (t.status === 'inactive') return 'inactive';
  const o = t.order;
  // Nhắn nhà hàng (V37): có tin chưa đọc — kể cả bàn chưa mở ("Bàn nhờ mở bàn"). Sơ đồ phục vụ luôn 0.
  // BUG-020: khách đã bấm gọi thanh toán thì báo "Khách gọi thanh toán" trước — tin nhắn chưa đọc vẫn hiện ở khung tin.
  if (o && t.paymentRequest && o.unconfirmedCount === 0) return 'payment';
  if (t.unreadMessages > 0 && !(o && o.unconfirmedCount > 0)) return 'calling';
  if (o) {
    if (o.unconfirmedCount > 0) return 'confirm';
    if (o.locked || t.paymentRequest) return 'payment';
    if (o.lateCount > 0) return 'late';
    if (o.readyCount > 0) return 'ready';
    return 'occupied';
  }
  if (t.status === 'reserved' || soonReservation(t)) return 'reserved';
  return 'available';
}

/** Số khách: thu ngân / phục vụ đã nhập, không thì lấy từ phiếu đặt bàn. */
export const guestsOf = (t: FloorTable) => t.order?.guests ?? (t.order && t.reservation ? t.reservation.guests : null);

/* ---------------------------------------------------------------- Sơ đồ tầng: lưới, vùng khu, tường (mục B7) */

/** Khung đang xem trên sơ đồ tầng (ô): cả tầng, hoặc cắt quanh một khu. */
export interface PlanWindow {
  x: number;
  y: number;
  cols: number;
  rows: number;
}

export interface PlanZone {
  id: string;
  name: string;
  zone: Zone;
  /** Tô đậm hơn (đang chọn / đang vẽ). */
  active?: boolean;
}

export const WALL_STYLE: Record<WallKind, { label: string; width: number; dash?: string; color: string }> = {
  outer: { label: 'Tường ngoài', width: 7, color: '#3f4a55' },
  inner: { label: 'Vách trong', width: 3.5, color: '#6b7682' },
  fence: { label: 'Hàng rào', width: 3, dash: '10 7', color: '#8a7a5c' },
};

/** Khung cả tầng. */
export const floorWindow = (f: Floor): PlanWindow => ({ x: 0, y: 0, cols: f.cols, rows: f.rows });

/**
 * Khung cắt quanh một khu (thu ngân / phục vụ xem từng khu): vùng khu nếu đã vẽ, gộp thêm các bàn của khu,
 * nới 1 ô mỗi phía cho thấy tường quanh khu, không vượt quá tầng.
 */
export function areaWindow(f: Floor | undefined, zone: Zone | null, tables: { x: number; y: number }[]): PlanWindow {
  const xs = tables.map((t) => t.x), ys = tables.map((t) => t.y);
  let x1 = zone ? zone.x : Math.min(...xs, Infinity), y1 = zone ? zone.y : Math.min(...ys, Infinity);
  let x2 = zone ? zone.x + zone.w : Math.max(...xs.map((v) => v + 1), -Infinity), y2 = zone ? zone.y + zone.h : Math.max(...ys.map((v) => v + 1), -Infinity);
  xs.forEach((v) => { x1 = Math.min(x1, v); x2 = Math.max(x2, v + 1); });
  ys.forEach((v) => { y1 = Math.min(y1, v); y2 = Math.max(y2, v + 1); });
  if (!Number.isFinite(x1) || !Number.isFinite(x2)) return { x: 0, y: 0, cols: f?.cols ?? 8, rows: f?.rows ?? 5 };
  const maxC = f?.cols ?? x2 + 1, maxR = f?.rows ?? y2 + 1;
  x1 = Math.max(0, x1 - 1); y1 = Math.max(0, y1 - 1);
  x2 = Math.min(maxC, x2 + 1); y2 = Math.min(maxR, y2 + 1);
  return { x: x1, y: y1, cols: x2 - x1, rows: y2 - y1 };
}

/** Nền sơ đồ: lưới nửa ô, vùng khu tô gạch chéo + tên, tường. Vẽ bằng SVG theo khung đang xem. */
export function PlanBackdrop({ win, cell, walls, zones, children, htmlLabels = false }: { win: PlanWindow; cell: number; walls: Wall[]; zones: PlanZone[]; children?: ReactNode; /** Tên khu vẽ ở lớp trên bàn (ZoneLabels) thay vì trong SVG nền. */ htmlLabels?: boolean }) {
  const W = win.cols * cell, H = win.rows * cell;
  const X = (v: number) => (v - win.x) * cell, Y = (v: number) => (v - win.y) * cell;
  const k = cell / CELL;
  return (
    <svg width={W} height={H} className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
      <defs>
        <pattern id="plan-grid" width={cell / 2} height={cell / 2} patternUnits="userSpaceOnUse" x={0} y={0}>
          <path d={`M ${cell / 2} 0 L 0 0 0 ${cell / 2}`} fill="none" stroke="var(--border)" strokeWidth={1} />
        </pattern>
        <pattern id="plan-hatch" width={10} height={10} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={10} stroke="var(--accent)" strokeOpacity={0.14} strokeWidth={4} />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#plan-grid)" />
      {zones.map((z) => (
        <g key={z.id}>
          <rect
            x={X(z.zone.x) + 3} y={Y(z.zone.y) + 3} width={z.zone.w * cell - 6} height={z.zone.h * cell - 6} rx={12 * k}
            fill="url(#plan-hatch)" stroke="var(--accent)" strokeOpacity={z.active ? 0.9 : 0.35} strokeWidth={z.active ? 2.5 : 1.5} strokeDasharray={z.active ? undefined : '6 5'}
          />
          {z.name && !htmlLabels ? (() => {
            // Nhãn tên khu nằm trên đường viền vùng (không bị bàn ở góc vùng che).
            const fs = Math.max(12, 13 * k);
            const h = fs + 8;
            const w = z.name.length * fs * 0.56 + 14;
            const lx = X(z.zone.x) + 14, ly = Y(z.zone.y) + 3 - h / 2;
            return (
              <g>
                <rect x={lx} y={ly} width={w} height={h} rx={h / 2} fill="var(--bg-surface)" stroke="var(--accent)" strokeOpacity={0.45} />
                <text x={lx + w / 2} y={ly + h / 2} dominantBaseline="central" textAnchor="middle" fontSize={fs} fontWeight={700} fill="var(--accent)">
                  {z.name}
                </text>
              </g>
            );
          })() : null}
        </g>
      ))}
      {walls.map((w, i) => {
        const st = WALL_STYLE[w.kind];
        return (
          <line key={i} x1={X(w.x1)} y1={Y(w.y1)} x2={X(w.x2)} y2={Y(w.y2)} stroke={st.color} strokeWidth={st.width * Math.max(0.6, k)} strokeLinecap="round" strokeDasharray={st.dash} />
        );
      })}
      {children}
    </svg>
  );
}

/** Vùng khu của các khu trên một tầng (đã vẽ vùng). */
export const zonesOf = (areas: { id: string; name: string; floorId: string; zone: Zone | null }[], floorId: string): PlanZone[] =>
  areas.filter((a) => a.floorId === floorId && a.zone).map((a) => ({ id: a.id, name: a.name, zone: a.zone! }));

export function FloorCanvas({ floor, floorId, win, tables, zoom, selected, onSelect, showZoneNames = true, tableScale = 1, simple = false, tint = false, pinkConfirm = false }: {
  floor: CashierFloor;
  floorId: string;
  win: PlanWindow;
  tables: FloorTable[];
  zoom: number;
  selected: string | null;
  onSelect: (id: string) => void;
  showZoneNames?: boolean;
  /** Tô theo 5 nhóm SIMPLE_STATE (sơ đồ xem tổng quát của Quản lý). */
  simple?: boolean;
  /** Vẽ bàn to hơn so với ô lưới (màn POS thu ngân xem cả tầng); tối đa ~1,1 để bàn kề nhau không chạm. */
  tableScale?: number;
  /** Kiểu tô nhạt của màn Thu ngân (TINT). */
  tint?: boolean;
  /** Khu Phục vụ (11/12/2026): bàn có đơn chờ xác nhận tô hồng (khớp thẻ bàn của phục vụ); thu ngân giữ màu "có khách". */
  pinkConfirm?: boolean;
}) {
  const cell = CELL * zoom;
  const fl = floor.floors.find((x) => x.id === floorId);
  const style: CSSProperties = { width: win.cols * cell, height: win.rows * cell };
  if (!tables.length && !fl) return <p className="py-16 text-center text-[14px] text-[var(--text-muted)]">Khu vực này chưa có bàn.</p>;
  const zones = zonesOf(floor.areas, floorId).map((z) => (showZoneNames ? z : { ...z, name: '' }));
  return (
    <div className="relative mx-auto rounded-[var(--radius-menu,18px)] border border-[var(--border)] bg-[var(--bg-surface)]" style={style}>
      <PlanBackdrop win={win} cell={cell} walls={fl?.walls ?? []} zones={zones} htmlLabels={tint} />
      {tables.length === 0 ? <p className="absolute inset-0 grid place-items-center text-[14px] text-[var(--text-muted)]">Khu vực này chưa có bàn.</p> : null}
      {tables.map((t) => (
        <div key={t.id} className="absolute grid place-items-center" style={{ left: (t.x - win.x) * cell, top: (t.y - win.y) * cell, width: cell, height: cell }}>
          {tint ? <TintTable t={t} zoom={zoom * tableScale} selected={selected === t.id} onClick={() => onSelect(t.id)} pinkConfirm={pinkConfirm} /> : <TableShape t={t} zoom={zoom * tableScale} simple={simple} selected={selected === t.id} onClick={() => onSelect(t.id)} />}
        </div>
      ))}
      {tint ? <ZoneLabels zones={zones} win={win} cell={cell} badgeFs={Math.max(12, 10.5 * zoom * tableScale)} /> : null}
    </div>
  );
}

/**
 * Tên khu ở lớp TRÊN bàn (màn Thu ngân), nền trắng, không nhận bấm. 11/12: đặt hẳn PHÍA TRÊN đường viền đầu vùng khu,
 * cao hơn hàng ô số phút của bàn sát mép (ô đó nhô lên 0,7 cỡ chữ) — trước đó ô số phút đè mất chữ ("Sảnh c… 10′").
 */
function ZoneLabels({ zones, win, cell, badgeFs }: { zones: PlanZone[]; win: PlanWindow; cell: number; /** Cỡ chữ ô số phút của bàn. */ badgeFs: number }) {
  return (
    <>
      {zones.filter((z) => z.name).map((z) => (
        <span
          key={z.id}
          aria-hidden
          className="pointer-events-none absolute z-[5] -translate-y-full whitespace-nowrap rounded-full border border-[var(--accent-border)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[12px] font-bold leading-4 text-[var(--accent)]"
          style={{ left: (z.zone.x - win.x) * cell + 14, top: (z.zone.y - win.y) * cell - badgeFs * 0.7 - 3 }}
        >
          {z.name}
        </span>
      ))}
    </>
  );
}

/** Vị trí ghế quanh bàn theo số ghế (tối đa 12 ghế được vẽ). */
export function chairs(shape: FloorTable['shape'], seats: number, w: number, h: number) {
  const n = Math.min(seats, 12);
  const out: { x: number; y: number; r: number }[] = [];
  if (shape === 'round') {
    const R = w / 2 + 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      out.push({ x: w / 2 + Math.cos(a) * R, y: h / 2 + Math.sin(a) * R, r: (a * 180) / Math.PI + 90 });
    }
    return out;
  }
  // Bàn vuông / chữ nhật: chia ghế cho 4 cạnh (cạnh dài nhận nhiều hơn).
  const longTB = w >= h;
  const sides = { top: 0, bottom: 0, left: 0, right: 0 };
  const order: (keyof typeof sides)[] = longTB ? ['top', 'bottom', 'top', 'bottom', 'left', 'right'] : ['left', 'right', 'left', 'right', 'top', 'bottom'];
  for (let i = 0; i < n; i++) sides[order[i % order.length]]++;
  const place = (count: number, side: keyof typeof sides) => {
    for (let i = 0; i < count; i++) {
      const p = (i + 1) / (count + 1);
      if (side === 'top') out.push({ x: w * p, y: -9, r: 0 });
      if (side === 'bottom') out.push({ x: w * p, y: h + 9, r: 180 });
      if (side === 'left') out.push({ x: -9, y: h * p, r: 270 });
      if (side === 'right') out.push({ x: w + 9, y: h * p, r: 90 });
    }
  };
  (Object.keys(sides) as (keyof typeof sides)[]).forEach((s) => place(sides[s], s));
  return out;
}

/* #31: chữ trên sơ đồ tối thiểu 12px (mã bàn 14px) dù thu nhỏ — trước đây xuống tới 8,5px. */
export function TableShape({ t, zoom, selected, onClick, simple = false }: { t: FloorTable; zoom: number; selected: boolean; onClick: () => void; simple?: boolean }) {
  const st = stateOf(t);
  const s = simple ? SIMPLE_STATE[simpleOf(t)] : STATE[st];
  const base = 78 * zoom;
  const w = t.shape === 'rect' ? base * 1.45 : base;
  const h = t.shape === 'rect' ? base * 0.85 : base;
  const g = guestsOf(t);
  const soon = !t.order ? soonReservation(t) : null;
  const label = t.order ? formatCurrency(t.order.subtotal) : soon ? `${soon.customerName} · ${hhmm(soon.time)}` : null;
  // Chữ tối thiểu 12px (#31) không co theo sơ đồ: khi thu nhỏ (< 60%) ẩn dòng dưới bàn để không đè bàn bên cạnh
  // (vẫn xem được qua title / bấm bàn), và đẩy nhãn thời gian lên hẳn trên bàn để không che mã bàn.
  const small = zoom < 0.6;
  const badgeFs = Math.max(12, 10.5 * zoom);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={`Bàn ${t.code}: ${stateLabel(t)}`}
      title={label ? `Bàn ${t.code} · ${t.seats} ghế · ${label}` : `Bàn ${t.code} · ${t.seats} ghế`}
      aria-pressed={selected}
      data-table={t.code}
      className="group relative flex flex-col items-center outline-none"
    >
      <span className="relative block transition-transform group-hover:scale-[1.04]" style={{ width: w, height: h }}>
        {chairs(t.shape, t.seats, w, h).map((c, i) => (
          <span
            key={i}
            className="absolute block rounded-[4px]"
            style={{ width: 16 * zoom, height: 7 * zoom, left: c.x, top: c.y, transform: `translate(-50%, -50%) rotate(${c.r}deg)`, background: st === 'available' ? '#c9d1d9' : s.bg, opacity: st === 'available' ? 1 : 0.55 }}
          />
        ))}
        <span
          className={cn('absolute inset-0 grid place-items-center shadow-[0_4px_10px_rgba(15,26,20,0.12)]', st === 'calling' && 'pos-call', selected && 'ring-[3px] ring-[var(--text-primary)] ring-offset-2')}
          style={{
            background: st === 'inactive' ? `repeating-linear-gradient(135deg, ${s.bg} 0 6px, #b8bec6 6px 12px)` : s.bg,
            color: s.fg,
            borderRadius: t.shape === 'round' ? '50%' : 14 * zoom,
          }}
        >
          <span className="text-center leading-none">
            {/* Thu nhỏ (< 60%): chỉ hiện mã bàn cho vừa bàn; số ghế xem khi bấm bàn / di chuột (title). */}
            <span className="block whitespace-nowrap font-extrabold" style={{ fontSize: small ? Math.max(12, 19 * zoom) : Math.max(14, 19 * zoom) }}>{t.code}</span>
            {small ? null : <span className="mt-0.5 block whitespace-nowrap font-mono font-semibold opacity-90" style={{ fontSize: Math.max(12, 10.5 * zoom) }}>{g ? `${g}/${t.seats}` : `${t.seats} ghế`}</span>}
          </span>
        </span>
        {t.order ? (
          <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--bg-surface)] px-1.5 font-mono font-bold shadow-sm" style={{ top: small ? -(badgeFs + 8) : Math.min(-10 * zoom, -badgeFs), fontSize: badgeFs, color: st === 'late' || isStale(t) ? 'var(--danger)' : 'var(--text-primary)' }}>
            {elapsed(t.order.openedAt)}
          </span>
        ) : null}
        {t.order?.readyCount ? (
          <span className="absolute grid place-items-center rounded-full bg-[#15803d] font-mono font-bold text-white ring-2 ring-white" style={{ right: -6 * zoom, bottom: -6 * zoom, width: Math.max(20, 18 * zoom), height: Math.max(20, 18 * zoom), fontSize: Math.max(12, 10 * zoom) }} title={`${t.order.readyCount} món chờ mang ra`}>
            {t.order.readyCount}
          </span>
        ) : null}
      </span>
      {small ? (
        <span aria-hidden style={{ minHeight: 14 * zoom }} />
      ) : (
        <span className={cn('mt-3 max-w-[140px] truncate text-center font-medium', soon ? 'text-[#7c3aed]' : 'text-[var(--text-secondary)]')} style={{ fontSize: Math.max(12, 11.5 * zoom), minHeight: 14 * zoom }}>{label ?? ''}</span>
      )}
    </button>
  );
}

/**
 * Bàn kiểu tô nhạt (màn Thu ngân 10/12/2026): nền nhạt + viền 2px theo nhóm màu, mã bàn + một chữ trạng thái ngay
 * trong bàn (không chỉ dựa vào màu). Ghế nhạt cùng màu viền. Dưới bàn: tạm tính / tên khách đặt như kiểu cũ.
 */
export function TintTable({ t, zoom, selected, onClick, pinkConfirm = false }: { t: FloorTable; zoom: number; selected: boolean; onClick: () => void; pinkConfirm?: boolean }) {
  const st = tintState(t);
  const c = pinkConfirm && st === 'confirm' ? PINK_CONFIRM : tintOf(t);
  const small = zoom < 0.6;
  // Đủ chỗ cho chữ trạng thái 12px (vd. "Gọi tính tiền") trong bàn; thu nhỏ quá thì chỉ còn mã bàn.
  const base = Math.max(78 * zoom, small ? 0 : 84);
  const w = t.shape === 'rect' ? base * 1.45 : base;
  const h = t.shape === 'rect' ? base * 0.85 : base;
  const soon = !t.order ? soonReservation(t) : null;
  const label = t.order ? formatCurrency(t.order.subtotal) : soon ? `${soon.customerName} · ${hhmm(soon.time)}` : null;
  const text = tintText(t);
  const badgeFs = Math.max(12, 10.5 * zoom);
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      aria-label={`Bàn ${t.code}: ${tintLabel(t)}${label ? `, ${label}` : ''}`}
      title={label ? `Bàn ${t.code} · ${t.seats} ghế · ${label}` : `Bàn ${t.code} · ${t.seats} ghế`}
      aria-pressed={selected}
      data-table={t.code}
      className="group relative flex flex-col items-center rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-4"
    >
      <span className="relative block transition-transform duration-150 group-hover:scale-[1.03]" style={{ width: w, height: h }}>
        {chairs(t.shape, t.seats, w, h).map((p, i) => (
          <span key={i} className="absolute block rounded-[3px]" style={{ width: 16 * zoom, height: 6 * zoom, left: p.x, top: p.y, transform: `translate(-50%, -50%) rotate(${p.r}deg)`, background: c.border, opacity: 0.45 }} />
        ))}
        <span
          className={cn('absolute inset-0 grid place-items-center', selected && 'ring-[3px] ring-[var(--accent)] ring-offset-[3px] ring-offset-[var(--bg-surface)]')}
          style={{
            background: t.status === 'inactive' ? 'repeating-linear-gradient(135deg, var(--bg-subtle) 0 6px, var(--border) 6px 12px)' : c.bg,
            color: c.fg,
            border: `${st === 'calling' ? 3 : 2}px ${c.dashed ? 'dashed' : 'solid'} ${c.border}`,
            borderRadius: t.shape === 'round' ? '50%' : 8 * zoom,
          }}
        >
          <span className="px-1 text-center leading-tight">
            <span className="block whitespace-nowrap font-bold text-[var(--text-primary)]" style={{ fontSize: Math.max(14, 18 * zoom) }}>{t.code}</span>
            {small ? null : <span className="block whitespace-nowrap font-semibold" style={{ fontSize: Math.max(12, 11 * zoom) }}>{text}</span>}
          </span>
        </span>
        {t.order ? (
          // Thời gian ngồi ở góc trên phải (không trùng hàng tên khu ở góc trên trái vùng).
          <span className="absolute z-[4] translate-x-1/3 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 font-mono font-semibold leading-[1.35] text-[var(--text-secondary)]" style={{ right: 0, top: -(badgeFs * 0.7), fontSize: badgeFs }}>
            {elapsed(t.order.openedAt)}
          </span>
        ) : null}
        {t.unreadMessages > 0 ? (
          <span className="absolute grid place-items-center rounded-full bg-[var(--accent)] font-mono font-bold text-white ring-2 ring-white" style={{ left: -6 * zoom, bottom: -6 * zoom, width: Math.max(20, 18 * zoom), height: Math.max(20, 18 * zoom), fontSize: Math.max(12, 10 * zoom) }} title={`${t.unreadMessages} tin nhắn chưa đọc`}>
            {t.unreadMessages}
          </span>
        ) : null}
        {t.order?.readyCount && st !== 'ready' ? (
          <span className="absolute grid place-items-center rounded-full bg-[var(--success)] font-mono font-bold text-white ring-2 ring-white" style={{ right: -6 * zoom, bottom: -6 * zoom, width: Math.max(20, 18 * zoom), height: Math.max(20, 18 * zoom), fontSize: Math.max(12, 10 * zoom) }} title={`${t.order.readyCount} món chờ mang ra`}>
            {t.order.readyCount}
          </span>
        ) : null}
      </span>
      {small ? (
        <span aria-hidden style={{ minHeight: 14 * zoom }} />
      ) : (
        <span className={cn('mt-3 max-w-[140px] truncate text-center font-medium', soon ? 'text-[var(--plum-text)]' : 'text-[var(--text-secondary)]')} style={{ fontSize: Math.max(12, 11.5 * zoom), minHeight: 14 * zoom }}>{label ?? ''}</span>
      )}
    </button>
  );
}
