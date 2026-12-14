import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/common/Button';
import { BlockError } from '@/components/common/EmptyState';
import { Field, TextInput } from '@/components/common/Form';
import { Modal } from '@/components/common/Modal';
import { SettingRow, SettingsSection } from '@/components/common/SettingsParts';
import { Skeleton } from '@/components/common/Skeleton';
import {
  getDiscountPolicy,
  removeMyApprovalCode,
  saveDiscountPolicy,
  setMyApprovalCode,
  type DiscountPolicy,
} from '@/api/ordering';
import { ValidationError } from '@/lib/common';
import { formatDateTime } from '@/lib/labels';

const KEY = ['settings', 'discount'] as const;
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

/**
 * V42 — Cấu hình hệ thống → Thanh toán → Giảm giá tại quầy.
 * Mức % thu ngân tự giảm (chung cả nhà hàng) và mã duyệt 6 số của chính Quản lý đang đăng nhập.
 */
export function DiscountApprovalSettings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: getDiscountPolicy });
  const [pct, setPct] = useState('');
  const [pctError, setPctError] = useState('');
  const [codeDialog, setCodeDialog] = useState<'set' | 'remove' | null>(null);
  useEffect(() => {
    if (q.data) setPct(String(q.data.cashierMaxPercent));
  }, [q.data]);

  const savePct = useMutation({
    mutationFn: () => saveDiscountPolicy(Number(pct)),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      setPctError('');
      toast.success(`Thu ngân tự giảm tối đa ${data.cashierMaxPercent}%`);
    },
    onError: (e) => {
      if (e instanceof ValidationError) setPctError(e.fields.cashierMaxPercent ?? e.message);
      else toast.error(e instanceof Error ? e.message : 'Không lưu được');
    },
  });

  if (q.isError) return <BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  if (!q.data) return <Skeleton className="h-56" />;
  const p = q.data;
  const pctChanged = pct !== String(p.cashierMaxPercent);

  return (
    <>
      <SettingsSection
        title="Giảm giá tại quầy"
        description="Thu ngân tự giảm giá hóa đơn tới mức dưới đây. Giảm nhiều hơn thì một Quản lý nhập mã duyệt của mình ngay trên máy quầy, khách không phải chờ."
      >
        <SettingRow
          label="Thu ngân tự giảm tối đa"
          description="Tính theo tạm tính của hóa đơn. Đặt 0% nếu mọi lần giảm giá đều cần Quản lý duyệt."
          htmlFor="discount-max"
          error={pctError}
        >
          <div className="flex items-center gap-2">
            <div className="relative">
              <TextInput
                id="discount-max"
                value={pct}
                onChange={(e) => { setPct(e.target.value.replace(/\D/g, '').slice(0, 3)); setPctError(''); }}
                inputMode="numeric"
                invalid={Boolean(pctError)}
                className="w-[96px] pr-8 text-right font-mono"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-[var(--text-muted)]">%</span>
            </div>
            {pctChanged ? (
              <>
                <Button size="sm" loading={savePct.isPending} onClick={() => savePct.mutate()}>Lưu</Button>
                <Button size="sm" variant="ghost" onClick={() => { setPct(String(p.cashierMaxPercent)); setPctError(''); }}>Thôi</Button>
              </>
            ) : null}
          </div>
        </SettingRow>
        <SettingRow
          label="Mã duyệt của bạn"
          description={
            p.myCodeSet
              ? `Đã đặt lúc ${p.myCodeSetAt ? formatDateTime(p.myCodeSetAt) : '—'}. Mỗi lần duyệt bạn nhận một thông báo, để biết ngay nếu mã bị người khác dùng.`
              : 'Chưa đặt. Mã gồm 6 số, chỉ bạn biết; dùng để duyệt giảm giá lớn ở quầy thu ngân.'
          }
        >
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={p.myCodeSet ? 'outline' : 'primary'} onClick={() => setCodeDialog('set')}>{p.myCodeSet ? 'Đổi mã' : 'Đặt mã'}</Button>
            {p.myCodeSet ? (
              <Button size="sm" variant="ghost" className="text-[var(--danger)]" onClick={() => setCodeDialog('remove')}>Xóa mã</Button>
            ) : null}
          </div>
        </SettingRow>
        {p.managersWithCode === 0 ? (
          <div className="flex gap-2.5 px-4 py-3 text-[13px] text-[var(--text-primary)] sm:px-5">
            <ShieldAlert size={17} className="mt-0.5 shrink-0 text-[var(--warning)]" aria-hidden />
            <span>Chưa Quản lý nào có mã duyệt: thu ngân chỉ giảm được tới {p.cashierMaxPercent}%. Giảm nhiều hơn phải vào Xem số liệu → Hóa đơn.</span>
          </div>
        ) : null}
      </SettingsSection>
      <ApprovalCodeDialog mode={codeDialog} hasCode={p.myCodeSet} onClose={() => setCodeDialog(null)} onDone={(data) => qc.setQueryData(KEY, data)} />
    </>
  );
}

