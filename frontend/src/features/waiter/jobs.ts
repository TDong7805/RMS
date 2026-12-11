import type { WaiterFloor } from '@/api/waiter';
import { minutesSince, soonReservation } from '@/features/ordering/floorParts';
import type { FloorTable, ReadyItem } from '@/types';

/*
 * Việc của phục vụ (trang "Việc", 11/12/2026): gom từ sơ đồ phục vụ.
 * "Khu của tôi" lấy theo lịch ca (myAreaIds); chưa được gán khu → coi như mọi khu.
 */

const inMine = (data: WaiterFloor, areaId: string | undefined, onlyMine = true) => {
  const mine = data.myAreaIds;
  return !onlyMine || mine.length === 0 || mine.includes(areaId ?? '');
};

/** Món bếp đã xong, đang chờ lấy — chỉ khu của mình (dùng cho âm báo và số trên tab). */
export function readyMineOf(data: WaiterFloor): ReadyItem[] {
  const areaOf = new Map(data.floor.tables.map((t) => [t.id, t.areaId]));
  return data.floor.ready.filter((r) => inMine(data, areaOf.get(r.tableId)));
}

export interface ReadyGroup { tableId: string; code: string; area: string; items: ReadyItem[]; oldest: number }

/** Món xong gom theo bàn, bàn chờ lâu nhất lên đầu. */
export function readyGroups(data: WaiterFloor, onlyMine: boolean): ReadyGroup[] {
  const areaOf = new Map(data.floor.tables.map((t) => [t.id, t.areaId]));
  const areaName = new Map(data.floor.areas.map((a) => [a.id, a.name]));
  const m = new Map<string, ReadyGroup>();
  data.floor.ready
    .filter((r) => inMine(data, areaOf.get(r.tableId), onlyMine))
    .forEach((r) => {
      const g = m.get(r.tableId) ?? { tableId: r.tableId, code: r.tableCode, area: areaName.get(areaOf.get(r.tableId) ?? '') ?? '', items: [], oldest: 0 };
      g.items.push(r);
      g.oldest = Math.max(g.oldest, minutesSince(r.completedAt));
      m.set(r.tableId, g);
    });
  return [...m.values()].sort((a, b) => b.oldest - a.oldest);
}

/** Bàn trống có khách đặt trong 2 giờ tới, gần giờ hẹn nhất lên đầu. */
export function upcomingReservations(data: WaiterFloor, onlyMine: boolean): FloorTable[] {
  return data.floor.tables
    .filter((t) => !t.order && t.status !== 'inactive' && soonReservation(t) && inMine(data, t.areaId, onlyMine))
    .sort((a, b) => new Date(a.reservation!.time).getTime() - new Date(b.reservation!.time).getTime());
}
