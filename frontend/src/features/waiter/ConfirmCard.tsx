import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Clock } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { confirmOrder, WAITER_KEYS, type PendingConfirm } from '@/api/waiter';
import { cn } from '@/lib/cn';
import { useWaiterLock } from './lock';

/**
 * Một bàn có món khách gửi qua QR chờ xác nhận (V22): bấm "Bỏ món" để đánh dấu bỏ (nhập lý do, khách thấy),
 * rồi "Xác nhận n món, chuyển bếp". Chờ quá N phút: viền + dải đỏ "Chờ n phút" trên đầu thẻ, mọi phục vụ đều thấy.
 */
export function ConfirmCard({ c, focus, remindMinutes }: { c: PendingConfirm; focus: boolean; remindMinutes: number }) {
  const qc = useQueryClient();
  const [rejects, setRejects] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (focus) document.querySelector(`[data-confirm="${c.orderId}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focus, c.orderId]);
  const { guard } = useWaiterLock();
  const m = useMutation({
    mutationFn: guard(() => confirmOrder(c.orderId, Object.entries(rejects).map(([itemId, reason]) => ({ itemId, reason })))),
    onSuccess: () => {
      const n = Object.keys(rejects).length;
      toast.success(`Đã xác nhận đơn bàn ${c.tableCode}${n ? ` (bỏ ${n} món)` : ''} — món chuyển xuống bếp`);
      void qc.invalidateQueries({ queryKey: WAITER_KEYS.all });
    },
    onError: (e) => { toast.error(e instanceof Error ? e.message : 'Không xác nhận được'); void qc.invalidateQueries({ queryKey: WAITER_KEYS.all }); },
  });
  const toggle = (id: string) => setRejects((r) => {
    const next = { ...r };
    if (id in next) delete next[id];
    else next[id] = '';
    return next;
  });
  const submit = () => {
    const err: Record<string, string> = {};
    Object.entries(rejects).forEach(([id, reason]) => { if (!reason.trim()) err[id] = 'Nhập lý do bỏ món'; });
    setErrors(err);
    if (!Object.keys(err).length) m.mutate();
  };
  const kept = c.items.filter((i) => !(i.itemId in rejects)).length;
  return (
    <article data-confirm={c.orderId} className={cn('overflow-hidden rounded-[8px] border-[1.5px] bg-[var(--bg-surface)] p-3', c.overdue ? 'border-[var(--danger)]' : 'border-[var(--border)]', focus && 'rms-flash')}>
      {c.overdue ? (
        <p className="-mx-3 -mt-3 mb-3 flex items-start gap-2 bg-[var(--danger)] px-3 py-2 text-[14px] leading-snug text-white">
          <Clock size={16} aria-hidden className="mt-0.5 shrink-0" />
          <span><b>Khách chờ {c.waitingMinutes} phút</b> · quá {remindMinutes} phút, mọi phục vụ đều thấy</span>
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <span className="grid h-12 min-w-12 place-items-center rounded-[6px] bg-[var(--pink-soft)] px-1.5 text-[16px] font-extrabold text-[var(--pink-text)]">{c.tableCode}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold">{c.items.length} món chờ xác nhận <span className="text-[12.5px] font-medium text-[var(--text-muted)]">· {c.areaName}</span></p>
          {c.overdue ? null : <p className="text-[12.5px] text-[var(--text-muted)]">Khách gửi {c.waitingMinutes} phút trước</p>}
        </div>
      </div>
      <ul className="mt-2 divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {c.items.map((i) => {
          const off = i.itemId in rejects;
          return (
            <li key={i.itemId} className="py-1.5">
              <div className="flex items-center gap-2">
                <span className={cn('min-w-0 flex-1 text-[14px]', off && 'text-[var(--text-muted)] line-through')}>
                  <b className="tabular-nums">{i.qty}×</b> {i.name}
                  {i.setName ? <span className="block text-[12.5px] text-[var(--accent)]">Trong {i.setName}</span> : null}
                  {i.note ? <span className="block text-[12.5px] text-[var(--text-secondary)]">Ghi chú: {i.note}</span> : null}
                </span>
                <button
                  data-waiter-action
                  type="button"
                  aria-pressed={off}
                  onClick={() => toggle(i.itemId)}
                  className={cn('shrink-0 rounded-[6px] px-3 text-[13px] font-semibold', off ? 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]' : 'border border-[var(--border-strong)] text-[var(--danger-text)]')}
                >
                  {off ? 'Giữ lại' : 'Bỏ món'}
                </button>
              </div>
              {off ? (
                <>
                  <input
                    value={rejects[i.itemId]}
                    maxLength={200}
                    aria-label={`Lý do bỏ ${i.name}`}
                    onChange={(e) => { setRejects((r) => ({ ...r, [i.itemId]: e.target.value })); setErrors((x) => ({ ...x, [i.itemId]: '' })); }}
                    placeholder="Lý do (khách thấy): gọi nhầm, hết món…"
                    className={cn('mt-1.5 h-11 w-full rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 outline-none placeholder:text-[var(--text-muted)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]', errors[i.itemId] && 'border-[var(--danger)] ring-1 ring-[var(--danger)]')}
                  />
                  {errors[i.itemId] ? <p className="mt-0.5 text-[12.5px] text-[var(--danger-text)]">{errors[i.itemId]}</p> : null}
                  {i.setName ? <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">Bỏ món trong set sẽ bỏ cả {i.setName}.</p> : null}
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
      <Button data-waiter-action className="mt-2.5 h-12 w-full text-[15px]" leadingIcon={<Check size={17} aria-hidden />} loading={m.isPending} onClick={submit}>
        {kept ? `Xác nhận ${kept} món, chuyển bếp` : 'Bỏ tất cả món'}
      </Button>
    </article>
  );
}
