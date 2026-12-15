import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Hash } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Field, TextInput } from '@/components/common/Form';
import { Modal } from '@/components/common/Modal';
import { getMyPin, removeMyPin, setMyPin, type MyPin } from '@/api/self';
import { ValidationError } from '@/lib/common';
import { formatDateTime } from '@/lib/labels';

const KEY = ['toi', 'pin'] as const;
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4);

/**
 * V43 — Hồ sơ → Mã PIN đứng quầy (chỉ tài khoản thu ngân riêng). Dùng ở máy quầy dùng chung: chọn tên mình rồi nhập PIN
 * khi thu tiền, mở ca, kết ca két (khi Quản lý bật "Thu ngân nhập mã PIN"). Tài khoản khác không hiện gì.
 */
export function MyPinBlock() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: getMyPin });
  const [dialog, setDialog] = useState<'set' | 'remove' | null>(null);
  const p = q.data;
  if (!p?.applicable) return null;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 rounded-[6px] bg-[var(--bg-subtle)] p-3">
        <Hash size={20} aria-hidden className={p.set ? 'text-[var(--success)]' : 'text-[var(--warning)]'} />
        <span className="min-w-0 flex-1 basis-[11rem] text-[13.5px]">
          <b className="block">Mã PIN đứng quầy</b>
          <span className="text-[var(--text-secondary)]">
            {p.set
              ? `Đã đặt${p.setAt ? ` ${formatDateTime(p.setAt)}` : ''}`
              : p.required ? 'Chưa đặt — cần có mã để thu tiền ở máy quầy' : 'Chưa đặt'}
          </span>
        </span>
        <div className="flex gap-2">
          <Button variant={p.set ? 'outline' : 'primary'} className="h-11" onClick={() => setDialog('set')}>{p.set ? 'Đổi mã' : 'Đặt mã'}</Button>
          {p.set ? <Button variant="ghost" className="h-11 text-[var(--danger)]" onClick={() => setDialog('remove')}>Xóa</Button> : null}
        </div>
      </div>
      <PinDialog mode={dialog} hasPin={p.set} onClose={() => setDialog(null)} onDone={(d) => qc.setQueryData(KEY, d)} />
    </>
  );
}

function PinDialog({ mode, hasPin, onClose, onDone }: { mode: 'set' | 'remove' | null; hasPin: boolean; onClose: () => void; onDone: (p: MyPin) => void }) {
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    setPassword('');
    setPin('');
    setConfirm('');
    setErrors({});
  }, [mode]);
  const m = useMutation({
    mutationFn: () => (mode === 'remove' ? removeMyPin(password) : setMyPin({ currentPassword: password, pin, confirmPin: confirm })),
    onSuccess: (d) => {
      toast.success(mode === 'remove' ? 'Đã xóa mã PIN' : hasPin ? 'Đã đổi mã PIN' : 'Đã đặt mã PIN');
      onDone(d);
      onClose();
    },
    onError: (e) => {
      if (e instanceof ValidationError) setErrors(e.fields);
      else toast.error(e instanceof Error ? e.message : 'Không lưu được');
    },
  });
  const submit = () => {
    const err: Record<string, string> = {};
    if (!password) err.currentPassword = 'Vui lòng nhập mật khẩu đăng nhập';
    if (mode === 'set') {
      if (pin.length !== 4) err.pin = 'Mã PIN gồm đúng 4 chữ số';
      if (!confirm) err.confirmPin = 'Vui lòng nhập lại mã PIN';
      else if (confirm !== pin) err.confirmPin = 'Mã PIN nhập lại không khớp';
    }
    setErrors(err);
    if (Object.keys(err).length === 0) m.mutate();
  };
  const clear = (k: string) => setErrors((e) => ({ ...e, [k]: '' }));
  return (
    <Modal
      open={mode !== null}
      onOpenChange={(o) => !o && onClose()}
      title={mode === 'remove' ? 'Xóa mã PIN?' : hasPin ? 'Đổi mã PIN' : 'Đặt mã PIN'}
      description={
        mode === 'remove'
          ? 'Khi Quản lý bật nhập mã PIN, bạn sẽ không thu tiền được ở máy quầy dùng chung cho tới khi đặt mã mới.'
          : 'Mã 4 số, chỉ bạn biết. Ở máy quầy dùng chung, chọn tên mình rồi nhập mã này khi thu tiền, mở ca hay kết ca két.'
      }
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Đóng</Button>
          <Button variant={mode === 'remove' ? 'danger' : 'primary'} loading={m.isPending} onClick={submit}>{mode === 'remove' ? 'Xóa mã' : 'Lưu mã'}</Button>
        </>
      }
    >
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        <Field label="Mật khẩu đăng nhập của bạn" htmlFor="pin-password" error={errors.currentPassword}>
          <TextInput id="pin-password" type="password" autoComplete="current-password" className="h-11" value={password} onChange={(e) => { setPassword(e.target.value); clear('currentPassword'); }} invalid={Boolean(errors.currentPassword)} />
        </Field>
        {mode === 'set' ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Mã mới (4 số)" htmlFor="pin-new" error={errors.pin}>
              <TextInput id="pin-new" type="password" autoComplete="new-password" inputMode="numeric" maxLength={4} className="h-11 font-mono tracking-[0.3em]" value={pin} onChange={(e) => { setPin(digits(e.target.value)); clear('pin'); }} invalid={Boolean(errors.pin)} />
            </Field>
            <Field label="Nhập lại mã" htmlFor="pin-confirm" error={errors.confirmPin}>
              <TextInput id="pin-confirm" type="password" autoComplete="new-password" inputMode="numeric" maxLength={4} className="h-11 font-mono tracking-[0.3em]" value={confirm} onChange={(e) => { setConfirm(digits(e.target.value)); clear('confirmPin'); }} invalid={Boolean(errors.confirmPin)} />
            </Field>
          </div>
        ) : null}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
