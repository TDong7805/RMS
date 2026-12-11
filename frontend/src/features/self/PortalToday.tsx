import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, ClipboardCheck, FileText, HandPlatter, History, Package, Users } from 'lucide-react';
import { getClock, getMyShifts, SELF_KEYS } from '@/api/self';
import { ClockTab } from '@/features/self/MyInfo';
import { PORTAL_PATHS } from '@/features/self/StaffPortalShell';
import { addDays, dm, hhmm, monday, pad, parseYmd, useNow, ymd } from '@/features/self/dates';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

/*
 * Trang chủ Cổng nhân viên trên điện thoại (10/12/2026, hướng "Dải việc trên"): trong đầu trang màu chàm là dải tuần (T2–CN,
 * chấm = ngày có ca) và dải giờ 05:00–24:00 của ngày đang chọn, vạch đỏ = bây giờ. Thân trang: thẻ vào / tan ca (ClockTab),
 * danh sách "Của bạn", "Khu làm việc của bạn" (kho) và "Việc văn phòng" (thu ngân).
 */

const DAY_NAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const START_H = 5, END_H = 24;

export function PortalWeekHero() {
  const now = useNow();
  const today = ymd(new Date(now));
  // Tính lại theo "hôm nay" để trang mở qua nửa đêm vẫn đúng tuần.
  const days = useMemo(() => { const m = monday(parseYmd(today) ?? new Date()); return Array.from({ length: 7 }, (_, i) => addDays(m, i)); }, [today]);
  const from = ymd(days[0]), to = ymd(days[6]);
  const q = useQuery({ queryKey: SELF_KEYS.shifts(from, to), queryFn: () => getMyShifts(from, to) });
  const [sel, setSel] = useState(today);
  const list = (q.data ?? []).filter((s) => s.date === sel);
  const selDate = days.find((d) => ymd(d) === sel) ?? new Date();
  const day0 = new Date(selDate.getFullYear(), selDate.getMonth(), selDate.getDate()).getTime();
  const pct = (t: number) => Math.max(0, Math.min(100, ((t - day0) / 3_600_000 - START_H) / (END_H - START_H) * 100));
  const isToday = sel === today;
  // Vạch "bây giờ" chỉ vẽ khi nằm trong dải 05:00–24:00 (0–5 giờ sáng không ghim sai vào mốc 05:00).
  const nowH = (now - day0) / 3_600_000;
  const showNow = isToday && nowH >= START_H && nowH <= END_H;

  return (
    <div>
      <div role="group" aria-label="Ca làm tuần này" className="grid grid-cols-7 gap-1">
        {days.map((d, i) => {
          const key = ymd(d);
          const has = (q.data ?? []).some((s) => s.date === key);
          const on = key === sel;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              aria-label={`${DAY_NAMES[i]} ${dm(d)}${has ? ', có ca' : ', nghỉ'}${key === today ? ', hôm nay' : ''}`}
              onClick={() => setSel(key)}
              className={cn(
                'flex h-14 flex-col items-center justify-center rounded-[7px] text-[12px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white',
                on ? 'bg-white text-[var(--text-muted)]' : 'text-[var(--on-accent-muted)] hover:bg-white/10',
                key === today && !on && 'shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.55)]',
              )}
            >
              {DAY_NAMES[i]}
              <b className={cn('text-[16px] leading-tight', on ? 'text-[var(--accent)]' : 'text-white')}>{d.getDate()}</b>
              <i aria-hidden className={cn('mt-0.5 h-[5px] w-[5px] rounded-full', has ? (on ? 'bg-[var(--accent)]' : 'bg-white/70') : 'bg-transparent')} />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex min-h-11 items-center justify-between gap-2 text-[12px] text-[var(--on-accent-muted)]">
        <span>
          {isToday ? 'Hôm nay' : selDate.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' })} ·{' '}
          <b className="text-white">{list.length ? list.map((s) => `${s.shiftName} ${hhmm(s.start)}–${hhmm(s.end)}`).join(', ') : q.data ? 'Nghỉ' : '…'}</b>
        </span>
        {isToday ? <span>bây giờ {hhmm(now)}</span> : (
          <button type="button" onClick={() => setSel(today)} className="-mr-2 inline-flex min-h-11 items-center rounded-[6px] px-2 text-[13px] font-semibold text-white underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">Về hôm nay</button>
        )}
      </div>
      <div className="relative h-[34px] rounded-[6px] bg-white/10" aria-hidden>
        {list.map((s) => {
          const a = new Date(s.start).getTime(), b = new Date(s.end).getTime();
          const past = b < now;
          return (
            <span
              key={s.id}
              className={cn('absolute bottom-1 top-1 flex items-center overflow-hidden whitespace-nowrap rounded-[4px] px-2 text-[12px] font-bold',
                past ? 'border border-dashed border-white/80 text-white' : 'bg-white text-[var(--accent)]')}
              style={{ left: `${pct(a)}%`, width: `${Math.max(4, pct(b) - pct(a))}%` }}
            >
              {s.shiftName}{past ? ' · đã qua' : ''}
            </span>
          );
        })}
        {showNow ? <span className="absolute -bottom-1 -top-1 w-[2px] bg-[var(--on-accent-now)]" style={{ left: `${pct(now)}%` }} /> : null}
      </div>
      <div className="mt-1 flex justify-between text-[12px] text-[var(--on-accent-muted)]" aria-hidden>
        {[5, 10, 15, 20, 24].map((h) => <span key={h}>{pad(h)}:00</span>)}
      </div>
    </div>
  );
}

/** Một dòng trong danh sách lối vào (cao ≥ 56px, bấm cả dòng). */
function Row({ to, icon: Icon, title, sub }: { to: string; icon: typeof History; title: string; sub?: string }) {
  return (
    <li>
      <Link to={to} className="flex min-h-14 items-center gap-3 px-3 py-2 transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[6px] bg-[var(--accent-soft)] text-[var(--accent)]"><Icon size={17} aria-hidden /></span>
        <span className="min-w-0 flex-1 leading-tight">
          <b className="block text-[14px]">{title}</b>
          {sub ? <span className="block text-[12px] text-[var(--text-muted)]">{sub}</span> : null}
        </span>
        <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
      </Link>
    </li>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-2">
      <h2 className="px-0.5 text-[13px] font-bold text-[var(--text-secondary)]">{title}</h2>
      <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)]">{children}</ul>
    </section>
  );
}

export function PortalTodayBody() {
  const { data: user } = useAuth();
  const clock = useQuery({ queryKey: SELF_KEYS.clock, queryFn: getClock, refetchInterval: 30_000 });
  const last = clock.data?.recent[0];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <ClockTab compact />
      <Group title="Của bạn">
        <Row to={`${PORTAL_PATHS.home}?tab=history`} icon={History} title="Lịch sử chấm công" sub={last ? `Gần nhất ${dm(new Date(last.checkIn))}` : undefined} />
        <Row to={`${PORTAL_PATHS.home}?tab=payslips`} icon={FileText} title="Phiếu lương" sub="Các kỳ đã chốt" />
      </Group>
      {user?.role === 'warehouse' ? (
        <Group title="Khu làm việc của bạn">
          <Row to="/kho" icon={Package} title="Về khu Kho" />
        </Group>
      ) : null}
      {user?.role === 'waiter' ? (
        <Group title="Khu làm việc của bạn">
          <Row to="/phuc-vu" icon={HandPlatter} title="Về khu Phục vụ" sub="Việc, sơ đồ bàn, thực đơn" />
        </Group>
      ) : null}
      {user?.role === 'cashier' ? (
        <Group title="Việc văn phòng">
          <Row to={PORTAL_PATHS.attendance} icon={ClipboardCheck} title="Chấm công nhân viên" sub="Của cả quán" />
          <Row to={PORTAL_PATHS.payroll} icon={Users} title="Bảng lương" sub="Của cả quán" />
        </Group>
      ) : null}
    </div>
  );
}
