import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { getClock, getMyAttendance, getMyPayslips, getMyProfile, getMyShifts, myFacePhotoUrl, SELF_KEYS, type MyShift } from '@/api/self';
import { ClockTab } from '@/features/self/MyInfo';
import { PORTAL_PATHS } from '@/features/self/StaffPortalShell';
import { addDays, dm, hoursText, monday, parseYmd, weekday, ymd } from '@/features/self/dates';
import { dayMark } from '@/features/self/MyShiftsView';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/cn';

/*
 * Trang chủ Cổng nhân viên trên MÁY TÍNH (10/12/2026, học từ portal sinh viên của chủ dự án): khung rộng tối đa 1400px.
 * Hàng trên: hồ sơ · ca tiếp theo (vào / tan ca) · lịch ca tháng (chấm = ngày có ca, xanh = đã chấm công).
 * Hàng số (bấm cả thẻ): ca tuần này · giờ công tháng · phiếu lương mới nhất · trễ / về sớm tháng này. Dưới: chấm công gần
 * đây. Bấm một ngày trên lịch tháng → trang Ca làm (bảng tuần) đúng tuần đó. 1024px: lịch tháng cạnh 4 thẻ số xếp 2×2.
 * Việc văn phòng của thu ngân / "Về khu Kho" đã có trên thanh trên nên không lặp ở đây.
 */

const parse = (s: string) => parseYmd(s) ?? new Date(s);

function Card({ className, children, label }: { className?: string; children: ReactNode; label?: string }) {
  return <section aria-label={label} className={cn('rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)]', className)}>{children}</section>;
}

/* ---------------------------------------------------------------- Hồ sơ */

