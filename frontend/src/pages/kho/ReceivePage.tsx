import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClipboardList, PackageCheck, TriangleAlert } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { StickySaveBar } from '@/components/common/StickySaveBar';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import { Field, RowError, TextArea, TextInput } from '@/components/common/Form';
import { ConfirmDialog } from '@/components/common/Modal';
import { DataTable, TableSkeleton, Td, Th, rowLink } from '@/components/common/PageParts';
import { Skeleton } from '@/components/common/Skeleton';
import { receivePurchaseOrder } from '@/api/warehouse-receipts';
import { usePurchaseOrder, useWaitingPurchaseOrders, wk } from '@/features/warehouse/queries';
import { formatQty, formatSpec, purchaseStatusLabel } from '@/features/warehouse/labels';
import { formatMoneyInput, isQty, parseMoney, parseQty, ReceiptSummary } from '@/features/warehouse/parts';
import { useUnsavedGuard } from '@/hooks/use-unsaved-guard';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { charHint, formatCurrency } from '@/lib/format';
import { formatDateOnly } from '@/lib/labels';
import { enterNext } from '@/lib/enterNext';
import { BusinessError } from '@/lib/common';
import type { ReceiveInput } from '@/types';
import { focusFirstError } from '@/lib/focusFirstError';

const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** #10: nhận dư tối đa gấp đôi số đặt (khớp ReceiptService.MAX_OVER_RATIO). */
const MAX_OVER_RATIO = 2;