function ApprovalCodeDialog({ mode, hasCode, onClose, onDone }: {
  mode: 'set' | 'remove' | null;
  hasCode: boolean;
  onClose: () => void;
  onDone: (p: DiscountPolicy) => void;
}) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    setPassword('');
    setCode('');
    setConfirm('');
    setErrors({});
  }, [mode]);
  const m = useMutation({
    mutationFn: () => (mode === 'remove' ? removeMyApprovalCode(password) : setMyApprovalCode({ currentPassword: password, code, confirmCode: confirm })),
    onSuccess: (data) => {
      toast.success(mode === 'remove' ? 'Đã xóa mã duyệt' : hasCode ? 'Đã đổi mã duyệt' : 'Đã đặt mã duyệt');
      onDone(data);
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
      if (code.length !== 6) err.code = 'Mã duyệt gồm đúng 6 chữ số';
      if (!confirm) err.confirmCode = 'Vui lòng nhập lại mã';
      else if (confirm !== code) err.confirmCode = 'Mã nhập lại không khớp';
    }
    setErrors(err);
    if (Object.keys(err).length === 0) m.mutate();
  };
  const clear = (k: string) => setErrors((e) => ({ ...e, [k]: '' }));
  return (
    <Modal
      open={mode !== null}
      onOpenChange={(o) => !o && onClose()}
      title={mode === 'remove' ? 'Xóa mã duyệt?' : hasCode ? 'Đổi mã duyệt' : 'Đặt mã duyệt'}
      description={
        mode === 'remove'
          ? 'Sau khi xóa, bạn không duyệt giảm giá ở quầy được nữa cho tới khi đặt mã mới.'
          : 'Mã 6 số dùng để duyệt giảm giá lớn ở quầy thu ngân. Không dùng ngày sinh hay số điện thoại.'
      }
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Đóng</Button>
          <Button variant={mode === 'remove' ? 'danger' : 'primary'} loading={m.isPending} onClick={submit}>
            {mode === 'remove' ? 'Xóa mã' : 'Lưu mã'}
          </Button>
        </>
      }
    >
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        <Field label="Mật khẩu đăng nhập của bạn" htmlFor="ac-password" error={errors.currentPassword}>
          <TextInput id="ac-password" type="password" autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); clear('currentPassword'); }} invalid={Boolean(errors.currentPassword)} />
        </Field>
        {mode === 'set' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Mã mới (6 số)" htmlFor="ac-code" error={errors.code}>
              <TextInput id="ac-code" type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} value={code} onChange={(e) => { setCode(digits(e.target.value)); clear('code'); }} invalid={Boolean(errors.code)} className="font-mono tracking-[0.3em]" />
            </Field>
            <Field label="Nhập lại mã" htmlFor="ac-confirm" error={errors.confirmCode}>
              <TextInput id="ac-confirm" type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} value={confirm} onChange={(e) => { setConfirm(digits(e.target.value)); clear('confirmCode'); }} invalid={Boolean(errors.confirmCode)} className="font-mono tracking-[0.3em]" />
            </Field>
          </div>
        ) : null}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
