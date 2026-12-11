import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Bank, CreditCard, Money, PaperPlaneRight, Receipt } from '@phosphor-icons/react';
import { Q, SPRING, Sheet, StageArt, vnd } from '@/features/ordering/QrParts';
import { Screen, ScreenHeader } from '@/features/ordering/QrScreens';

import { METHOD_LABEL } from '@/features/ordering/requestLabels';
import { TransferQrBox } from '@/features/ordering/TransferQrBox';
import { cn } from '@/lib/cn';
import type { CustomerChat, CustomerRequest, OrderView, QrInvoice } from '@/types';

/* Trang đặt món: Nhắn nhà hàng (V37, thay Gọi nhân viên), Yêu cầu thanh toán + hóa đơn + cảm ơn (UC-KH-06). */

/** 3 lựa chọn cũ (Hỗ trợ / Tư vấn món / Khác) thành câu mở đầu — bấm là gửi. */
const STARTERS = ['Bàn mình cần hỗ trợ', 'Nhờ tư vấn món giúp mình', 'Cho mình hỏi chút'];
/** Câu nhanh khi đã nhắn. */
const QUICK = ['Thêm chén đũa', 'Thêm nước', 'Dọn bàn giúp mình', 'Cảm ơn'];
const SAFE = 'pb-[max(20px,env(safe-area-inset-bottom))]';
const BODY_MAX = 200;

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/* ---------------------------------------------------------------- Nhắn nhà hàng (V37, thay Gọi nhân viên) */