/**
 * Đưa con trỏ tới ô lỗi đầu tiên đang hiện, cuộn ra giữa để thanh lưu dính đáy không che.
 * Ô ghi chú dòng có 2 bản (dưới 1280 nằm dưới tên, từ 1280 ở cột riêng) → bỏ qua bản đang ẩn.
 */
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
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} retrying={list.isFetching} /></div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton cols={4} />
          ) : list.data.length === 0 ? (
            <div className="p-5"><EmptyState icon={ClipboardList} title="Không có phiếu mua nào đang chờ nhận." /></div>
          ) : (
            // 1024: 4 cột (nhà cung cấp dưới mã, ngày dự kiến dưới trạng thái); từ 1280 tách 2 cột đó ra.
            <DataTable minWidth={600}>
              <thead>
                <tr>
                  <Th>Phiếu mua</Th>
                  <Th className="hidden xl:table-cell">Nhà cung cấp</Th>
                  <Th className="hidden xl:table-cell">Dự kiến nhận</Th>
                  <Th>Trạng thái</Th>
                  <Th className="text-right"><span className="sr-only">Thao tác</span></Th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((r) => {
                  const st = purchaseStatusLabel(r.status, r.receiveStatus);
                  const to = `/kho/phieu-mua/${r.id}/nhan-hang`;
                  return (
                    <tr key={r.id} {...rowLink(() => navigate(to))}>
                      <Td className="max-w-[260px]">
                        <Link to={to} className="font-mono text-[12.5px] font-semibold hover:text-[var(--accent)]">{r.code}</Link>
                        <p className="truncate text-[12.5px] text-[var(--text-muted)]" title={r.name}>{r.name}</p>
                        <p className="truncate text-[12.5px] text-[var(--text-muted)] xl:hidden" title={r.supplierName}>{r.supplierName}</p>
                      </Td>
                      <Td className="hidden min-w-[140px] xl:table-cell">{r.supplierName}</Td>
                      <Td className="hidden whitespace-nowrap text-[13px] xl:table-cell">{r.expectedDate ? formatDateOnly(r.expectedDate) : '—'}</Td>
                      <Td className="whitespace-nowrap">
                        <span className="inline-flex flex-wrap gap-1"><Badge variant={st.variant}>{st.label}</Badge>{r.late ? <Badge variant="danger">Trễ hạn</Badge> : null}</span>
                        {r.expectedDate ? <p className="mt-1 text-[12.5px] text-[var(--text-muted)] xl:hidden">Dự kiến {formatDateOnly(r.expectedDate)}</p> : null}
                      </Td>
                      <Td className="text-right">
                        <Button size="sm" leadingIcon={<PackageCheck size={14} />} onClick={() => navigate(to)}>Nhận hàng</Button>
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
    const p = Object.fromEntries(po.lines.map((l) => [l.id, l.unitPrice === null ? '' : formatMoneyInput(String(l.unitPrice))]));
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
  const invalidQty = parsed.some((p) => Number.isNaN(p.value));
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
      focusFirstError();
    },
    onSuccess: (r) => {
      leave.allowLeave();
      navigate(`/kho/nhap-kho/${r.id}`);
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
    if (Object.keys(local).length) focusFirstError();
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
  const notFound = detail.error instanceof BusinessError && detail.error.status === 404;
  const errId = (key: string) => (errors[key] ? `rc-${key.replace('.', '-')}-err` : undefined);

  // Ô ghi chú dòng vẽ 2 lần (dưới tên khi < 1280, cột riêng khi ≥ 1280) → mỗi bản một id lỗi riêng.
  const noteErrId = (lineId: string, where: 'm' | 'xl') => (errors[`${lineId}.note`] ? `rc-${lineId}-note-err-${where}` : undefined);
  const noteInput = (lineId: string, name: string, required: boolean, where: 'm' | 'xl') => (
    <TextInput
      aria-label={`Ghi chú ${name}`}
      aria-describedby={noteErrId(lineId, where)}
      maxLength={200}
      value={notes[lineId] ?? ''}
      invalid={Boolean(errors[`${lineId}.note`])}
      onChange={(e) => {
        setNotes((p) => ({ ...p, [lineId]: e.target.value }));
        setErrors((p) => ({ ...p, [`${lineId}.note`]: '' }));
      }}
      placeholder={required ? 'Bắt buộc ghi lý do' : 'Hàng dập, giao thiếu…'}
    />
  );

  return (
    <AppShell meta={{ label: 'Nhận hàng', parent: 'Nhập kho', parentTo: '/kho/nhap-kho', navPath: '/kho/nhap-kho' }}>
      <div className="min-w-0 space-y-4">
        <SubPageHeader
          title={po ? `Nhận hàng · ${po.code}` : 'Nhận hàng theo phiếu mua'}
          backTo={id ? `/kho/phieu-mua/${id}` : '/kho/phieu-mua'}
          description={po ? `${po.supplier.name} · đặt ngày ${po.orderDate ? formatDateOnly(po.orderDate) : '—'}` : undefined}
        />
        {detail.isError ? (
          notFound ? (
            <EmptyState
              icon={ClipboardList}
              title="Không tìm thấy phiếu mua"
              description="Phiếu này không còn trong danh sách (có thể phiếu nháp đã bị xóa)."
              action={<Button variant="outline" onClick={() => navigate('/kho/nhap-kho/theo-phieu-mua')}>Chọn phiếu đang chờ nhận</Button>}
            />
          ) : (
            <BlockError onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
          )
        ) : !po ? (
          <Skeleton className="h-64" />
        ) : !waiting ? (
          <EmptyState
            icon={ClipboardList}
            title="Phiếu mua này không còn chờ nhận hàng"
            description="Phiếu đã nhận đủ, đã kết thúc nhận hàng hoặc chưa đặt hàng."
            action={<Button variant="outline" onClick={() => navigate(`/kho/phieu-mua/${po.id}`)}>Xem phiếu {po.code}</Button>}
          />
        ) : (
          <>
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
                <CardHeader
                  title="Hàng nhận lần này"
                  description={
                    <>
                      Đối chiếu số lượng và đơn giá với hóa đơn của nhà cung cấp; giao không tròn quy cách thì nhập số lẻ (VD 0,875 thùng).
                      {' '}Không muốn nhận nữa? <Link to={`/kho/phieu-mua/${po.id}`} className="font-medium text-[var(--accent)] underline underline-offset-2">Kết thúc nhận hàng</Link>.
                    </>
                  }
                />
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setQty(Object.fromEntries(lines.map((l) => [l.id, String(remainingOf(l.id))])))}>Nhận đủ tất cả</Button>
                  <Button size="sm" variant="ghost" onClick={() => setQty(Object.fromEntries(lines.map((l) => [l.id, '0'])))}>Đặt tất cả về 0</Button>
                </div>
              </div>
              {/* Cảnh báo cam chỉ hiện khi có dòng thật sự nhận dư hoặc giá khác phiếu mua. */}
              {overCount || priceDiffCount ? (
                <p className="mx-5 mb-3 flex items-start gap-2 rounded-item border border-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2 text-[13px] text-[var(--text-primary)]">
                  <TriangleAlert size={15} className="mt-0.5 shrink-0 text-[var(--warning)]" aria-hidden />
                  <span>
                    {[overCount ? `${overCount} dòng nhận dư` : '', priceDiffCount ? `${priceDiffCount} dòng giá khác phiếu mua` : ''].filter(Boolean).join(' · ')}
                    {' '}— ghi chú lý do ở từng dòng. Giá vốn và công nợ tính theo số thực nhận.
                  </span>
                </p>
              ) : null}
              {errors.lines ? <p id="rc-lines-err" role="alert" className="px-5 pb-2 text-[12.5px] text-[var(--danger)]">{errors.lines}</p> : null}
              {/* #36: 1024 còn 4 cột (ghi chú dòng nằm dưới tên nguyên liệu); từ 1280 ghi chú thành cột riêng. */}
              <DataTable minWidth={600}>
                <thead>
                  <tr>
                    <Th>Nguyên liệu</Th>
                    <Th className="text-right">Còn phải nhận</Th>
                    <Th>Số lượng nhận lần này</Th>
                    <Th>Đơn giá thực tế · thành tiền</Th>
                    <Th className="hidden xl:table-cell">Ghi chú dòng</Th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.map(({ line: l, value, price, remaining, over, priceDiff }) => {
                    const err = errors[`${l.id}.qty`];
                    const priceErr = errors[`${l.id}.unitPrice`];
                    const noteErr = errors[`${l.id}.note`];
                    const done = l.qtyOrdered !== null && remaining <= 0;
                    const noteRequired = value > 0 && (over || priceDiff);
                    return (
                      <tr key={l.id} className={`align-top ${done && !(value > 0) ? 'bg-[var(--bg-subtle)]' : ''}`}>
                        <Td className="min-w-[180px]">
                          <p className={`font-semibold ${done && !(value > 0) ? 'text-[var(--text-secondary)]' : ''}`}>{l.ingredientName}</p>
                          <p className="text-[12px] text-[var(--text-muted)]"><span className="font-mono">{l.ingredientCode}</span> · {formatSpec(l.purchaseUnit, l.factor, l.stockUnit)}</p>
                          {done ? <p className="mt-1"><Badge variant="neutral">Đã nhận đủ</Badge></p> : null}
                          <div className="mt-2 xl:hidden">{noteInput(l.id, l.ingredientName, noteRequired, 'm')}</div>
                          <RowError id={noteErrId(l.id, 'm')} text={noteErr} className="xl:hidden" />
                        </Td>
                        <Td className="whitespace-nowrap text-right">
                          <b className="font-mono">{formatQty(remaining, l.purchaseUnit)}</b>
                          <p className="text-[12px] text-[var(--text-muted)]">Đặt {l.qtyOrdered === null ? '—' : formatQty(l.qtyOrdered)} · đã nhận {formatQty(l.qtyReceived)}</p>
                        </Td>
                        <Td className="w-[150px]">
                          <TextInput
                            aria-label={`Số lượng nhận ${l.ingredientName}`}
                            aria-describedby={errId(`${l.id}.qty`)}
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
                          <RowError id={errId(`${l.id}.qty`)} text={err} />
                        </Td>
                        <Td className="w-[170px]">
                          <TextInput
                            aria-label={`Đơn giá thực tế ${l.ingredientName}`}
                            aria-describedby={errId(`${l.id}.unitPrice`)}
                            data-nav="price"
                            onKeyDown={enterNext}
                            inputMode="numeric"
                            value={prices[l.id] ?? ''}
                            invalid={Boolean(priceErr)}
                            onChange={(e) => {
                              setPrices((p) => ({ ...p, [l.id]: formatMoneyInput(e.target.value) }));
                              setErrors((p) => ({ ...p, [`${l.id}.unitPrice`]: '', [`${l.id}.note`]: '' }));
                            }}
                          />
                          <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                            {priceDiff ? <>phiếu mua {l.unitPrice === null ? '—' : formatCurrency(l.unitPrice)} · </> : null}
                            <b className="font-mono text-[var(--text-primary)]">{value > 0 && price && price > 0 ? formatCurrency(Math.round(value * price)) : '—'}</b>
                          </p>
                          <RowError id={errId(`${l.id}.unitPrice`)} text={priceErr} />
                        </Td>
                        <Td className="hidden w-[200px] xl:table-cell">
                          {noteInput(l.id, l.ingredientName, noteRequired, 'xl')}
                          <RowError id={noteErrId(l.id, 'xl')} text={noteErr} />
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </Card>

            <Card padded>
              <Field label="Ghi chú phiếu nhập" htmlFor="rc-note" hint={charHint(note.length, 500, 'Người giao, số hóa đơn của nhà cung cấp…')}>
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
              canSave={count > 0 || invalidQty}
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
        description={
          po ? (
            <ReceiptSummary
              source={<>Theo phiếu mua <b className="font-mono">{po.code}</b> · {po.supplier.name}</>}
              total={totalValue}
              lines={parsed
                .filter((p) => p.value > 0)
                .map((p) => ({
                  key: p.line.id,
                  name: p.line.ingredientName,
                  qty: formatQty(p.value, p.line.purchaseUnit),
                  amount: p.price && p.price > 0 ? Math.round(p.value * p.price) : 0,
                  flag: [p.over ? `nhận dư ${formatQty(r3(p.value - p.remaining), p.line.purchaseUnit)}` : '', p.priceDiff ? `giá khác phiếu mua (${formatCurrency(p.line.unitPrice ?? 0)})` : ''].filter(Boolean).join(' · ') || undefined,
                }))}
            />
          ) : undefined
        }
        confirmLabel="Nhập kho"
        loading={mutation.isPending}
        onConfirm={submit}
      />
    </AppShell>
  );
}

export default ReceivePage;
