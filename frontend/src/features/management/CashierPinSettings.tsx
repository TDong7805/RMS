import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/common/Button';
import { BlockError } from '@/components/common/EmptyState';
import { Toggle } from '@/components/common/Form';
import { ConfirmDialog } from '@/components/common/Modal';
import { SettingRow, SettingsSection } from '@/components/common/SettingsParts';
import { Skeleton } from '@/components/common/Skeleton';
import { clearCashierPin, getCashierPinPolicy, saveCashierPinPolicy, type CashierPinPolicy } from '@/api/ordering';
import { formatDateTime } from '@/lib/labels';

const KEY = ['settings', 'cashier-pin'] as const;
type Cashier = CashierPinPolicy['cashiers'][number];

/**
 * V43 — Cấu hình hệ thống → Thanh toán → Mã PIN thu ngân.
 * Bật thì ở máy quầy dùng chung, người thu tiền / mở ca / kết ca két phải nhập mã PIN 4 số của chính mình sau khi chọn tên.
 * Thu ngân tự đặt PIN ở Cổng nhân viên → Hồ sơ; Quản lý chỉ xem ai đã đặt và xóa PIN khi lộ mã.
 */
export function CashierPinSettings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: getCashierPinPolicy });
  const [clearing, setClearing] = useState<Cashier | null>(null);
  const toggle = useMutation({
    mutationFn: saveCashierPinPolicy,
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      void qc.invalidateQueries({ queryKey: ['thu-ngan', 'cashiers'] });
      toast.success(data.required ? 'Đã bật nhập mã PIN thu ngân' : 'Đã tắt nhập mã PIN thu ngân');
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không lưu được'),
  });
  const clear = useMutation({
    mutationFn: (id: string) => clearCashierPin(id),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      toast.success(`Đã xóa mã PIN của ${clearing?.name ?? 'thu ngân'}`);
      setClearing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không xóa được'),
  });

  if (q.isError) return <BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  if (!q.data) return <Skeleton className="h-48" />;
  const p = q.data;
  const active = p.cashiers.filter((c) => c.status === 'active');
  const missing = active.filter((c) => !c.hasPin);

  return (
    <>
      <SettingsSection
        title="Mã PIN thu ngân"
        description="Máy quầy dùng chung một tài khoản. Bật mục này thì khi thu tiền, mở ca hay kết ca két, người đứng quầy chọn tên mình rồi nhập mã PIN 4 số — phiếu thu ghi đúng người, không ai chọn tên người khác được."
      >
        <SettingRow
          label="Thu ngân nhập mã PIN"
          description="Mỗi thu ngân tự đặt mã ở Cổng nhân viên → Hồ sơ. Nhập sai 5 lần thì mã của người đó bị tạm khóa 10 phút."
        >
          <Toggle checked={p.required} label="Thu ngân nhập mã PIN" disabled={toggle.isPending} onChange={(v) => toggle.mutate(v)} />
        </SettingRow>
        <SettingRow label="Thu ngân đã đặt mã" description={`${active.length - missing.length}/${active.length} thu ngân đang làm đã đặt mã PIN.`} stacked>
          {p.cashiers.length === 0 ? (
            <p className="text-[13px] text-[var(--text-muted)]">Chưa có tài khoản thu ngân riêng nào.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)] rounded-item border border-[var(--border)]">
              {p.cashiers.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[13.5px]">
                  <span className="min-w-0 flex-1 font-semibold">
                    {c.name}
                    {c.status !== 'active' ? <span className="ml-1.5 font-normal text-[var(--text-muted)]">(đã khóa)</span> : null}
                  </span>
                  <span className={c.hasPin ? 'text-[var(--text-secondary)]' : 'text-[var(--marigold-text)]'}>
                    {c.hasPin ? `Đã đặt${c.pinSetAt ? ` ${formatDateTime(c.pinSetAt)}` : ''}` : 'Chưa đặt'}
                  </span>
                  {c.hasPin ? (
                    <Button size="sm" variant="ghost" className="text-[var(--danger)]" aria-label={`Xóa mã PIN của ${c.name}`} onClick={() => setClearing(c)}>Xóa mã</Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </SettingRow>
        {p.required && missing.length > 0 ? (
          <div className="flex gap-2.5 px-4 py-3 text-[13px] text-[var(--text-primary)] sm:px-5">
            <ShieldAlert size={17} className="mt-0.5 shrink-0 text-[var(--warning)]" aria-hidden />
            <span>{missing.map((c) => c.name).join(', ')} chưa đặt mã PIN nên chưa thu tiền được ở máy quầy dùng chung. Nhắc họ vào Cổng nhân viên → Hồ sơ để đặt.</span>
          </div>
        ) : null}
      </SettingsSection>
      <ConfirmDialog
        open={clearing !== null}
        onOpenChange={(o) => !o && setClearing(null)}
        title={`Xóa mã PIN của ${clearing?.name ?? ''}?`}
        description="Dùng khi mã bị lộ hoặc người đó quên mã. Họ phải đặt mã mới ở Cổng nhân viên → Hồ sơ trước khi thu tiền ở máy quầy (khi đang bật nhập mã PIN)."
        confirmLabel="Xóa mã"
        loading={clear.isPending}
        onConfirm={() => clearing && clear.mutate(clearing.id)}
      />
    </>
  );
}
