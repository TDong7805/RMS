import { useState } from 'react';
import { motion } from 'motion/react';
import { Bank, CreditCard, Money, Receipt } from '@phosphor-icons/react';
import { Q, SPRING, Sheet, StageArt, vnd } from '@/features/ordering/QrParts';
import { Screen, ScreenHeader } from '@/features/ordering/QrScreens';

import { METHOD_LABEL, REQUEST_TYPE_LABEL } from '@/features/ordering/requestLabels';
import { TransferQrBox } from '@/features/ordering/TransferQrBox';
import { cn } from '@/lib/cn';
import type { CustomerRequest, OrderView, QrInvoice } from '@/types';

/* Trang đặt món: Gọi nhân viên (UC-KH-05), Yêu cầu thanh toán + hóa đơn + cảm ơn (UC-KH-06). */

/** Gợi ý nhanh theo từng loại yêu cầu (bấm gợi ý chỉ điền nội dung, loại yêu cầu giữ nguyên). */
const QUICK: Record<'support' | 'consult' | 'other', string[]> = {
  support: ['Mở bàn giúp tôi', 'Thêm chén đũa', 'Thêm nước', 'Dọn bàn'],
  consult: ['Món nào hợp 2 người?', 'Gợi ý món ít cay', 'Gợi ý đồ uống', 'Độ chín nào ngon?'],
  other: [],
};
const SAFE = 'pb-[max(20px,env(safe-area-inset-bottom))]';

/* ---------------------------------------------------------------- Gọi nhân viên */

export function CallStaffSheet({ open, onClose, waiting, sending, onSend, onCancel, error, tableOpen = false }: {
  open: boolean;
  onClose: () => void;
  waiting: CustomerRequest | null;
  sending: boolean;
  onSend: (type: 'support' | 'consult' | 'other', content: string) => void;
  onCancel: (id: string) => void;
  error: string;
  /** Bàn đã mở (có đơn) → không gợi ý "Mở bàn giúp tôi". */
  tableOpen?: boolean;
}) {
  const [type, setType] = useState<'support' | 'consult' | 'other'>('support');
  const [content, setContent] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Gọi nhân viên">
      {waiting ? (
        <div className={cn('space-y-4 px-4 pt-1', SAFE)}>
          <div className={cn(Q.card, 'flex items-center gap-3 p-3 shadow-[inset_0_0_0_1.5px_var(--qr-fire)]')}>
            <StageArt art="ready" compact size={64} className="h-16 w-16 shrink-0" />
            <div>
              <p className="text-[15px] font-semibold">
                {waiting.status === 'forwarded' ? `Nhân viên${waiting.assignedName ? ' ' + waiting.assignedName : ''} đang đến bàn bạn` : 'Đã gửi yêu cầu, nhân viên sẽ đến ngay'}
              </p>
              <p className="mt-0.5 text-[13px] text-[var(--qr-muted)]">{REQUEST_TYPE_LABEL[waiting.type]}{waiting.content ? ` · ${waiting.content}` : ''}</p>
            </div>
          </div>
          <div className="flex gap-3">
            {waiting.status === 'new' ? <button type="button" disabled={sending} onClick={() => onCancel(waiting.id)} className={cn(Q.btnGhost, 'flex-1')}>Hủy yêu cầu</button> : null}
            <button type="button" onClick={onClose} className={cn(Q.btn, 'flex-1')}>Đóng</button>
          </div>
        </div>
      ) : (
        <div className={cn('space-y-4 px-4 pt-1', SAFE)}>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Loại yêu cầu">
            {(['support', 'consult', 'other'] as const).map((k) => (
              <motion.button whileTap={{ scale: 0.94 }} key={k} type="button" role="radio" aria-checked={type === k} onClick={() => { setType(k); if (Object.values(QUICK).flat().includes(content)) setContent(''); }} className={cn('min-h-11 rounded-[12px] px-2 text-[14px] font-semibold transition-colors', type === k ? 'bg-[var(--qr-solid)] text-[var(--qr-on-solid)]' : 'shadow-[inset_0_0_0_1px_var(--qr-line)]')}>
                {REQUEST_TYPE_LABEL[k]}
              </motion.button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK[type].filter((q) => !(tableOpen && q === 'Mở bàn giúp tôi')).map((q) => (
              <button key={q} type="button" onClick={() => setContent(q)} className={cn('min-h-11 rounded-[12px] px-3.5 text-[14px] transition-shadow', content === q ? 'font-semibold shadow-[inset_0_0_0_1.5px_var(--qr-text)]' : 'shadow-[inset_0_0_0_1px_var(--qr-line)]')}>{q}</button>
            ))}
          </div>
          <div>
            <textarea value={content} onChange={(e) => setContent(e.target.value.slice(0, 300))} rows={2} placeholder={type === 'other' ? 'Nội dung yêu cầu (bắt buộc)' : 'Nội dung (không bắt buộc)'} aria-label="Nội dung yêu cầu" className={cn(Q.input, 'resize-none')} />
            {error ? <p className="mt-1 text-[13px] text-[var(--qr-danger)]">{error}</p> : null}
          </div>
          <button type="button" disabled={sending} onClick={() => onSend(type, content)} className={cn(Q.btn, 'w-full')}>{sending ? 'Đang gửi…' : 'Gửi yêu cầu'}</button>
        </div>
      )}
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
