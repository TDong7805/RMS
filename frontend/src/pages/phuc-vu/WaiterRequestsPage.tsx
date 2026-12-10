import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { BlockError } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { confirmOrder, getConfirmations, WAITER_KEYS, type PendingConfirm } from '@/api/waiter';
import { WaiterShell } from '@/features/waiter/WaiterShell';
import { cn } from '@/lib/cn';
import { useWaiterLock } from '@/features/waiter/lock';

/**
 * Đơn chờ xác nhận (V22) trong khu vực của mình: món khách gửi qua QR — kiểm tra với khách rồi xác nhận (chuyển bếp,
 * ghi tên mình) hoặc bỏ từng món kèm lý do. Chờ quá N phút: tô đỏ, mọi phục vụ đều thấy.
 * V37: bỏ phần "Khách gọi nhân viên" — khách nhắn thu ngân ("Nhắn nhà hàng"), thu ngân điều phục vụ bằng bộ đàm.
 * Âm báo + rung do WaiterShell phát. Khu của mình lấy theo lịch ca (D15).
 */
export default function WaiterRequestsPage() {
  const confirms = useQuery({ queryKey: WAITER_KEYS.confirmations, queryFn: getConfirmations, refetchInterval: 15_000 });
  const [params] = useSearchParams();
  const focusOrder = params.get('order');

  return (
    <WaiterShell title="ĐƠN CHỜ XÁC NHẬN">
      <div className="mx-auto min-w-0 max-w-2xl space-y-3">
        {/* Luôn hiện mục này (kể cả khi trống) để nhân viên biết đơn khách gửi phải được xác nhận ở đây. */}
        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-[14px] font-bold text-[#9d174d]"><ClipboardCheck size={16} /> Đơn chờ xác nhận ({confirms.data?.items.length ?? 0})</h2>
          {confirms.isError ? (
            <BlockError onRetry={() => void confirms.refetch()} retrying={confirms.isFetching} />
          ) : !confirms.data ? (
            <Skeleton className="h-40" />
          ) : confirms.data.items.length ? (
            confirms.data.items.map((c) => <ConfirmCard key={c.orderId} c={c} focus={focusOrder === c.orderId} remindMinutes={confirms.data!.remindMinutes} />)
          ) : (
            <p className="rounded-[14px] border border-dashed border-[#f9a8d4] bg-[var(--bg-surface)] p-4 text-center text-[13px] text-[var(--text-muted)]">
              Chưa có đơn nào chờ xác nhận. Khi khách ở khu của bạn gửi món qua mã QR, đơn sẽ hiện ở đây kèm âm báo — bạn xác nhận thì món mới chuyển xuống bếp.
            </p>
          )}
        </section>
      </div>
    </WaiterShell>
  );
}

/** Một bàn có món chờ xác nhận: bấm "Bỏ món" để đánh dấu bỏ (nhập lý do), rồi "Xác nhận, chuyển bếp". */
function ConfirmCard({ c, focus, remindMinutes }: { c: PendingConfirm; focus: boolean; remindMinutes: number }) {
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
    <div data-confirm={c.orderId} className={cn('rounded-[14px] border-2 bg-[var(--bg-surface)] p-3', c.overdue ? 'border-[var(--danger)] bg-[var(--danger-soft)]' : 'border-[#f9a8d4]', focus && 'rms-flash')}>
      <div className="flex items-center gap-3">
        <span className="grid h-12 min-w-12 place-items-center rounded-[12px] bg-[#db2777] px-1 text-[16px] font-extrabold text-white">{c.tableCode}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold">{c.items.length} món chờ xác nhận <span className="text-[12.5px] font-medium text-[var(--text-muted)]">· {c.areaName}</span></p>
          <p className={cn('text-[12.5px]', c.overdue ? 'font-semibold text-[var(--danger)]' : 'text-[var(--text-muted)]')}>
            Khách gửi {c.waitingMinutes} phút trước{c.overdue ? ` — quá ${remindMinutes} phút, mọi phục vụ đều thấy` : ''}
          </p>
        </div>
      </div>
      <ul className="mt-2 divide-y divide-[var(--border)] rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)]">
        {c.items.map((i) => {
          const off = i.itemId in rejects;
          return (
            <li key={i.itemId} className="px-3 py-2">
              <div className="flex items-center gap-2">
                <span className={cn('min-w-0 flex-1 text-[14px]', off && 'text-[var(--text-muted)] line-through')}>
                  <b className="font-mono">{i.qty}×</b> {i.name}
                  {i.setName ? <span className="text-[12px] text-[var(--accent)]"> · {i.setName}</span> : null}
                  {i.note ? <span className="block text-[12.5px] text-[var(--text-muted)]">“{i.note}”</span> : null}
                </span>
                <button data-waiter-action type="button" onClick={() => toggle(i.itemId)} className={cn('shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold', off ? 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]' : 'border border-[var(--border)] text-[var(--danger)]')}>
                  {off ? 'Giữ lại' : 'Bỏ món'}
                </button>
              </div>
              {off ? (
                <>
                  <input
                    value={rejects[i.itemId]}
                    maxLength={200}
                    onChange={(e) => { setRejects((r) => ({ ...r, [i.itemId]: e.target.value })); setErrors((x) => ({ ...x, [i.itemId]: '' })); }}
                    placeholder="Lý do (khách thấy): gọi nhầm, hết món…"
                    className={cn('mt-1.5 h-9 w-full rounded-[8px] bg-[var(--bg-subtle)] px-2.5 text-[13px] outline-none', errors[i.itemId] && 'ring-2 ring-[var(--danger)]')}
                  />
                  {errors[i.itemId] ? <p className="mt-0.5 text-[12px] text-[var(--danger)]">{errors[i.itemId]}</p> : null}
                  {i.setName ? <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">Bỏ món trong set sẽ bỏ cả {i.setName}.</p> : null}
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
      <Button data-waiter-action className="mt-2 h-12 w-full rounded-full text-[15px]" leadingIcon={<Check size={17} />} loading={m.isPending} onClick={submit}>
        {kept ? `Xác nhận ${kept} món, chuyển bếp` : 'Bỏ tất cả món'}
      </Button>
    </div>
  );
}
