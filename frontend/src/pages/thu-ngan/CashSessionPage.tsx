import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Banknote, Calculator, Lock, LockOpen } from 'lucide-react';
import { CashierShell } from '@/features/ordering/CashierShell';
import { CashSessionDetailModal, CashSessionTable } from '@/features/ordering/CashSessionParts';
import { rangeError, todayKey } from '@/features/ordering/cashierParts';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Field, SelectInput, TextArea, TextInput } from '@/components/common/Form';
import { ConfirmDialog } from '@/components/common/Modal';
import { PageHeader, StatTile, TableSkeleton, Toolbar } from '@/components/common/PageParts';
import { Skeleton } from '@/components/common/Skeleton';
import { CASHIER_STREAM, closeCashSession, getCashiers, getCashSessions, getCurrentCashSession, openCashSession } from '@/api/ordering';
import { useLiveEvents } from '@/features/ordering/live';
import { formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
import { ValidationError } from '@/lib/common';
import { cn } from '@/lib/cn';
import type { CashSession } from '@/types';

/*
 * V40 — Kết ca, kiểm két (/thu-ngan/ket-ca). Quầy có một két tiền mặt:
 *  - chưa mở ca: nhập tiền đầu ca (gợi ý = số đếm được lúc kết ca trước) → Mở ca;
 *  - đang mở: xem tiền mặt đã thu, tiền phải có; đếm tiền (nhập tổng hoặc đếm theo tờ) → Kết ca.
 *    Lệch thì bắt buộc ghi lý do; máy chủ báo Quản lý.
 *  - bên dưới: các ca két theo ngày, bấm một dòng để xem các lần thu tiền mặt.
 * Máy quầy dùng chung: chọn thu ngân đang đứng quầy (như hộp Thu tiền, KT-09).
 */

const CURRENT_KEY = ['thu-ngan', 'cash-session', 'current'] as const;
const NOTES = [500_000, 200_000, 100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000];

const num = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export default function CashSessionPage() {
  const current = useQuery({ queryKey: CURRENT_KEY, queryFn: getCurrentCashSession });
  useLiveEvents(CASHIER_STREAM, [['thu-ngan', 'cash-session'], ['thu-ngan', 'cash-sessions']]);
  const [params, setParams] = useSearchParams();
  const openId = params.get('id') ?? '';

  return (
    <CashierShell>
      <div className="min-w-0 space-y-4">
        <PageHeader title="Kết ca" description="Đầu ca đếm tiền có sẵn trong két, cuối ca đếm lại. Hệ thống so với tiền mặt đã thu trong ca và ghi phần chênh lệch." />
        {current.isError ? (
          <Card className="p-5"><BlockError message={errorText(current.error, '')} onRetry={() => void current.refetch()} retrying={current.isFetching} /></Card>
        ) : !current.data ? (
          <Card className="space-y-3 p-5"><Skeleton className="h-6 w-48" /><Skeleton className="h-24 w-full" /></Card>
        ) : current.data.session ? (
          <CloseCard session={current.data.session} />
        ) : (
          <OpenCard lastCounted={current.data.lastCounted} outsideToday={current.data.outsideToday} />
        )}
        <HistoryCard onOpen={(id) => setParams(id ? { id } : {}, { replace: true })} />
      </div>
      <CashSessionDetailModal id={openId} onClose={() => setParams({}, { replace: true })} />
    </CashierShell>
  );
}

/** Chọn thu ngân thật ở máy quầy dùng chung; tài khoản riêng thì không cần. */
function useCashierPick() {
  const q = useQuery({ queryKey: ['thu-ngan', 'cashiers'], queryFn: getCashiers, staleTime: 30_000 });
  const required = Boolean(q.data?.required);
  const [cashierId, setCashierId] = useState('');
  useEffect(() => {
    if (required) setCashierId((cur) => cur || q.data?.items.find((c) => c.onDuty)?.id || '');
  }, [required, q.data]);
  const picker = (error?: string) =>
    required ? (
      <Field label="Thu ngân đứng quầy" error={error} hint="Máy quầy dùng chung — chọn người đang đứng quầy.">
        <SelectInput
          value={cashierId}
          onChange={(e) => setCashierId(e.target.value)}
          aria-label="Thu ngân đứng quầy"
          invalid={Boolean(error)}
          placeholder="— Chọn thu ngân —"
          options={(q.data?.items ?? []).map((c) => ({ value: c.id, label: c.onDuty ? `${c.name} (đang trong ca)` : c.name }))}
        />
      </Field>
    ) : null;
  return { cashierId: required ? cashierId : null, missing: required && !cashierId, picker };
}

function MoneyInput({ value, onChange, label, invalid, autoFocus }: { value: string; onChange: (v: string) => void; label: string; invalid?: boolean; autoFocus?: boolean }) {
  return (
    <TextInput
      value={value === '' ? '' : num(value).toLocaleString('vi-VN')}
      onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, '') === '' ? '' : String(num(e.target.value)))}
      inputMode="numeric"
      aria-label={label}
      invalid={invalid}
      autoFocus={autoFocus}
      className="font-mono text-[18px]"
    />
  );
}

