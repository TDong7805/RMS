import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Field, SelectInput, TextInput } from '@/components/common/Form';
import { getCashiers } from '@/api/ordering';

/*
 * Người đứng quầy ở máy quầy dùng chung (KT-09): chọn tên thu ngân; bật "Thu ngân nhập mã PIN" (V43) thì nhập thêm
 * mã PIN 4 số của người đó. Tài khoản thu ngân riêng thì không hiện gì (máy chủ ghi chính người đăng nhập).
 * Dùng cho Thu tiền, Mở ca, Kết ca két.
 */
export function useCashierPick({ enabled = true, label = 'Thu ngân đứng quầy' }: { enabled?: boolean; label?: string } = {}) {
  const q = useQuery({ queryKey: ['thu-ngan', 'cashiers'], queryFn: getCashiers, enabled, staleTime: 30_000 });
  const required = Boolean(q.data?.required);
  const pinRequired = required && Boolean(q.data?.pinRequired);
  const [cashierId, setCashierId] = useState('');
  const [pin, setPin] = useState('');
  // Không tự chọn sẵn người đầu tiên đang trong ca: người bấm không để ý thì tiền ghi cho người khác, kết ca két lệch
  // người (sửa 21/12/2026). Chỉ chọn sẵn khi đúng MỘT thu ngân đang trong ca — không có ai khác để nhầm.
  useEffect(() => {
    if (!enabled || !required) return;
    const onDuty = q.data?.items.filter((c) => c.onDuty) ?? [];
    setCashierId((cur) => cur || (onDuty.length === 1 ? onDuty[0].id : ''));
  }, [enabled, required, q.data]);
  const chosen = q.data?.items.find((c) => c.id === cashierId);
  const noPin = pinRequired && Boolean(chosen) && !chosen!.hasPin;
  const clearPin = useCallback(() => setPin(''), []);

  const picker = (errors: Record<string, string>) => {
    if (!required) return null;
    const error = errors.cashierId || errors.cashierPin || (noPin ? `${chosen!.name} chưa đặt mã PIN (Cổng nhân viên → Hồ sơ)` : undefined);
    return (
      <Field
        label={pinRequired ? `${label} · mã PIN` : label}
        error={error}
        hint={pinRequired ? 'Chọn tên mình rồi nhập mã PIN 4 số để phiếu ghi đúng người.' : 'Máy quầy dùng chung — chọn người đang đứng quầy để phiếu ghi đúng tên.'}
      >
        <div className="flex gap-2">
          <SelectInput
            value={cashierId}
            onChange={(e) => { setCashierId(e.target.value); setPin(''); }}
            aria-label={label}
            invalid={Boolean(errors.cashierId) || noPin}
            placeholder="— Chọn thu ngân —"
            className="min-w-0 flex-1"
            options={(q.data?.items ?? []).map((c) => ({ value: c.id, label: c.onDuty ? `${c.name} (đang trong ca)` : c.name }))}
          />
          {pinRequired ? (
            <TextInput
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              aria-label="Mã PIN của thu ngân"
              placeholder="PIN"
              invalid={Boolean(errors.cashierPin)}
              disabled={!cashierId || noPin}
              className="w-[88px] shrink-0 text-center font-mono tracking-[0.3em]"
            />
          ) : null}
        </div>
      </Field>
    );
  };

  return {
    cashierId: required ? cashierId : null,
    cashierPin: pinRequired ? pin : null,
    /** Chưa đủ thông tin người đứng quầy → khóa nút gửi. */
    missing: required && (!cashierId || noPin || (pinRequired && pin.length !== 4)),
    missingText: !cashierId ? 'Chọn thu ngân đang đứng quầy' : noPin ? 'Thu ngân này chưa đặt mã PIN' : 'Nhập mã PIN 4 số',
    clearPin,
    picker,
  };
}
