import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, ListChecks } from 'lucide-react';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { getConfirmations, getWaiterFloor, WAITER_KEYS } from '@/api/waiter';
import { WaiterShell } from '@/features/waiter/WaiterShell';
import { ConfirmCard } from '@/features/waiter/ConfirmCard';
import { readyGroups, upcomingReservations } from '@/features/waiter/jobs';
import { hhmm, minutesSince } from '@/features/ordering/floorParts';
import { cn } from '@/lib/cn';

/** Món xong chờ lấy quá số phút này → báo chữ đỏ "chờ lâu". */
const READY_LATE_MIN = 5;

/**
 * Trang đầu của phục vụ — "Việc" (11/12/2026, mẫu B .impeccable/mocks/phuc-vu/mau.html): mọi việc đang chờ trong một danh sách,
 * việc gấp lên đầu — (1) đơn khách gửi qua QR chờ xác nhận (xác nhận ngay tại đây), (2) món bếp đã xong cần mang ra,
 * (3) khách đặt bàn sắp đến. Mặc định khu của mình theo lịch ca; "Tất cả khu" để giúp khu khác.
 * Đơn chờ xác nhận do máy chủ lọc sẵn (khu của mình + đơn quá giờ của mọi khu). ?order=<id> (từ thông báo) → cuộn tới đơn đó.
 */