function ProfileCard() {
  const p = useQuery({ queryKey: SELF_KEYS.profile, queryFn: getMyProfile }).data;
  const face = useQuery({ queryKey: SELF_KEYS.clock, queryFn: getClock }).data?.face.status;
  const initials = p ? p.fullName.split(' ').slice(-2).map((w) => w[0]).join('') : '';
  const row = (k: string, v: ReactNode) => (<><dt className="text-[var(--text-muted)]">{k}</dt><dd className="min-w-0 truncate font-semibold">{v}</dd></>);
  return (
    <Card className="flex gap-4 p-4 [grid-area:p]" label="Hồ sơ">
      {face === 'approved' ? (
        <img src={myFacePhotoUrl()} alt="" className="h-[84px] w-[84px] shrink-0 rounded-[8px] object-cover" />
      ) : (
        <span aria-hidden className="grid h-[84px] w-[84px] shrink-0 place-items-center rounded-[8px] bg-[var(--accent-soft)] text-[28px] font-bold text-[var(--accent)]">{initials}</span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[20px] font-bold tracking-[-0.01em]">{p?.fullName ?? '…'}</h1>
            <p className="mb-2 text-[13px] text-[var(--text-muted)]">{p?.roleName}</p>
          </div>
          <Link to={`${PORTAL_PATHS.home}?tab=profile`} className="-mr-1 -mt-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">
            <Pencil size={14} aria-hidden />Sửa
          </Link>
        </div>
        {p ? (
          <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
            {row('Tên đăng nhập', p.username)}
            {row('Điện thoại', p.phone || '—')}
            {row('Email', p.email)}
            {row('Lương theo giờ', formatCurrency(p.hourlyRate))}
            {/* Chưa duyệt thì dải khuôn mặt dưới thẻ vào ca đã nói (và có nút Đăng ký) — không nói lại ở đây (critique 11/12). */}
            {face === 'approved' ? row('Khuôn mặt', 'Đã duyệt') : null}
          </dl>
        ) : null}
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------------- Lịch tháng */

function MonthCalendar({ month, setMonth, shifts, marks, selectedWeek, onPick }: {
  month: Date;
  setMonth: (d: Date) => void;
  shifts: MyShift[] | undefined;
  /** Ngày → 'ok' (chấm đúng ca) / 'off' (lệch ca, ngoài lịch, thiếu giờ ra). */
  marks: Map<string, 'ok' | 'off'>;
  selectedWeek: Date;
  onPick: (d: Date) => void;
}) {
  const today = ymd(new Date());
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const shiftDays = new Set((shifts ?? []).map((s) => s.date));
  const lastShift = [...shiftDays].sort().pop();
  const weekKeys = new Set(Array.from({ length: 7 }, (_, i) => ymd(addDays(selectedWeek, i))));
  return (
    <Card className="p-4 [grid-area:c]" label="Lịch ca tháng">
      <div className="mb-2 flex items-center gap-1.5">
        <h2 className="flex-1 text-[15px] font-bold">Lịch ca tháng {month.getMonth() + 1}/{month.getFullYear()}</h2>
        <button type="button" aria-label="Tháng trước" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="grid h-11 w-11 place-items-center rounded-[6px] border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"><ChevronLeft size={16} /></button>
        <button type="button" aria-label="Tháng sau" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="grid h-11 w-11 place-items-center rounded-[6px] border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"><ChevronRight size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => <span key={d} className={cn('pb-1 text-[12px] font-semibold', 'text-[var(--text-muted)]')}>{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const d = new Date(month.getFullYear(), month.getMonth(), i + 1);
          const k = ymd(d);
          const has = shiftDays.has(k);
          const mark = marks.get(k);
          return (
            <button
              key={k}
              type="button"
              onClick={() => onPick(d)}
              aria-label={`${weekday(d)} ${dm(d)}${has ? ', có ca' : ''}${mark === 'ok' ? ', đã chấm công' : mark === 'off' ? ', chấm lệch ca' : ''}${k === today ? ', hôm nay' : ''}`}
              className={cn(
                'flex h-[38px] flex-col items-center justify-center rounded-[6px] text-[13px] font-semibold transition-colors hover:bg-[var(--bg-hover)]',
                has && 'bg-[var(--bg-subtle)]',
                k < today && 'text-[var(--text-muted)]',
                weekKeys.has(k) && 'bg-[var(--accent-soft)] text-[var(--accent)]',
                k === today && 'shadow-[inset_0_0_0_2px_var(--accent)]',
              )}
            >
              {i + 1}
              <i aria-hidden className={cn('mt-0.5 h-[5px] w-[5px] rounded-full', mark === 'ok' ? 'bg-[var(--success)]' : mark === 'off' ? 'bg-[var(--marigold)]' : has ? 'bg-[var(--accent)]' : 'bg-transparent')} />
            </button>
          );
        })}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-[var(--text-secondary)]">
        <span><i className="mr-1.5 inline-block h-[7px] w-[7px] rounded-full bg-[var(--accent)]" />Có ca</span>
        <span><i className="mr-1.5 inline-block h-[7px] w-[7px] rounded-full bg-[var(--success)]" />Đã chấm công</span>
        <span><i className="mr-1.5 inline-block h-[7px] w-[7px] rounded-full bg-[var(--marigold)]" />Chấm lệch ca</span>
        <span><i className="mr-1.5 inline-block h-[9px] w-[9px] rounded-[2px] shadow-[inset_0_0_0_2px_var(--accent)]" />Hôm nay</span>
      </div>
      {shifts && lastShift && lastShift.slice(0, 7) === ymd(month).slice(0, 7) && lastShift.slice(0, 7) === today.slice(0, 7) && Number(lastShift.slice(8)) < count ? (
        <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">Từ {dm(addDays(parse(lastShift), 1))} chưa có lịch ca.</p>
      ) : shifts && shifts.length === 0 ? <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">Tháng này chưa có lịch ca.</p> : null}
    </Card>
  );
}

/* ---------------------------------------------------------------- Thẻ số */

function Stat({ label, value, unit, sub, to }: { label: string; value: ReactNode; unit?: string; sub: string; to: string }) {
  return (
    <Link to={to} className="group flex flex-col justify-between gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 transition-colors hover:border-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">
      <span className="flex items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
        {label}
        <ChevronRight size={15} aria-hidden className="shrink-0 transition-colors group-hover:text-[var(--accent)]" />
      </span>
      <b className="text-[22px] tracking-[-0.01em]">{value}{unit ? <small className="ml-1 text-[13px] font-semibold text-[var(--text-muted)]">{unit}</small> : null}</b>
      <span className="text-[12px] text-[var(--text-muted)]">{sub}</span>
    </Link>
  );
}

/* ---------------------------------------------------------------- Trang */

export function PortalDesktop() {
  const navigate = useNavigate();
  const now = new Date();
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const mFrom = ymd(month), mTo = ymd(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  const monthShifts = useQuery({ queryKey: SELF_KEYS.shifts(mFrom, mTo), queryFn: () => getMyShifts(mFrom, mTo) }).data;
  const monthAtt = useQuery({ queryKey: SELF_KEYS.attendance(mFrom, mTo), queryFn: () => getMyAttendance(mFrom, mTo) }).data;
  // Số liệu "tháng này / tuần này" luôn theo hôm nay, không theo tháng / tuần đang xem.
  const cm = new Date(now.getFullYear(), now.getMonth(), 1);
  const cFrom = ymd(cm), cTo = ymd(new Date(cm.getFullYear(), cm.getMonth() + 1, 0));
  const curAtt = useQuery({ queryKey: SELF_KEYS.attendance(cFrom, cTo), queryFn: () => getMyAttendance(cFrom, cTo) }).data;
  const cwFrom = ymd(monday(now)), cwTo = ymd(addDays(monday(now), 6));
  const curWeek = useQuery({ queryKey: SELF_KEYS.shifts(cwFrom, cwTo), queryFn: () => getMyShifts(cwFrom, cwTo) }).data;
  const slips = useQuery({ queryKey: SELF_KEYS.payslips, queryFn: getMyPayslips }).data;
  // Chấm công gần đây: 30 ngày qua.
  const rFrom = ymd(addDays(now, -30)), rTo = ymd(now);
  const recent = useQuery({ queryKey: SELF_KEYS.attendance(rFrom, rTo), queryFn: () => getMyAttendance(rFrom, rTo) }).data;

  const marks = useMemo(() => {
    const out = new Map<string, 'ok' | 'off'>();
    for (const k of new Set((monthAtt ?? []).map((a) => a.date))) {
      const d = parse(k);
      const m = dayMark(d, (monthShifts ?? []).filter((x) => x.date === k), (monthAtt ?? []).filter((a) => a.date === k));
      if (m) out.set(k, m);
    }
    return out;
  }, [monthAtt, monthShifts]);
  const weekHours = (curWeek ?? []).reduce((s, x) => s + (new Date(x.end).getTime() - new Date(x.start).getTime()) / 3_600_000, 0);
  const monthHours = (curAtt ?? []).reduce((s, x) => s + x.hours, 0);
  const lateN = (curAtt ?? []).filter((x) => x.lateMinutes).length;
  const earlyN = (curAtt ?? []).filter((x) => x.earlyMinutes).length;
  const latest = slips?.[0];
  const pick = (d: Date) => navigate(`${PORTAL_PATHS.home}?tab=shifts&tuan=${ymd(monday(d))}`);

  return (
    <div className="mx-auto grid max-w-[1400px] gap-3 [grid-template-areas:'p_n''c_c''s_s''r_r'] md:grid-cols-2 lg:[grid-template-areas:'p_n''c_s''r_r'] xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_360px] xl:[grid-template-areas:'p_n_c''s_s_c''r_r_r']">
      <ProfileCard />
      <div className="flex flex-col [grid-area:n] [&>div]:flex [&>div]:flex-1 [&>div]:flex-col [&>div>div:first-child]:flex-1"><ClockTab compact /></div>
      <MonthCalendar month={month} setMonth={setMonth} shifts={monthShifts} marks={marks} selectedWeek={monday(now)} onPick={pick} />
      <div className="grid grid-cols-2 gap-3 [grid-area:s] xl:grid-cols-4">
        <Stat label="Ca tuần này" value={curWeek ? `${curWeek.length} ca` : '…'} unit={curWeek ? `· ${hoursText(weekHours)} giờ` : undefined} sub={`${dm(monday(now))} – ${dm(addDays(monday(now), 6))}`} to={`${PORTAL_PATHS.home}?tab=shifts`} />
        <Stat label={`Giờ công tháng ${now.getMonth() + 1}`} value={curAtt ? hoursText(monthHours) : '…'} unit={curAtt ? `giờ · ${curAtt.length} lượt` : undefined} sub={`Tính tới hôm nay ${dm(now)}`} to={`${PORTAL_PATHS.home}?tab=history`} />
        <Stat label="Phiếu lương mới nhất" value={latest ? formatCurrency(latest.total) : slips ? 'Chưa có' : '…'} sub={latest ? `${latest.name} · đã chốt` : 'Hiện khi kỳ lương được chốt'} to={`${PORTAL_PATHS.home}?tab=payslips`} />
        <Stat label={`Trễ / về sớm tháng ${now.getMonth() + 1}`} value={curAtt ? lateN + earlyN : '…'} unit={curAtt ? 'lần' : undefined} sub={curAtt ? (lateN + earlyN ? `Đi trễ ${lateN} · về sớm ${earlyN}` : 'Chưa lần nào, giữ vững nhé') : ''} to={`${PORTAL_PATHS.home}?tab=history`} />
      </div>
      <Card className="[grid-area:r]" label="Chấm công gần đây">
        <div className="flex items-center justify-between px-4 pb-2 pt-3">
          <h2 className="text-[15px] font-bold">Chấm công gần đây <span className="text-[12px] font-medium text-[var(--text-muted)]">· 30 ngày qua</span></h2>
          <Link to={`${PORTAL_PATHS.home}?tab=history`} className="text-[12px] font-semibold text-[var(--accent)] hover:underline">Xem tất cả</Link>
        </div>
        {!recent ? <p className="px-4 pb-4 text-[13px] text-[var(--text-muted)]">Đang tải…</p> : recent.length === 0 ? (
          <p className="px-4 pb-4 text-[13px] text-[var(--text-muted)]">30 ngày qua chưa có lượt chấm công nào.</p>
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-y border-[var(--border)] bg-[var(--bg-subtle)] text-left text-[12px] text-[var(--text-muted)]">
                <th scope="col" className="px-4 py-2 font-semibold">Ngày</th>
                <th scope="col" className="px-4 py-2 font-semibold">Giờ vào</th>
                <th scope="col" className="px-4 py-2 font-semibold">Giờ ra</th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">Số giờ</th>
                <th scope="col" className="px-4 py-2 font-semibold">Cách chấm</th>
              </tr>
            </thead>
            <tbody>
              {recent.slice(0, 5).map((r) => (
                <tr key={r.id} className="border-b border-[var(--border)] last:border-b-0">
                  <td className="px-4 py-2 font-semibold">{weekday(parse(r.date))} {dm(parse(r.date))}</td>
                  <td className="px-4 py-2 font-mono">{r.checkIn}</td>
                  <td className="px-4 py-2 font-mono">{r.checkOut ?? (r.missingOut ? <span className="font-sans font-semibold text-[var(--danger)]">Thiếu giờ ra</span> : <span className="font-sans text-[var(--text-muted)]">Đang trong ca</span>)}</td>
                  <td className="px-4 py-2 text-right font-mono">{hoursText(r.hours)}</td>
                  <td className="px-4 py-2"><span className="rounded-[4px] border border-[var(--border)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[12px] font-semibold text-[var(--text-secondary)]">{r.source === 'camera' ? 'Khuôn mặt' : r.source === 'excel' ? 'Từ Excel' : 'Nhập tay'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