/* ---------------------------------------------------------------- Chưa mở ca */

function OpenCard({ lastCounted, outsideToday }: { lastCounted: number | null; outsideToday: number }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState(lastCounted !== null ? String(lastCounted) : '');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const pick = useCashierPick();
  const m = useMutation({
    mutationFn: () => openCashSession(num(amount), note, pick.cashierId),
    onSuccess: (s) => {
      toast.success(`Đã mở ca két ${s.code}`);
      void qc.invalidateQueries({ queryKey: ['thu-ngan'] });
    },
    onError: (e) => {
      if (e instanceof ValidationError) setErrors(e.fields);
      else toast.error(errorText(e, 'Không mở được ca két'));
      void qc.invalidateQueries({ queryKey: CURRENT_KEY });
    },
  });
  const submit = () => {
    if (amount === '') return setErrors({ openingCash: 'Nhập số tiền có sẵn trong két (không có thì nhập 0)' });
    setErrors({});
    m.mutate();
  };
  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--warning-soft)] text-[var(--warning)]"><Lock size={18} aria-hidden /></span>
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold">Chưa mở ca két</h2>
          <p className="text-[13.5px] text-[var(--text-secondary)]">Đếm tiền lẻ đang có trong két rồi mở ca. Tiền mặt thu từ lúc mở ca sẽ được tính vào ca này.</p>
        </div>
      </div>
      {outsideToday > 0 ? (
        <p role="status" className="mt-3 rounded-item bg-[var(--warning-soft)] px-3 py-2 text-[13.5px] text-[var(--marigold-text)]">
          Hôm nay đã thu {formatCurrency(outsideToday)} tiền mặt lúc chưa mở ca. Khoản này không nằm trong ca nào, Quản lý sẽ thấy ở mục "Thu ngoài ca".
        </p>
      ) : null}
      <form className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-[260px_260px_minmax(0,1fr)]" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Tiền đầu ca" error={errors.openingCash} hint={lastCounted !== null ? `Lần kết ca trước đếm được ${formatCurrency(lastCounted)}` : 'Không có tiền thì nhập 0'}>
          <MoneyInput value={amount} onChange={setAmount} label="Tiền đầu ca" invalid={Boolean(errors.openingCash)} />
        </Field>
        {pick.picker(errors.cashierId)}
        <Field label="Ghi chú" error={errors.note} className="md:col-span-2 xl:col-span-1">
          <TextInput value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú mở ca" placeholder="Không bắt buộc" />
        </Field>
        <div className="md:col-span-2 xl:col-span-3">
          <Button type="submit" loading={m.isPending} disabled={pick.missing} leadingIcon={<LockOpen size={16} />}>Mở ca</Button>
        </div>
      </form>
    </Card>
  );
}

/* ---------------------------------------------------------------- Đang mở: kết ca */

