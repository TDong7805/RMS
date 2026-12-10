import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { getMyAttendance, getMyShifts, SELF_KEYS, type MyShift } from '@/api/self';
import { addDays, dm, hhmm, hoursText, monday, parseYmd, useWide, weekday, ymd } from '@/features/self/dates';
import { cn } from '@/lib/cn';
import type { AttendanceRow } from '@/types';

/**
 * Ca làm của tôi theo tuần (ca, giờ, khu vực phụ trách, đã chấm công hay chưa). Tuần đang xem nằm trên địa chỉ (?tuan=yyyy-mm-dd)
 * để lịch tháng ở trang chủ Cổng nhân viên mở thẳng tới tuần được bấm.
 * Máy tính (10/12/2026, theo portal sinh viên chủ dự án gửi): bảng tuần — cột là ngày, hàng là từng ca, cột hôm nay tô nổi,
 * dòng tổng cuối bảng. Điện thoại: danh sách theo ngày.
 */
export function MyShiftsView() {
  const [params, setParams] = useSearchParams();
  const week = useMemo(() => monday(parseYmd(params.get('tuan')) ?? new Date()), [params]);
  const setWeek = (d: Date) => {
    const next = new URLSearchParams(params);
    if (ymd(monday(d)) === ymd(monday(new Date()))) next.delete('tuan'); else next.set('tuan', ymd(monday(d)));
    setParams(next, { replace: true });
  };
  const wide = useWide();
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [week]);
  const from = ymd(days[0]);
  const to = ymd(days[6]);
  const q = useQuery({ queryKey: SELF_KEYS.shifts(from, to), queryFn: () => getMyShifts(from, to) });
  const att = useQuery({ queryKey: SELF_KEYS.attendance(from, to), queryFn: () => getMyAttendance(from, to) });
  const attNote = att.isError ? <p className="text-[13px] text-[var(--text-muted)]">Chưa tải được giờ chấm công — trạng thái chấm sẽ hiện khi tải lại được.</p> : null;
  const today = ymd(new Date());
  const thisWeek = ymd(week) === ymd(monday(new Date()));
  const move = (n: number) => setWeek(addDays(week, n * 7));
  const range = `${dm(days[0])} – ${dm(days[6])}/${days[6].getFullYear()}`;
  const navBtn = 'grid h-11 w-11 shrink-0 place-items-center rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]';
  const thisWeekCtl = thisWeek
    ? <span className="px-1 text-[13px] font-semibold text-[var(--accent)]">Tuần này</span>
    : <button type="button" onClick={() => setWeek(new Date())} className="h-11 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[14px] font-semibold hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">Về tuần này</button>;

  if (wide) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-semibold">{range}</span>
          <span className="flex-1" />
          <button type="button" aria-label="Tuần trước" onClick={() => move(-1)} className={navBtn}><ChevronLeft size={18} /></button>
          {thisWeekCtl}
          <button type="button" aria-label="Tuần sau" onClick={() => move(1)} className={navBtn}><ChevronRight size={18} /></button>
        </div>
        {attNote}
        {q.isError ? <BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} /> : !q.data ? <Skeleton className="h-72" /> : (
          <WeekTable days={days} shifts={q.data} attendance={att.data} today={today} />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-1">
        <button type="button" aria-label="Tuần trước" onClick={() => move(-1)} className={cn(navBtn, 'border-transparent')}><ChevronLeft size={18} /></button>
        <span className="flex min-w-0 flex-1 flex-col items-center leading-tight">
          <span className="text-[14px] font-semibold">{range}</span>
          {thisWeek ? <span className="text-[12px] font-semibold text-[var(--accent)]">Tuần này</span> : (
            <button type="button" onClick={() => setWeek(new Date())} className="-my-1 min-h-11 px-2 text-[13px] font-semibold text-[var(--accent)] underline-offset-2 hover:underline">Về tuần này</button>
          )}
        </span>
        <button type="button" aria-label="Tuần sau" onClick={() => move(1)} className={cn(navBtn, 'border-transparent')}><ChevronRight size={18} /></button>
      </div>
      {attNote}
      {q.isError ? (
        <BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} />
      ) : !q.data ? (
        <Skeleton className="h-60" />
      ) : q.data.length === 0 ? (
        <EmptyState icon={CalendarClock} title="Tuần này bạn chưa có ca nào" />
      ) : (
        <ul className="space-y-2">
          {days.map((d) => {
            const key = ymd(d);
            const list = q.data.filter((s) => s.date === key);
            const m = att.data ? assign(d, list, att.data.filter((a) => a.date === key)) : null;
            return (
              <li key={key} className={cn('rounded-[8px] border bg-[var(--bg-surface)] p-3', key === today ? 'border-[var(--accent)]' : 'border-[var(--border)]')}>
                <p className={cn('text-[13px] font-bold', key === today ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]')}>
                  {weekday(d)}, {dm(d)}{key === today ? ' · Hôm nay' : ''}
                </p>
                {list.length === 0 ? (
                  <p className="mt-1 text-[13px] text-[var(--text-muted)]">Nghỉ</p>
                ) : (
                  list.map((s) => (
                    <div key={s.id} className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-[15px] font-bold">{s.shiftName}</span>
                      <span className="font-mono text-[14px]">{hhmm(s.start)}–{hhmm(s.end)}</span>
                      {s.areaName ? <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[12px] font-semibold text-[var(--accent)]"><MapPin size={12} />{s.areaName}</span> : null}
                      <span className="w-full text-[13px]">
                        {m?.byShift.get(s.id)?.map(({ a, mark }) => <MarkLine key={a.id} a={a} mark={mark} />)
                          ?? (m && new Date(s.end).getTime() < Date.now()
                            ? (m.outside.length
                              ? <span className="font-semibold text-[var(--marigold-text)]">Chấm ngoài giờ ca</span>
                              : <span className="font-semibold text-[var(--danger-text)]">Không chấm công</span>)
                            : null)}
                      </span>
                    </div>
                  ))
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Giờ "HH:MM" của ngày d (next = sang ngày hôm sau) → mốc thời gian. */
export const at = (d: Date, hm: string, next = false) => { const [h, m] = hm.split(':').map(Number); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (next ? 1 : 0), h, m).getTime(); };
const EARLY_MS = 60 * 60_000;

/**
 * Gán mỗi lượt chấm công cho ca khớp nhất trong ngày (ngày có 2 ca thì không bị hiện ở cả hai): điểm = thời gian trùng với ca;
 * thiếu giờ ra thì xét giờ vào nằm trong [bắt đầu − 1 giờ, kết thúc). Không khớp ca nào → "Ngoài lịch ca".
 */
export type Mark = 'ok' | 'now' | 'off' | 'missing';
export function assign(day: Date, dayShifts: MyShift[], rows: AttendanceRow[]) {
  const byShift = new Map<string, { a: AttendanceRow; mark: Mark }[]>();
  const outside: AttendanceRow[] = [];
  for (const a of rows) {
    const a1 = at(day, a.checkIn);
    const a2 = a.checkOut ? at(day, a.checkOut, a.overnight) : a.missingOut ? a1 : Date.now();
    const open = !a.checkOut && !a.missingOut;
    let best: MyShift | null = null, bestScore = 0, bestMark: Mark = 'off';
    for (const s of dayShifts) {
      const s1 = new Date(s.start).getTime(), s2 = new Date(s.end).getTime();
      const inWindow = a1 >= s1 - EARLY_MS && a1 < s2;
      const overlap = Math.max(0, Math.min(s2, a2) - Math.max(s1, a1));
      const score = overlap > 0 ? overlap : inWindow ? 1 : 0;
      if (score > bestScore) {
        best = s; bestScore = score;
        // Đang trong ca (chưa chấm ra): đúng ca nếu giờ vào nằm trong khung nhận chấm công — không bắt đủ nửa ca (audit 11/12).
        bestMark = a.missingOut ? 'missing' : open ? (inWindow ? 'now' : 'off') : overlap >= (s2 - s1) / 2 ? 'ok' : 'off';
      }
    }
    if (best) byShift.set(best.id, [...(byShift.get(best.id) ?? []), { a, mark: bestMark }]);
    else outside.push(a);
  }
  return { byShift, outside };
}

/**
 * Trạng thái chấm công của một ngày cho chấm trên lịch tháng (dùng chung cách gán với bảng tuần — trước đây lịch chỉ xét
 * "có lượt chấm trong ngày" nên chấm xanh cả ngày bảng tuần ghi "Không chấm công", critique 11/12).
 * ok = mọi ca đã kết thúc đều chấm đúng; off = có lượt chấm lệch ca / ngoài lịch / thiếu giờ ra; null = chưa có lượt chấm.
 */
export function dayMark(day: Date, dayShifts: MyShift[], rows: AttendanceRow[]): 'ok' | 'off' | null {
  if (!rows.length) return null;
  const { byShift, outside } = assign(day, dayShifts, rows);
  if (outside.length) return 'off';
  const marks = [...byShift.values()].flat().map((x) => x.mark);
  if (marks.some((m) => m === 'off' || m === 'missing')) return 'off';
  const ended = dayShifts.filter((s) => new Date(s.end).getTime() < Date.now());
  return ended.every((s) => byShift.has(s.id)) ? 'ok' : 'off';
}

/** Bảng tuần (máy tính): hàng = từng ca trong tuần (xếp theo giờ bắt đầu), cột = ngày; thêm hàng "Ngoài lịch ca" nếu có chấm công không khớp ca nào. */
/** Một dòng trạng thái chấm công dưới giờ ca (bảng tuần + danh sách điện thoại). */
function MarkLine({ a, mark }: { a: AttendanceRow; mark: Mark }) {
  if (mark === 'missing') return <span className="mt-0.5 block font-semibold text-[var(--danger-text)]">Thiếu giờ ra · vào {a.checkIn}</span>;
  const [text, color] = mark === 'ok' ? ['Đã chấm', 'text-[var(--success)]'] : mark === 'now' ? ['Đang trong ca', 'text-[var(--accent)]'] : ['Chấm lệch ca', 'text-[var(--marigold-text)]'];
  return <span className={cn('mt-0.5 block font-semibold', color)}>{text} {a.checkIn}–{a.checkOut ?? '…'}</span>;
}

function WeekTable({ days, shifts, attendance, today }: { days: Date[]; shifts: MyShift[]; attendance: AttendanceRow[] | undefined; today: string }) {
  const rows = useMemo(() => {
    const by = new Map<string, string>();
    [...shifts].sort((a, b) => hhmm(a.start).localeCompare(hhmm(b.start))).forEach((s) => { if (!by.has(s.shiftName)) by.set(s.shiftName, `${hhmm(s.start)}–${hhmm(s.end)}`); });
    return [...by.entries()];
  }, [shifts]);
  const perDay = useMemo(() => new Map(days.map((d) => {
    const k = ymd(d);
    return [k, assign(d, shifts.filter((s) => s.date === k), (attendance ?? []).filter((a) => a.date === k))] as const;
  })), [days, shifts, attendance]);
  const outsideAny = [...perDay.values()].some((v) => v.outside.length);
  const planned = shifts.reduce((s, x) => s + (new Date(x.end).getTime() - new Date(x.start).getTime()) / 3_600_000, 0);
  const worked = (attendance ?? []).reduce((s, a) => s + a.hours, 0);
  const missing = (attendance ?? []).filter((a) => a.missingOut).length;
  const head = 'border-l border-white/15 px-2 py-2.5 text-center text-[13px] font-semibold leading-tight';

  if (rows.length === 0 && !outsideAny) {
    return <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-6"><EmptyState icon={CalendarClock} title="Tuần này bạn chưa có ca nào" /></div>;
  }
  return (
    <div className="overflow-x-auto rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)]">
      <table className="w-full min-w-[760px] table-fixed border-collapse">
        <thead>
          <tr className="bg-[var(--accent)] text-white">
            <th scope="col" className="w-[150px] px-3 py-2.5 text-left text-[13px] font-semibold">Ca làm</th>
            {days.map((d) => {
              const k = ymd(d);
              return (
                <th key={k} scope="col" className={cn(head, k === today && 'bg-white text-[var(--accent)]')}>
                  {weekday(d)}<span className="block text-[12px] font-medium opacity-80">{k === today ? 'Hôm nay' : `${dm(d)}/${d.getFullYear()}`}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, time]) => (
            <tr key={name} className="border-t border-[var(--border)]">
              <th scope="row" className="bg-[var(--bg-subtle)] px-3 py-3 text-left align-top text-[14px] font-bold">{name}<span className="block font-mono text-[12px] font-medium text-[var(--text-muted)]">{time}</span></th>
              {days.map((d) => {
                const k = ymd(d);
                const s = shifts.find((x) => x.date === k && x.shiftName === name);
                const acts = s ? perDay.get(k)?.byShift.get(s.id) ?? [] : [];
                const ended = s ? new Date(s.end).getTime() < Date.now() : false;
                return (
                  <td key={k} className={cn('h-[84px] border-l border-[var(--border)] p-1.5 align-top', k === today && 'bg-[var(--accent-tint)]')}>
                    {s ? (
                      <div className="h-full rounded-[6px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-1.5 text-[12px] leading-snug">
                        <b className="block font-mono text-[13px] text-[var(--accent)]">{hhmm(s.start)}–{hhmm(s.end)}</b>
                        {s.areaName ? <span className="block truncate text-[var(--text-secondary)]">{s.areaName}</span> : null}
                        {acts.length ? acts.map(({ a, mark }) => <MarkLine key={a.id} a={a} mark={mark} />)
                          : !attendance ? null
                          : ended ? (perDay.get(k)?.outside.length
                            ? <span className="mt-0.5 block font-semibold text-[var(--marigold-text)]">Chấm ngoài giờ ca</span>
                            : <span className="mt-0.5 block font-semibold text-[var(--danger-text)]">Không chấm công</span>) : null}
                      </div>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
          {outsideAny ? (
            <tr className="border-t border-[var(--border)]">
              <th scope="row" className="bg-[var(--bg-subtle)] px-3 py-3 text-left align-top text-[14px] font-bold">Ngoài lịch ca<span className="block text-[12px] font-medium text-[var(--text-muted)]">Chấm công không khớp ca nào</span></th>
              {days.map((d) => {
                const k = ymd(d);
                return (
                  <td key={k} className={cn('border-l border-[var(--border)] p-1.5 align-top', k === today && 'bg-[var(--accent-tint)]')}>
                    {(perDay.get(k)?.outside ?? []).map((a) => (
                      <span key={a.id} className="mb-1 block rounded-[6px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-1.5 text-[12px] font-semibold text-[var(--text-secondary)]">
                        {a.checkIn}–{a.checkOut ?? (a.missingOut ? 'thiếu giờ ra' : '…')}
                      </span>
                    ))}
                  </td>
                );
              })}
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr className="border-t border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[13px]">
            <th scope="row" className="px-3 py-2.5 text-left font-bold">Cả tuần</th>
            <td colSpan={7} className="px-3 py-2.5">
              <b>{shifts.length}</b> ca · <b className="font-mono">{hoursText(planned)}</b> giờ theo lịch · <b className="font-mono">{attendance ? hoursText(worked) : '…'}</b> giờ đã chấm
              {missing ? <span className="ml-2 font-semibold text-[var(--danger-text)]">· {missing} lượt thiếu giờ ra</span> : null}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
