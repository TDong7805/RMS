import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/common/Badge';
import { BlockError } from '@/components/common/EmptyState';
import { Modal } from '@/components/common/Modal';
import { DataTable, DetailRow, rowLink, TableSkeleton, Td, Th } from '@/components/common/PageParts';
import { getCashSession } from '@/api/ordering';
import { INVOICE_STATUS } from '@/features/ordering/cashierParts';
import { formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
import type { CashSession } from '@/types';

/*
 * V40 — phần dùng chung của Kết ca, kiểm két: nhãn chênh lệch và hộp chi tiết một ca két.
 * Dùng ở màn Thu ngân (/thu-ngan/ket-ca) và tab "Kết ca" của Quản lý (/quan-ly/so-lieu?tab=cash).
 */

/** Chữ số tiền dạng số liệu. */
export const cashMoney = (n: number) => <span className="font-mono tabular-nums">{formatCurrency(n)}</span>;

/** Nhãn kết quả kết ca: Khớp / Thiếu x / Thừa x; ca đang mở thì "Đang mở". */
export function CashDiffBadge({ session }: { session: Pick<CashSession, 'status' | 'difference'> }) {
  if (session.status === 'open' || session.difference === null) return <Badge variant="info">Đang mở</Badge>;
  if (session.difference === 0) return <Badge variant="accent">Khớp</Badge>;
  return session.difference < 0
    ? <Badge variant="danger">Thiếu {formatCurrency(-session.difference)}</Badge>
    : <Badge variant="warning">Thừa {formatCurrency(session.difference)}</Badge>;
}

/** Hộp chi tiết ca két: số liệu + danh sách khoản thu tiền mặt trong ca. */
export function CashSessionDetailModal({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['thu-ngan', 'cash-session', id], queryFn: () => getCashSession(id), enabled: Boolean(id), retry: false });
  const s = q.data?.session;
  return (
    <Modal
      open={Boolean(id)}
      onOpenChange={(o) => { if (!o) onClose(); }}
      size="lg"
      title={s ? `Ca két ${s.code}` : 'Ca két'}
      description={s ? (s.status === 'open' ? 'Ca đang mở — số liệu tính tới lúc này' : 'Số liệu chốt lúc kết ca') : undefined}
    >
      {q.isError ? (
        <BlockError message={q.error instanceof Error ? q.error.message : undefined} onRetry={() => void q.refetch()} retrying={q.isFetching} />
      ) : !q.data || !s ? (
        <TableSkeleton rows={4} cols={3} />
      ) : (
        <div className="space-y-4">
          <dl>
            <DetailRow label="Mở ca">{formatDateTime(s.openedAt)}{s.openedBy ? ` · ${s.openedBy}` : ''}</DetailRow>
            <DetailRow label="Kết ca">{s.closedAt ? `${formatDateTime(s.closedAt)}${s.closedBy ? ` · ${s.closedBy}` : ''}` : 'Chưa kết'}</DetailRow>
            <DetailRow label="Tiền đầu ca">{cashMoney(s.openingCash)}</DetailRow>
            <DetailRow label="Tiền mặt đã thu">{cashMoney(s.cashSales)}</DetailRow>
            <DetailRow label="Phải có trong két">{cashMoney(s.expectedCash)}</DetailRow>
            {s.countedCash !== null ? <DetailRow label="Đếm được">{cashMoney(s.countedCash)}</DetailRow> : null}
            <DetailRow label="Kết quả"><CashDiffBadge session={s} /></DetailRow>
            {s.openNote ? <DetailRow label="Ghi chú mở ca">{s.openNote}</DetailRow> : null}
            {s.closeNote ? <DetailRow label="Ghi chú kết ca">{s.closeNote}</DetailRow> : null}
          </dl>
          <div>
            <h3 className="mb-2 text-[14px] font-semibold">Các lần thu tiền mặt ({q.data.payments.length})</h3>
            {q.data.payments.length ? (
              <div className="overflow-hidden rounded-item border border-[var(--border)]">
                <DataTable minWidth={520}>
                  <thead><tr><Th>Hóa đơn</Th><Th>Thu lúc</Th><Th>Người thu</Th><Th className="text-right">Số tiền</Th></tr></thead>
                  <tbody>
                    {q.data.payments.map((p, i) => (
                      <tr key={`${p.invoiceId}-${i}`}>
                        <Td className="whitespace-nowrap">
                          <span className="font-mono">{p.invoiceCode}</span> · {p.tableCode}
                          {p.invoiceStatus !== 'paid' ? <> <Badge variant={INVOICE_STATUS[p.invoiceStatus].variant}>{INVOICE_STATUS[p.invoiceStatus].label}</Badge></> : null}
                        </Td>
                        <Td className="whitespace-nowrap">{formatDateTime(p.paidAt)}</Td>
                        <Td>{p.receivedBy ?? '—'}</Td>
                        <Td className={p.counted ? 'text-right' : 'text-right text-[var(--text-muted)] line-through'}>{cashMoney(p.amount)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              </div>
            ) : (
              <p className="text-[13.5px] text-[var(--text-secondary)]">Chưa thu tiền mặt lần nào trong ca này.</p>
            )}
            {q.data.payments.some((p) => !p.counted) ? (
              <p className="mt-2 text-[12.5px] text-[var(--text-muted)]">Số gạch ngang: hóa đơn Quản lý hủy {s.status === 'open' ? 'trong ca' : 'trước lúc kết ca'}, không tính vào tiền phải có (coi như đã trả lại tiền khách).</p>
            ) : null}
            {q.data.payments.some((p) => p.counted && p.invoiceStatus !== 'paid') ? (
              <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">Hóa đơn hủy sau khi kết ca vẫn nằm trong số đã chốt của ca này.</p>
            ) : null}
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Bảng ca két — dùng cả ở màn Thu ngân và tab Kết ca của Quản lý. */
export function CashSessionTable({ items, onOpen }: { items: CashSession[]; onOpen: (id: string) => void }) {
  return (
    <DataTable minWidth={640}>
      <thead>
        <tr><Th>Mã</Th><Th>Mở ca</Th><Th>Kết ca</Th><Th className="text-right">Phải có</Th><Th className="text-right">Đếm được</Th><Th className="hidden xl:table-cell">Kết quả</Th></tr>
      </thead>
      <tbody>
        {items.map((s) => (
          <tr key={s.id} {...rowLink(() => onOpen(s.id))}>
            <Td className="whitespace-nowrap">
              <button type="button" onClick={() => onOpen(s.id)} aria-label={`Xem ca két ${s.code}`} className="font-mono hover:text-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">{s.code}</button>
            </Td>
            <Td className="whitespace-nowrap">{formatDateTime(s.openedAt)}<span className="block text-[12.5px] text-[var(--text-secondary)]">{s.openedBy ?? '—'}</span></Td>
            <Td className="whitespace-nowrap">{s.closedAt ? <>{formatDateTime(s.closedAt)}<span className="block text-[12.5px] text-[var(--text-secondary)]">{s.closedBy ?? '—'}</span></> : '—'}</Td>
            <Td className="text-right">{cashMoney(s.expectedCash)}<span className="block whitespace-nowrap text-[12.5px] text-[var(--text-secondary)]">đầu ca {formatCurrency(s.openingCash)}</span></Td>
            <Td className="text-right">
              {s.countedCash !== null ? cashMoney(s.countedCash) : '—'}
              {/* Màn hẹp (< 1280px, có thanh menu Quản lý) gộp cột Kết quả vào đây để bảng không phải cuộn ngang. */}
              <span className="mt-1 block whitespace-nowrap xl:hidden"><CashDiffBadge session={s} /></span>
            </Td>
            <Td className="hidden whitespace-nowrap xl:table-cell"><CashDiffBadge session={s} /></Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