function CloseCard({ session: s }: { session: CashSession }) {
  const qc = useQueryClient();
  const [counted, setCounted] = useState('');
  const [byNote, setByNote] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const pick = useCashierPick();

  const noteSum = NOTES.reduce((sum, v) => sum + v * num(notes[v] ?? ''), 0);
  const countedValue = byNote ? noteSum : num(counted);
  const hasCount = byNote ? Object.values(notes).some((v) => v !== '') : counted !== '';
  const diff = hasCount ? countedValue - s.expectedCash : null;
  const needReason = diff !== null && diff !== 0;

  const m = useMutation({
    mutationFn: () => closeCashSession(s.id, countedValue, note, pick.cashierId),
    onSuccess: (r) => {
      setConfirm(false);
      toast.success(r.difference === 0 ? `Đã kết ca ${r.code} — tiền khớp` : `Đã kết ca ${r.code}`);
      void qc.invalidateQueries({ queryKey: ['thu-ngan'] });
    },
    onError: (e) => {
      setConfirm(false);
      if (e instanceof ValidationError) setErrors(e.fields);
      else toast.error(errorText(e, 'Không kết ca được'));
      void qc.invalidateQueries({ queryKey: CURRENT_KEY });
    },
  });
  const submit = () => {
    const errs: Record<string, string> = {};
    if (!hasCount) errs.countedCash = 'Nhập số tiền đếm được trong két';
    if (needReason && note.trim().length < 5) errs.note = `Két ${diff! < 0 ? 'thiếu' : 'thừa'} ${formatCurrency(Math.abs(diff!))} — ghi lý do (ít nhất 5 ký tự)`;
    setErrors(errs);
    if (!Object.keys(errs).length) setConfirm(true);
  };

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--success-soft)] text-[var(--success)]"><LockOpen size={18} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold">Ca két <span className="font-mono">{s.code}</span> đang mở</h2>
          <p className="text-[13.5px] text-[var(--text-secondary)]">Mở lúc {formatDateTime(s.openedAt)}{s.openedBy ? ` · ${s.openedBy}` : ''}{s.openNote ? ` · ${s.openNote}` : ''}</p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <StatTile label="Tiền đầu ca" value={formatCurrency(s.openingCash)} />
        <StatTile label="Tiền mặt đã thu" value={formatCurrency(s.cashSales)} hint={`${s.paymentCount} lần thu`} />
        <StatTile label="Phải có trong két" value={formatCurrency(s.expectedCash)} tone="accent" />
      </div>

      <form className="mt-5 space-y-3 border-t border-[var(--border)] pt-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[15px] font-semibold">Đếm tiền kết ca</h3>
          <span className="flex-1" />
          <Button type="button" variant="ghost" size="sm" leadingIcon={<Calculator size={15} />} aria-pressed={byNote} onClick={() => setByNote((v) => !v)}>
            {byNote ? 'Nhập tổng số tiền' : 'Đếm theo tờ'}
          </Button>
        </div>
        {byNote ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {NOTES.map((v) => (
              <label key={v} className="flex items-center gap-2 rounded-item border border-[var(--border)] px-3 py-2">
                <Banknote size={16} className="shrink-0 text-[var(--text-muted)]" aria-hidden />
                <span className="w-[72px] shrink-0 font-mono text-[13px] font-semibold">{v.toLocaleString('vi-VN')}</span>
                <span className="text-[var(--text-muted)]">×</span>
                <TextInput
                  value={notes[v] ?? ''}
                  onChange={(e) => setNotes((p) => ({ ...p, [v]: e.target.value.replace(/[^\d]/g, '').slice(0, 5) }))}
                  inputMode="numeric"
                  aria-label={`Số tờ ${v.toLocaleString('vi-VN')} đồng`}
                  className="min-w-0 font-mono"
                />
              </label>
            ))}
          </div>
        ) : null}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[260px_260px_minmax(0,1fr)]">
          <Field label="Tiền đếm được" error={errors.countedCash} hint={byNote ? 'Tự cộng từ số tờ ở trên' : undefined}>
            {byNote ? (
              <div className="flex h-11 items-center rounded-control border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-[18px] font-semibold" aria-live="polite">{formatCurrency(noteSum)}</div>
            ) : (
              <MoneyInput value={counted} onChange={setCounted} label="Tiền đếm được" invalid={Boolean(errors.countedCash)} />
            )}
          </Field>
          {pick.picker(errors.cashierId)}
          <Field label={needReason ? 'Lý do chênh lệch' : 'Ghi chú'} required={needReason} error={errors.note} className="md:col-span-2 xl:col-span-1">
            <TextArea value={note} maxLength={300} rows={2} onChange={(e) => setNote(e.target.value)} aria-label={needReason ? 'Lý do chênh lệch' : 'Ghi chú kết ca'} placeholder={needReason ? 'Ví dụ: thối nhầm cho bàn 5' : 'Không bắt buộc'} />
          </Field>
        </div>
        {diff !== null ? (
          <p role="status" className={cn('rounded-item px-3 py-2 text-[14px] font-semibold',
            diff === 0 ? 'bg-[var(--success-soft)] text-[var(--success)]' : diff < 0 ? 'bg-[var(--danger-soft)] text-[var(--danger)]' : 'bg-[var(--warning-soft)] text-[var(--marigold-text)]')}>
            {diff === 0 ? 'Tiền trong két khớp với số phải có.' : diff < 0 ? `Két thiếu ${formatCurrency(-diff)} so với số phải có.` : `Két thừa ${formatCurrency(diff)} so với số phải có.`}
          </p>
        ) : null}
        <Button type="submit" disabled={pick.missing} leadingIcon={<Lock size={16} />}>Kết ca</Button>
      </form>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Kết ca két ${s.code}?`}
        description={`Phải có ${formatCurrency(s.expectedCash)}, đếm được ${formatCurrency(countedValue)}${diff ? ` (${diff < 0 ? 'thiếu' : 'thừa'} ${formatCurrency(Math.abs(diff))})` : ' (khớp)'}. Kết ca rồi thì không sửa được số.`}
        confirmLabel="Kết ca"
        cancelLabel="Đếm lại"
        tone={diff ? 'danger' : 'primary'}
        loading={m.isPending}
        onConfirm={() => m.mutate()}
      />
    </Card>
  );
}

/* ---------------------------------------------------------------- Các ca két */

function HistoryCard({ onOpen }: { onOpen: (id: string) => void }) {
  const [from, setFrom] = useState(todayKey(-6));
  const [to, setTo] = useState(todayKey());
  const err = rangeError(from, to);
  const q = useQuery({ queryKey: ['thu-ngan', 'cash-sessions', from, to], queryFn: () => getCashSessions({ from, to }), enabled: !err, placeholderData: (p) => p });
  const d = q.data;
  return (
    <Card className="overflow-hidden">
      <Toolbar>
        <h2 className="mr-auto text-[15px] font-semibold">Các ca két</h2>
        <div className="flex items-center gap-2">
          <TextInput type="date" aria-label="Từ ngày" value={from} max={todayKey()} onChange={(e) => setFrom(e.target.value)} className="w-[150px]" />
          <span className="text-[var(--text-secondary)]">–</span>
          <TextInput type="date" aria-label="Đến ngày" value={to} max={todayKey()} onChange={(e) => setTo(e.target.value)} className="w-[150px]" />
        </div>
      </Toolbar>
      {err ? (
        <p className="p-5 text-[13.5px] text-[var(--danger)]">{err}</p>
      ) : q.isError ? (
        <div className="p-5"><BlockError message={errorText(q.error, '')} onRetry={() => void q.refetch()} retrying={q.isFetching} /></div>
      ) : !d ? (
        <TableSkeleton cols={6} />
      ) : !d.items.length ? (
        <div className="p-5"><EmptyState icon={Banknote} title="Chưa có ca két nào trong khoảng này" description="Chọn khoảng ngày khác ở phía trên." /></div>
      ) : (
        <CashSessionTable items={d.items} onOpen={onOpen} />
      )}
    </Card>
  );
}