export function ChatSheet({ open, onClose, chat, sending, error, onSend, onOpenTable, onRead }: {
  open: boolean;
  onClose: () => void;
  chat: CustomerChat;
  sending: boolean;
  error: string;
  onSend: (text: string) => void;
  onOpenTable: () => void;
  /** Mở khung mà còn tin chưa xem → báo đã xem. */
  onRead: () => void;
}) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const { messages, unread, canType, left } = chat;
  const mine = messages.filter((m) => m.sender === 'customer');
  const lastMine = mine[mine.length - 1];

  useEffect(() => {
    if (open && unread > 0) onRead();
  }, [open, unread, onRead]);
  useEffect(() => {
    if (open) listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [open, messages.length]);

  const send = (v: string) => {
    const body = v.trim();
    if (!body || sending) return;
    onSend(body);
    setText('');
  };

  return (
    <Sheet open={open} onClose={onClose} title="Nhắn nhà hàng">
      {/* 3 vùng (11/12): đầu đứng yên · giữa (tin nhắn) nền riêng, chỉ vùng này cuộn · đáy (câu nhanh + ô gõ) đứng yên. */}
      <div className={cn('flex min-h-0 flex-col', messages.length ? 'h-[calc(80dvh-72px)]' : '')}>
        <p className="shrink-0 border-b border-[var(--qr-line)] px-4 pb-3 text-[13px] leading-[1.45] text-[var(--qr-muted)]">Tin nhắn gửi tới quầy thu ngân. Muốn hỏi món thì dùng Trợ lý món nhé.</p>
        {messages.length ? (
          <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain bg-[var(--qr-card)] px-4 py-3" aria-live="polite">
            {messages.map((m) => {
              if (m.sender === 'system') {
                return <p key={m.id} className="self-center rounded-full px-3 py-1 text-center text-[12.5px] text-[var(--qr-muted)] shadow-[inset_0_0_0_1px_var(--qr-line)]">{m.body}</p>;
              }
              const me = m.sender === 'customer';
              return (
                <div key={m.id} className={cn('flex max-w-[82%] flex-col', me ? 'items-end self-end' : 'items-start self-start')}>
                  {!me ? <span className="mb-0.5 text-[12px] text-[var(--qr-muted)]">{m.sender === 'auto' ? 'Nhà hàng' : m.staffName ?? 'Thu ngân'}</span> : null}
                  <p className={cn('whitespace-pre-wrap break-words rounded-[14px] px-3.5 py-2 text-[15px] leading-[1.4]', me ? 'bg-[var(--qr-solid)] text-[var(--qr-on-solid)]' : 'bg-[var(--qr-ground)] shadow-[inset_0_0_0_1px_var(--qr-line)]')}>{m.body}</p>
                  <span className="mt-0.5 text-[12px] text-[var(--qr-muted)]">
                    {hhmm(m.createdAt)}{me && m.id === lastMine?.id ? (m.read ? ' · Đã xem' : ' · Đã gửi') : ''}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}

        <div className={cn('shrink-0 space-y-3 px-4 pt-3', messages.length && 'border-t border-[var(--qr-line)]', SAFE)}>
        {canType ? (
          <>
            <div className="flex flex-wrap gap-2">
              {(mine.length ? QUICK : STARTERS).map((q) => (
                <button key={q} type="button" disabled={sending || left === 0} onClick={() => send(q)} className="min-h-11 rounded-[12px] px-3.5 text-[14px] shadow-[inset_0_0_0_1px_var(--qr-line)] transition-shadow active:scale-[0.97] disabled:opacity-45">{q}</button>
              ))}
            </div>
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}>
              <label className="min-w-0 flex-1">
                <span className="sr-only">Tin nhắn</span>
                <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, BODY_MAX))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }} rows={1} disabled={left === 0} placeholder={left === 0 ? 'Đã hết lượt nhắn' : 'Nhập tin nhắn…'} className={cn(Q.input, 'max-h-28 resize-none')} />
              </label>
              <button type="submit" disabled={sending || !text.trim() || left === 0} aria-label="Gửi tin nhắn" className={cn(Q.btn, 'shrink-0 px-4')}>
                <PaperPlaneRight size={20} weight="fill" />
              </button>
            </form>
            {error ? <p className="text-[13px] text-[var(--qr-danger)]">{error}</p> : null}
            {text.length > BODY_MAX - 40 || left <= 5 ? (
              <p className="text-[12.5px] text-[var(--qr-muted)]">
                {text.length > BODY_MAX - 40 ? `${text.length}/${BODY_MAX} ký tự` : ''}{text.length > BODY_MAX - 40 && left <= 5 ? ' · ' : ''}{left <= 5 ? (left ? `Còn ${left} tin nhắn` : 'Bàn đã gửi tối đa số tin, vui lòng gọi nhân viên gần nhất') : ''}
              </p>
            ) : null}
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-[15px] leading-[1.5]">Bàn chưa mở. Nhờ nhân viên đến mở bàn để gọi món và nhắn tin.</p>
            {error ? <p className="text-[13px] text-[var(--qr-danger)]">{error}</p> : null}
            <button type="button" disabled={sending} onClick={onOpenTable} className={cn(Q.btn, 'w-full')}>{sending ? 'Đang gửi…' : 'Nhờ mở bàn'}</button>
          </div>
        )}
        </div>
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- Yêu cầu thanh toán (màn "Checkout") */

const METHODS = [
  { key: 'cash', label: 'Tiền mặt', icon: Money },
  { key: 'card', label: 'Thẻ', icon: CreditCard },
  { key: 'transfer', label: 'Chuyển khoản', icon: Bank },
] as const;

export function PaymentScreen({ restaurant, table, area, order, waiting, sending, errors, onBack, onSend, onCancel }: {
  restaurant: string;
  table: string;
  area: string;
  order: OrderView | null;
  waiting: CustomerRequest | null;
  sending: boolean;
  errors: Record<string, string>;
  onBack: () => void;
  onSend: (body: { method: 'cash' | 'card' | 'transfer'; vatCompany: string; vatTaxCode: string }) => void;
  onCancel: (id: string) => void;
}) {
  const [method, setMethod] = useState<'cash' | 'card' | 'transfer'>('cash');
  const [vat, setVat] = useState(false);
  const [company, setCompany] = useState('');
  const [tax, setTax] = useState('');
  const items = (order?.items ?? []).filter((i) => i.status !== 'cancelled');
  const unfinished = items.filter((i) => i.status === 'pending' || i.status === 'cooking').length;
  const count = items.reduce((s, i) => s + i.qty, 0);

  return (
    <Screen label="Yêu cầu thanh toán" onClose={onBack}>
      <ScreenHeader title="Yêu cầu thanh toán" onBack={onBack} table={table} />
      <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-6 pt-3">
        <p className="text-[14px] text-[var(--qr-muted)]">{restaurant} · Bàn {table} · {area}. Bạn thanh toán với nhân viên tại bàn hoặc tại quầy.</p>

        {waiting ? (
          <div className={cn(Q.card, 'p-4 shadow-[inset_0_0_0_1.5px_var(--qr-ok)]')}>
            <p className="text-[15px] font-semibold text-[var(--qr-ok)]">Đã gửi yêu cầu thanh toán</p>
            <p className="mt-1 text-[14px] text-[var(--qr-muted)]">Nhân viên sẽ mang hóa đơn đến. Hình thức: {METHOD_LABEL[waiting.paymentMethod ?? 'cash']}.</p>
          </div>
        ) : null}

        <div className={cn(Q.card, 'p-4')}>
          <p className="mb-2 text-[15px] font-semibold">Món đã gọi</p>
          <ul className="space-y-2">
            {items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 text-[14px]">
                <span className="min-w-0">{i.name} <span className="text-[var(--qr-muted)]">×{i.qty}</span></span>
                <span className="shrink-0 font-medium">{vnd(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
          {unfinished > 0 ? <p className="mt-3 rounded-[14px] px-3 py-2 text-[13px] font-semibold shadow-[inset_0_0_0_1.5px_var(--qr-fire)]">Còn {unfinished} món chưa xong. Bạn vẫn muốn thanh toán?</p> : null}
        </div>

        <div className={cn(Q.card, 'p-4')}>
          <div className="flex items-baseline justify-between"><span className="text-[15px] font-semibold">Tổng {count} món</span><span className={cn(Q.price, 'text-[28px]')}>{vnd(order?.subtotal ?? 0)}</span></div>
          <p className="mt-1.5 text-[13px] text-[var(--qr-muted)]">Giá đã gồm thuế. Thu ngân lập hóa đơn chính thức.</p>
        </div>

        {waiting ? null : (
          <>
            <div className={cn(Q.card, 'p-4')}>
              <p className="mb-2.5 text-[15px] font-semibold">Hình thức thanh toán</p>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Hình thức thanh toán">
                {METHODS.map(({ key, label, icon: Icon }) => (
                  <motion.button whileTap={{ scale: 0.95 }} key={key} type="button" role="radio" aria-checked={method === key} onClick={() => setMethod(key)} className={cn('flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-[12px] px-2 text-[14px] font-semibold transition-colors', method === key ? 'bg-[var(--qr-solid)] text-[var(--qr-on-solid)]' : 'shadow-[inset_0_0_0_1px_var(--qr-line)]')}>
                    <Icon size={24} />{label}
                  </motion.button>
                ))}
              </div>
              {errors.method ? <p className="mt-1 text-[13px] text-[var(--qr-danger)]">{errors.method}</p> : null}
              <p className="mt-2 text-[13px] text-[var(--qr-muted)]">Chọn chuyển khoản sẽ có mã QR khi thu ngân lập hóa đơn.</p>
            </div>
            <div className={cn(Q.card, 'p-4')}>
              <label className="flex items-center justify-between text-[15px] font-semibold">
                Xuất hóa đơn VAT
                <input type="checkbox" checked={vat} onChange={(e) => setVat(e.target.checked)} className="h-6 w-6 accent-[var(--qr-fire)]" />
              </label>
              {vat ? (
                <div className="mt-3 space-y-2.5">
                  <div>
                    <p className="mb-1 text-[13px] text-[var(--qr-muted)]">Tên công ty</p>
                    <input value={company} onChange={(e) => setCompany(e.target.value.slice(0, 200))} aria-label="Tên công ty" className={Q.input} />
                    {errors.vatCompany ? <p className="mt-1 text-[13px] text-[var(--qr-danger)]">{errors.vatCompany}</p> : null}
                  </div>
                  <div>
                    <p className="mb-1 text-[13px] text-[var(--qr-muted)]">Mã số thuế</p>
                    <input value={tax} onChange={(e) => setTax(e.target.value.slice(0, 14))} inputMode="numeric" aria-label="Mã số thuế" className={Q.input} />
                    {errors.vatTaxCode ? <p className="mt-1 text-[13px] text-[var(--qr-danger)]">{errors.vatTaxCode}</p> : null}
                  </div>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
      <div className="border-t border-[var(--qr-line)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        {waiting ? (
          <div className="flex gap-3">
            {waiting.status === 'new' ? <button type="button" disabled={sending} onClick={() => onCancel(waiting.id)} className={cn(Q.btnGhost, 'flex-1')}>Hủy yêu cầu</button> : null}
            <button type="button" onClick={onBack} className={cn(Q.btn, 'flex-1')}>Đóng</button>
          </div>
        ) : (
          <button type="button" disabled={sending || items.length === 0} onClick={() => onSend({ method, vatCompany: vat ? company : '', vatTaxCode: vat ? tax : '' })} className={cn(Q.btn, 'min-h-14 w-full justify-between whitespace-nowrap')}>
            <span>{sending ? 'Đang gửi…' : 'Gửi yêu cầu thanh toán'}</span>
            <span className={cn(Q.price, 'text-[22px]')}>{vnd(order?.subtotal ?? 0)}</span>
          </button>
        )}
      </div>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Hóa đơn chờ thanh toán (màn "Order Summary") */

export function InvoiceScreen({ invoice, table, preferTransfer, onBack }: { invoice: QrInvoice; table: string; preferTransfer: boolean; onBack: () => void }) {
  const [showQr, setShowQr] = useState(preferTransfer);
  const count = invoice.lines.reduce((s, l) => s + l.qty, 0);
  return (
    <Screen label={`Hóa đơn ${invoice.code}`} onClose={onBack}>
      <ScreenHeader title="Hóa đơn" onBack={onBack} table={table} />
      <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-6 pt-3">
        <div className="text-center">
          <p className="text-[13px] text-[var(--qr-muted)]">Mã hóa đơn</p>
          <p className="qr-display text-[32px]">{invoice.code}</p>
        </div>
        {invoice.transfer && showQr ? (
          <TransferQrBox transfer={invoice.transfer} />
        ) : (
          <div className={cn(Q.card, 'p-4 text-center')}>
            <Receipt size={30} className="mx-auto text-[var(--qr-text)]" />
            <p className="mt-2 text-[15px] font-medium">Đưa mã hóa đơn cho nhân viên để thanh toán</p>
            {invoice.transfer ? <button type="button" onClick={() => setShowQr(true)} className={cn(Q.btnGhost, 'mt-3')}>Hiện mã QR chuyển khoản</button> : null}
          </div>
        )}
        <div className={cn(Q.card, 'p-4')}>
          <p className="mb-2 text-[15px] font-semibold">Món</p>
          <ul className="space-y-2">
            {invoice.lines.map((l, i) => (
              <li key={i} className="flex justify-between gap-3 text-[14px]">
                <span>
                  {l.name} <span className="text-[var(--qr-muted)]">×{l.qty}</span>
                  {l.detail ? <span className="block text-[13px] leading-snug text-[var(--qr-muted)]">{l.detail}</span> : null}
                </span>
                <span className="font-medium">{vnd(l.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={cn(Q.card, 'p-4')}>
          <div className="flex items-baseline justify-between"><span className="text-[15px] font-semibold">Tổng {count} món</span><span className={cn(Q.price, 'text-[28px]')}>{vnd(invoice.total)}</span></div>
        </div>
        <p className="text-center text-[13px] text-[var(--qr-muted)]">{invoice.transfer ? 'Chuyển khoản xong, nhân viên sẽ kiểm tra và xác nhận.' : 'Thanh toán với nhân viên tại bàn hoặc quầy.'}</p>
      </div>
      <div className="border-t border-[var(--qr-line)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        <button type="button" onClick={onBack} className={cn(Q.btn, 'w-full')}>Đóng</button>
      </div>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Đã thanh toán */

export function ThanksScreen({ code, total, onClose }: { code: string; total: number; onClose: () => void }) {
  return (
    <Screen label="Cảm ơn quý khách">
      <StageArt art="served" size={200} className="mt-[max(16px,env(safe-area-inset-top))] h-[260px] w-full shrink-0" />
      <div className="flex flex-1 flex-col px-5 pt-2 text-center">
        <motion.h1 initial={{ y: 16 }} animate={{ y: 0 }} transition={{ ...SPRING, delay: 0.15 }} className="qr-display text-[30px]">Cảm ơn quý khách!</motion.h1>
        <motion.p initial={{ y: 16 }} animate={{ y: 0 }} transition={{ ...SPRING, delay: 0.22 }} className="mt-1 text-[14px] text-[var(--qr-muted)]">Hóa đơn <b className="text-[var(--qr-text)]">{code}</b> ({vnd(total)}) đã được thanh toán.</motion.p>
        <motion.p initial={{ y: 16 }} animate={{ y: 0 }} transition={{ ...SPRING, delay: 0.29 }} className="mt-1 text-[14px] text-[var(--qr-muted)]">Hẹn gặp lại quý khách!</motion.p>
        <div className="mt-auto pb-[max(20px,env(safe-area-inset-bottom))] pt-5">
          <button type="button" onClick={onClose} className={cn(Q.btn, 'w-full')}>Xem thực đơn</button>
        </div>
      </div>
    </Screen>
  );
}
