import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClipboardList, PackageCheck } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { StickySaveBar } from '@/components/common/StickySaveBar';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import { Field, TextArea, TextInput } from '@/components/common/Form';
import { ConfirmDialog } from '@/components/common/Modal';
import { DataTable, TableSkeleton, Td, Th } from '@/components/common/PageParts';
import { Skeleton } from '@/components/common/Skeleton';
import { receivePurchaseOrder } from '@/api/warehouse-receipts';
import { usePurchaseOrder, useWaitingPurchaseOrders, wk } from '@/features/warehouse/queries';
import { formatQty, formatSpec, purchaseStatusLabel } from '@/features/warehouse/labels';
import { isQty, parseMoney, parseQty } from '@/features/warehouse/parts';
import { useUnsavedGuard } from '@/hooks/use-unsaved-guard';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { formatCurrency } from '@/lib/format';
import { formatDateOnly } from '@/lib/labels';
import { enterNext } from '@/lib/enterNext';
import type { ReceiveInput } from '@/types';

const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** #10: nhận dư tối đa gấp đôi số đặt (khớp ReceiptService.MAX_OVER_RATIO). */
const MAX_OVER_RATIO = 2;

/** UC-KHO-17 (1a): chọn phiếu đang chờ nhận từ menu Nhập kho. */
export function ChooseWaitingPurchasePage() {
  const navigate = useNavigate();
  const list = useWaitingPurchaseOrders();
  return (
    <AppShell meta={{ label: 'Nhận hàng theo phiếu mua', parent: 'Nhập kho', parentTo: '/kho/nhap-kho' }}>
      <div className="min-w-0 space-y-4">
        <SubPageHeader
          title="Nhận hàng theo phiếu mua"
          description="Chọn phiếu mua đang chờ nhận (Chưa nhận hoặc Nhận một phần)."
          backTo="/kho/nhap-kho"
        />
        <Card className="overflow-hidden">
          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} /></div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton cols={6} />
          ) : list.data.length === 0 ? (
            <div className="p-5"><EmptyState icon={ClipboardList} title="Không có phiếu mua nào đang chờ nhận." /></div>
          ) : (
            <DataTable minWidth={860}>
              <thead><tr><Th>Mã</Th><Th>Tên phiếu</Th><Th>Nhà cung cấp</Th><Th>Dự kiến nhận</Th><Th>Trạng thái</Th><Th className="text-right"><span className="sr-only">Thao tác</span></Th></tr></thead>
              <tbody>
                {list.data.map((r) => {
                  const st = purchaseStatusLabel(r.status, r.receiveStatus);
                  return (
                    <tr key={r.id} className="hover:bg-[var(--bg-subtle)]">
                      <Td className="font-mono text-[12.5px] font-semibold">{r.code}</Td>
                      <Td>{r.name}</Td>
                      <Td>{r.supplierName}</Td>
                      <Td className="whitespace-nowrap text-[13px]">{r.expectedDate ? formatDateOnly(r.expectedDate) : '—'}{r.late ? <> <Badge variant="danger">Trễ hạn</Badge></> : null}</Td>
                      <Td><Badge variant={st.variant}>{st.label}</Badge></Td>
                      <Td className="text-right">
                        <Button size="sm" leadingIcon={<PackageCheck size={14} />} onClick={() => navigate(`/kho/phieu-mua/${r.id}/nhan-hang`)}>Nhận hàng</Button>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          )}
        </Card>
      </div>
    </AppShell>
  );
}

/** UC-KHO-17: Nhận hàng theo phiếu mua. */
export function ReceivePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = usePurchaseOrder(id);
  const po = detail.data;
  const [qty, setQty] = useState<Record<string, string>>({});
  // #10: đơn giá thực tế theo hóa đơn nhà cung cấp — điền sẵn giá phiếu mua.
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [initialPrices, setInitialPrices] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [initialQty, setInitialQty] = useState('');

  const lines = useMemo(() => po?.lines ?? [], [po]);
  const remainingOf = (lineId: string) => {
    const l = lines.find((x) => x.id === lineId);
    return l && l.qtyOrdered !== null ? Math.max(0, r3(l.qtyOrdered - l.qtyReceived)) : 0;
  };

  // Số lượng nhận lần này điền sẵn bằng Số lượng còn lại.
  useEffect(() => {
    if (!po || initialQty) return;
    const filled = Object.fromEntries(po.lines.map((l) => [l.id, String(l.qtyOrdered === null ? 0 : Math.max(0, r3(l.qtyOrdered - l.qtyReceived)))]));
    setQty(filled);
    setInitialQty(JSON.stringify(filled));
    const p = Object.fromEntries(po.lines.map((l) => [l.id, l.unitPrice === null ? '' : String(l.unitPrice)]));
    setPrices(p);
    setInitialPrices(p);
  }, [po, initialQty]);

  const dirty = Boolean(initialQty)
    && (JSON.stringify(qty) !== initialQty || JSON.stringify(prices) !== JSON.stringify(initialPrices) || note !== '' || Object.values(notes).some(Boolean));
  const leave = useUnsavedGuard(dirty);
  const discard = () => {
    if (initialQty) setQty(JSON.parse(initialQty) as Record<string, string>);
    setPrices(initialPrices);
    setNotes({});
    setNote('');
    setErrors({});
  };

  const parsed = lines.map((l) => {
    const text = (qty[l.id] ?? '').trim();
    const value = text === '' ? 0 : parseQty(text);
    // Ô giá chưa sửa → giá phiếu mua (gửi null); đã sửa → giá thực tế.
    const priceText = (prices[l.id] ?? '').trim();
    const priceChanged = priceText !== (initialPrices[l.id] ?? '');
    const price = priceChanged ? parseMoney(priceText) : l.unitPrice;
    const remaining = l.qtyOrdered === null ? 0 : Math.max(0, r3(l.qtyOrdered - l.qtyReceived));
    const over = value > remaining + 1e-9;
    const priceDiff = priceChanged && price !== l.unitPrice;
    return { line: l, value, price, priceChanged, remaining, over, priceDiff };
  });
  const totalValue = parsed.reduce((s, p) => (p.value > 0 && p.price && p.price > 0 ? s + Math.round(p.value * p.price) : s), 0);
  const count = parsed.filter((p) => p.value > 0).length;
  const overCount = parsed.filter((p) => p.value > 0 && p.over).length;
  const priceDiffCount = parsed.filter((p) => p.value > 0 && p.priceDiff).length;

  const mutation = useApiMutation((input: ReceiveInput) => receivePurchaseOrder(id!, input), {
    invalidate: [wk.all],
    success: (r) => `Đã nhập kho phiếu ${r.code} (theo phiếu mua ${r.purchaseOrderCode ?? po?.code ?? ''})`,
    onFieldErrors: (f) => {
      // Lỗi máy chủ theo vị trí dòng gửi lên → đổi về id dòng phiếu mua.
      const mapped: Record<string, string> = {};
      Object.entries(f).forEach(([k, v]) => {
        const m = /^lines\.(\d+)\.(\w+)$/.exec(k);
        if (m) mapped[`${lines[Number(m[1])]?.id}.${m[2]}`] = v;
        else mapped[k] = v;
      });
      setErrors(mapped);
      setConfirming(false);
    },
    onSuccess: () => {
      leave.allowLeave();
      navigate('/kho/phieu-mua');
    },
  });

  const validate = (): boolean => {
    const local: Record<string, string> = {};
    parsed.forEach(({ line, value, price, remaining, over, priceDiff }) => {
      if (!isQty(value)) {
        local[`${line.id}.qty`] = 'Số lượng không hợp lệ';
        return;
      }
      if (value <= 0) return;
      const maxTotal = (line.qtyOrdered ?? 0) * MAX_OVER_RATIO;
      if (line.qtyReceived + value > maxTotal + 1e-9) {
        local[`${line.id}.qty`] = `Nhận dư tối đa gấp đôi số đặt (${formatQty(maxTotal, line.purchaseUnit)}, đã nhận ${formatQty(line.qtyReceived)}). Phần dư hơn nữa hãy trả lại hoặc nhập bằng Nhập kho không phiếu.`;
      }
      if (!(price !== null && price > 0)) local[`${line.id}.unitPrice`] = 'Đơn giá phải lớn hơn 0';
      if ((over || priceDiff) && !(notes[line.id] ?? '').trim()) {
        local[`${line.id}.note`] = over && priceDiff ? 'Ghi chú lý do nhận dư và giá khác phiếu mua'
          : over ? `Ghi chú lý do nhận dư số còn lại (${formatQty(remaining, line.purchaseUnit)})`
          : `Ghi chú lý do đơn giá khác phiếu mua (${formatCurrency(line.unitPrice ?? 0)})`;
      }
    });
    if (!Object.keys(local).length && count === 0) local.lines = 'Vui lòng nhập số lượng nhận cho ít nhất một nguyên liệu';
    setErrors(local);
    return Object.keys(local).length === 0;
  };

  const submit = () => {
    mutation.mutate({
      note,
      lines: parsed.map((p) => ({
        purchaseOrderItemId: p.line.id,
        qty: p.value,
        note: notes[p.line.id] ?? '',
        unitPrice: p.priceChanged ? p.price : null,
      })),
    });
  };

  const waiting = po && po.status === 'ordered' && (po.receiveStatus === 'not_received' || po.receiveStatus === 'partial');

  return (
    <AppShell meta={{ label: 'Nhận hàng', parent: 'Nhập kho', parentTo: '/kho/nhap-kho' }}>
      <div className="min-w-0 space-y-4">
        <SubPageHeader
          title={po ? `Nhận hàng · ${po.code}` : 'Nhận hàng theo phiếu mua'}
          backTo={id ? `/kho/phieu-mua/${id}` : '/kho/phieu-mua'}
          description={po ? `${po.supplier.name} · đặt ngày ${po.orderDate ? formatDateOnly(po.orderDate) : '—'}. Đối chiếu đơn giá với hóa đơn của nhà cung cấp trước khi nhập kho.` : undefined}
        />
        {detail.isError ? (
          <BlockError message="Không tìm thấy phiếu mua" onRetry={() => navigate('/kho/phieu-mua')} />
        ) : !po ? (
          <Skeleton className="h-64" />
        ) : !waiting ? (
          <BlockError message="Phiếu mua không còn ở trạng thái chờ nhận hàng" onRetry={() => navigate(`/kho/phieu-mua/${po.id}`)} />
        ) : (
          <>
            {/* #10: đặt lên đầu — để cuối trang thì bị thanh lưu che mất. */}
            <p className="rounded-item border border-[var(--warning)] bg-[var(--warning-soft)] px-3.5 py-2.5 text-[13px] text-[var(--text-primary)]">
              Đơn giá trên hóa đơn khác phiếu mua, hoặc nhà cung cấp giao dư? Sửa <b>đơn giá thực tế</b> / số lượng ở từng dòng và <b>ghi chú lý do</b> — giá vốn và công nợ tính theo số thực nhận.
              Không muốn nhận? <Link to={`/kho/phieu-mua/${po.id}`} className="font-semibold text-[var(--accent)] underline">Kết thúc nhận hàng</Link>.
            </p>
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
                <CardHeader title="Hàng nhận lần này" description="Số lượng theo đơn vị mua của phiếu; giao không tròn quy cách thì nhập số lẻ (VD 0,875 thùng)." />
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setQty(Object.fromEntries(lines.map((l) => [l.id, String(remainingOf(l.id))])))}>Nhận đủ tất cả</Button>
                  <Button size="sm" variant="ghost" onClick={() => setQty(Object.fromEntries(lines.map((l) => [l.id, '0'])))}>Đặt tất cả về 0</Button>
                </div>
              </div>
              {errors.lines ? <p className="px-5 pb-2 text-[12.5px] text-[var(--danger)]">{errors.lines}</p> : null}
              <DataTable minWidth={860}>
                <thead>
                  <tr>
                    <Th>Nguyên liệu · quy cách</Th>
                    <Th className="text-right">Đặt · đã nhận · còn lại</Th>
                    <Th>Số lượng nhận lần này</Th>
                    <Th>Đơn giá thực tế · thành tiền</Th>
                    <Th>Ghi chú dòng</Th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.map(({ line: l, value, price, remaining, over, priceDiff }) => {
                    const err = errors[`${l.id}.qty`];
                    const priceErr = errors[`${l.id}.unitPrice`];
                    const noteErr = errors[`${l.id}.note`];
                    return (
                      <tr key={l.id} className="align-top">
                        {/* #36: gộp 9 cột còn 5 để không tràn ở màn 1366px. */}
                        <Td>
                          <p className="font-semibold">{l.ingredientName}</p>
                          <p className="text-[12px] text-[var(--text-muted)]"><span className="font-mono">{l.ingredientCode}</span> · {formatSpec(l.purchaseUnit, l.factor, l.stockUnit)}</p>
                        </Td>
                        <Td className="whitespace-nowrap text-right font-mono">
                          <span className="text-[var(--text-secondary)]">{l.qtyOrdered === null ? '—' : formatQty(l.qtyOrdered)} · {formatQty(l.qtyReceived)} · </span>
                          <b>{formatQty(remaining, l.purchaseUnit)}</b>
                        </Td>
                        <Td className="w-[150px]">
                          <TextInput
                            aria-label={`Số lượng nhận ${l.ingredientName}`}
                            data-nav="qty"
                            onKeyDown={enterNext}
                            inputMode="decimal"
                            value={qty[l.id] ?? ''}
                            invalid={Boolean(err)}
                            onChange={(e) => {
                              setQty((p) => ({ ...p, [l.id]: e.target.value }));
                              setErrors((p) => ({ ...p, [`${l.id}.qty`]: '', lines: '' }));
                            }}
                          />
                          {value > 0 ? <p className="mt-1 text-[12px] text-[var(--text-muted)]">= {formatQty(r3(value * l.factor), l.stockUnit)}</p> : null}
                          {value > 0 && over ? <p className="mt-1"><Badge variant="warning">Nhận dư {formatQty(r3(value - remaining), l.purchaseUnit)}</Badge></p> : null}
                          {err ? <p className="mt-1 text-[12px] text-[var(--danger)]">{err}</p> : null}
                        </Td>
                        <Td className="w-[170px]">
                          <TextInput
                            aria-label={`Đơn giá thực tế ${l.ingredientName}`}
                            data-nav="price"
                            onKeyDown={enterNext}
                            inputMode="numeric"
                            value={prices[l.id] ?? ''}
                            invalid={Boolean(priceErr)}
                            onChange={(e) => {
                              setPrices((p) => ({ ...p, [l.id]: e.target.value }));
                              setErrors((p) => ({ ...p, [`${l.id}.unitPrice`]: '', [`${l.id}.note`]: '' }));
                            }}
                          />
                          <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                            {priceDiff ? <>phiếu mua {l.unitPrice === null ? '—' : formatCurrency(l.unitPrice)} · </> : null}
                            <b className="font-mono text-[var(--text-primary)]">{value > 0 && price && price > 0 ? formatCurrency(Math.round(value * price)) : '—'}</b>
                          </p>
                          {priceErr ? <p className="mt-1 text-[12px] text-[var(--danger)]">{priceErr}</p> : null}
                        </Td>
                        <Td className="w-[200px]">
                          <TextInput
                            aria-label={`Ghi chú ${l.ingredientName}`}
                            maxLength={200}
                            value={notes[l.id] ?? ''}
                            invalid={Boolean(noteErr)}
                            onChange={(e) => {
                              setNotes((p) => ({ ...p, [l.id]: e.target.value }));
                              setErrors((p) => ({ ...p, [`${l.id}.note`]: '' }));
                            }}
                            placeholder={over || priceDiff ? 'Bắt buộc: lý do nhận dư / giá khác' : 'Hàng dập, giao thiếu…'}
                          />
                          {noteErr ? <p className="mt-1 text-[12px] text-[var(--danger)]">{noteErr}</p> : null}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </Card>

            <Card padded>
              <Field label="Ghi chú phiếu nhập" htmlFor="rc-note" hint={`${note.length}/500 ký tự · người giao, số hóa đơn của nhà cung cấp…`}>
                <TextArea id="rc-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
            </Card>

            <StickySaveBar
              dirty={dirty}
              idleText="Đã điền sẵn số lượng còn lại"
              errorCount={Object.values(errors).filter(Boolean).length}
              summary={<>{count} nguyên liệu · giá trị lần này <b className="font-mono text-[var(--text-primary)]">{formatCurrency(totalValue)}</b></>}
              saveLabel="Nhập kho"
              saveIcon={<PackageCheck size={15} />}
              canSave={count > 0}
              blockedText="Nhập số lượng nhận cho ít nhất một nguyên liệu"
              onDiscard={discard}
              onSave={() => validate() && setConfirming(true)}
            />
          </>
        )}
      </div>
      {leave.dialog}
      <ConfirmDialog
        open={confirming}
        onOpenChange={(o) => !o && setConfirming(false)}
        tone="primary"
        title="Xác nhận nhập kho?"
        description={`${count} nguyên liệu · tổng giá trị ${formatCurrency(totalValue)}${overCount ? ` · ${overCount} dòng nhận dư` : ''}${priceDiffCount ? ` · ${priceDiffCount} dòng giá khác phiếu mua` : ''}. Sau khi nhập kho, phiếu nhập không sửa hay xóa được.`}
        confirmLabel="Nhập kho"
        loading={mutation.isPending}
        onConfirm={submit}
      />
    </AppShell>
  );
}

export default ReceivePage;
