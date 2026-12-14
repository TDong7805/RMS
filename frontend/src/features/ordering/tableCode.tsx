import { useCallback, useEffect, useRef, useState } from 'react';
import { Q, Sheet } from '@/features/ordering/QrParts';
import { BusinessError } from '@/lib/common';
import { cn } from '@/lib/cn';
import type { QrTableInfo } from '@/types';
import { forgetTableCode as forget, readTableCode as read, saveTableCode as save } from './tableCodeStore';

/**
 * Mã bàn 4 số theo lượt khách (V39, KT-14). Mã QR dán cố định trên bàn; khi nhà hàng bật "Khách nhập mã bàn", gửi món,
 * hủy món, nhắn nhà hàng, yêu cầu / hủy yêu cầu thanh toán phải kèm mã của lượt hiện tại (nhân viên báo khi mở bàn).
 *
 * Mã đã nhập được nhớ trong máy (tableCodeStore.ts) theo mã QR + đơn đang mở: tải lại trang không phải nhập lại; sang lượt
 * khách khác (đơn khác) thì bỏ.
 */
/** Khách đóng hộp nhập mã: thao tác dừng lại, không báo lỗi. */
export class TableCodeCancelled extends Error {
  constructor() {
    super('Chưa nhập mã bàn');
    this.name = 'TableCodeCancelled';
  }
}

// Kiểu trả về boolean (không phải "e is …"): lớp lỗi này giống hệt Error về cấu trúc, để TS tự suy thì sau khi loại nó lỗi còn lại bị coi là never.
export const isTableCodeCancelled = (e: unknown): boolean => e instanceof TableCodeCancelled;

type Ask = { error: string; resolve: (code: string) => void; reject: () => void };

/**
 * Bọc các lệnh ghi của khách: run(fn) hỏi mã trước nếu cần, gửi, và nếu máy chủ trả 403 (mã sai / sang lượt mới) thì hỏi lại
 * rồi gửi lại. Trả về `dialog` để đặt vào trang.
 */
export function useTableCodeGate(token: string, info: QrTableInfo | undefined) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const orderId = info?.order?.id ?? '';
  const required = Boolean(info?.tableCodeRequired);
  const latest = useRef({ orderId, required });
  latest.current = { orderId, required };

  // Đơn đã đổi (khách mới / bàn đã đóng): mã cũ không còn dùng.
  useEffect(() => {
    const s = read(token);
    if (s && s.orderId !== orderId) forget(token);
  }, [token, orderId]);

  const prompt = useCallback(
    (error: string) =>
      new Promise<string>((resolve, reject) => {
        setAsk({ error, resolve, reject: () => reject(new TableCodeCancelled()) });
      }),
    [],
  );

  const run = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T> => {
      let error = '';
      for (;;) {
        const { orderId: oid, required: req } = latest.current;
        if (req && !(read(token)?.orderId === oid && read(token)?.code)) {
          const code = await prompt(error);
          save(token, oid, code);
        }
        try {
          return await fn();
        } catch (e) {
          if (e instanceof BusinessError && e.status === 403) {
            forget(token);
            error = e.message;
            latest.current = { ...latest.current, required: true };
            continue;
          }
          throw e;
        }
      }
    },
    [token, prompt],
  );

  const dialog = (
    <TableCodeSheet
      ask={ask}
      onSubmit={(code) => { ask?.resolve(code); setAsk(null); }}
      onClose={() => { ask?.reject(); setAsk(null); }}
    />
  );
  return { run, dialog };
}

function TableCodeSheet({ ask, onSubmit, onClose }: { ask: Ask | null; onSubmit: (code: string) => void; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const open = Boolean(ask);
  useEffect(() => {
    if (!open) return;
    setCode('');
    setErr(ask?.error ?? '');
    const t = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(t);
  }, [open, ask]);
  const submit = () => {
    if (!/^\d{4}$/.test(code)) {
      setErr('Mã bàn gồm 4 chữ số');
      input.current?.focus();
      return;
    }
    onSubmit(code);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Nhập mã bàn">
      <form className="space-y-4 px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-1" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <p className="text-[15px] leading-[1.5] text-[var(--qr-muted)]">
          Nhập mã 4 số nhân viên đưa khi mở bàn. Chỉ cần nhập một lần cho lượt ăn này.
        </p>
        <div>
          <input
            ref={input}
            value={code}
            onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 4)); setErr(''); }}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={4}
            aria-label="Mã bàn 4 số"
            aria-invalid={Boolean(err)}
            aria-describedby={err ? 'ma-ban-loi' : undefined}
            className={cn(
              'h-16 w-full rounded-[14px] border-2 bg-[var(--qr-card)] text-center text-[30px] font-bold tracking-[0.5em] text-[var(--qr-text)] outline-none placeholder:text-[var(--qr-muted)] focus-visible:border-[var(--qr-cta)]',
              err ? 'border-[var(--qr-danger)]' : 'border-[var(--qr-line)]',
            )}
          />
          {err ? <p id="ma-ban-loi" role="alert" className="mt-1.5 text-[14px] text-[var(--qr-danger)]">{err}</p> : null}
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={cn(Q.btnGhost, 'flex-1')}>Để sau</button>
          <button type="submit" className={cn(Q.cta, 'flex-1')}>Xác nhận</button>
        </div>
      </form>
    </Sheet>
  );
}