export default function WaiterJobsPage() {
  const floor = useQuery({ queryKey: WAITER_KEYS.floor, queryFn: getWaiterFloor, refetchInterval: 15_000 });
  const confirms = useQuery({ queryKey: WAITER_KEYS.confirmations, queryFn: getConfirmations, refetchInterval: 15_000 });
  const [params] = useSearchParams();
  const focusOrder = params.get('order');
  const [onlyMine, setOnlyMine] = useState(true);

  const data = floor.data;
  const hasArea = (data?.myAreaIds.length ?? 0) > 0;
  const ready = data ? readyGroups(data, onlyMine) : [];
  const soon = data ? upcomingReservations(data, onlyMine) : [];
  const pending = confirms.data?.items ?? [];
  // Đếm giống số trên tab Việc: chỉ việc phải làm ngay (xác nhận + mang món); khách đặt sắp đến có số riêng ở mục của nó.
  const count = (mine: boolean) => (data ? pending.length + readyGroups(data, mine).length : 0);
  const loading = !data || !confirms.data;
  const error = floor.isError || confirms.isError;

  return (
    <WaiterShell>
      <div className="mx-auto min-w-0 max-w-2xl space-y-3">
        {hasArea ? (
          <div className="grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-1" role="group" aria-label="Phạm vi">
            {([[true, 'Khu của tôi'], [false, 'Tất cả khu']] as const).map(([v, l]) => (
              <button key={l} type="button" aria-pressed={onlyMine === v} onClick={() => setOnlyMine(v)} className={cn('rounded-[6px] text-[13.5px] font-bold', onlyMine === v ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]')}>
                {l}{loading ? '' : ` (${count(v)})`}
              </button>
            ))}
          </div>
        ) : null}

        {error ? (
          <BlockError onRetry={() => { void floor.refetch(); void confirms.refetch(); }} retrying={floor.isFetching || confirms.isFetching} />
        ) : loading ? (
          <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
        ) : pending.length + ready.length + soon.length === 0 ? (
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)]">
            <EmptyState
              icon={ListChecks}
              title="Chưa có việc nào"
              description="Khi khách gửi món qua mã QR, bếp nấu xong món hoặc khách đặt bàn sắp đến, việc sẽ hiện ở đây kèm âm báo."
            />
          </div>
        ) : (
          <>
            {pending.length ? (
              <Section title="Cần xác nhận" count={pending.length} hint="Kiểm tra với khách rồi xác nhận — món mới chuyển xuống bếp.">
                {pending.map((c) => <ConfirmCard key={c.orderId} c={c} focus={focusOrder === c.orderId} remindMinutes={confirms.data!.remindMinutes} />)}
              </Section>
            ) : null}

            {ready.length ? (
              <Section title="Mang món ra" count={ready.length} unit="bàn" hint="Ra bếp lấy món — bếp bấm “Đã mang đi” khi bạn lấy.">
                {ready.map((g) => (
                  <JobLink key={g.tableId} to={`/phuc-vu/so-do?ban=${g.tableId}`} code={g.code} tone="ready">
                    <p className="text-[14.5px] font-bold">{g.items.reduce((s, i) => s + i.qty, 0)} món xong — lấy ở bếp{onlyMine ? '' : <span className="font-medium text-[var(--text-muted)]"> · {g.area}</span>}</p>
                    <ul className="mt-0.5 space-y-0.5 text-[13px] text-[var(--text-secondary)]">
                      {g.items.map((i) => {
                        const m = minutesSince(i.completedAt);
                        return (
                          <li key={i.id} className="flex gap-2">
                            <span className="min-w-0 flex-1"><b className="tabular-nums text-[var(--text-primary)]">{i.qty}×</b> {i.dishName}{i.note ? ` · ${i.note}` : ''}</span>
                            <span className={cn('shrink-0 tabular-nums', m >= READY_LATE_MIN && 'font-bold text-[var(--danger-text)]')}>{m >= READY_LATE_MIN ? `chờ lâu ${m} phút` : `xong ${m} phút`}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </JobLink>
                ))}
              </Section>
            ) : null}

            {soon.length ? (
              <Section title="Khách đặt sắp đến" count={soon.length}>
                {soon.map((t) => {
                  const r = t.reservation!;
                  const left = Math.round((new Date(r.time).getTime() - Date.now()) / 60_000);
                  return (
                    <JobLink key={t.id} to={`/phuc-vu/so-do?ban=${t.id}`} code={t.code} tone="reserved">
                      <p className="text-[14.5px] font-bold">{r.customerName} · {r.guests} khách</p>
                      <p className={cn('text-[13px]', left < 0 ? 'font-semibold text-[var(--danger-text)]' : 'text-[var(--text-secondary)]')}>
                        Hẹn {hhmm(r.time)} — {left < 0 ? `trễ ${-left} phút` : left === 0 ? 'đến giờ' : `còn ${left} phút`}
                      </p>
                    </JobLink>
                  );
                })}
              </Section>
            ) : null}
          </>
        )}
      </div>
    </WaiterShell>
  );
}

function Section({ title, count, unit, hint, children }: { title: string; count: number; unit?: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 pt-1">
      <div className="px-0.5">
        <h2 className="flex items-baseline justify-between text-[14px] font-extrabold text-[var(--text-primary)]">
          {title}<span className="text-[13px] font-bold text-[var(--text-secondary)]">{count}{unit ? ` ${unit}` : ''}</span>
        </h2>
        {hint ? <p className="text-[12.5px] text-[var(--text-muted)]">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

const TONE = {
  ready: 'bg-[var(--success-soft)] text-[var(--success)]',
  reserved: 'bg-[var(--plum-soft)] text-[var(--plum-text)]',
};

/** Một việc chạm được → xem bàn đó trên sơ đồ. Không đè nhãn: trình đọc màn hình đọc cả món + thời gian chờ. */
function JobLink({ to, code, tone, children }: { to: string; code: string; tone: keyof typeof TONE; children: React.ReactNode }) {
  return (
    <Link to={to} className="flex items-start gap-3 rounded-[8px] border-[1.5px] border-[var(--border)] bg-[var(--bg-surface)] p-3 hover:border-[var(--border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">
      <span className={cn('grid h-12 min-w-12 shrink-0 place-items-center rounded-[6px] px-1.5 text-[16px] font-extrabold', TONE[tone])}><span className="sr-only">Xem bàn </span>{code}</span>
      <div className="min-w-0 flex-1">{children}</div>
      <ChevronRight size={18} aria-hidden className="mt-3 shrink-0 text-[var(--text-muted)]" />
    </Link>
  );
}
