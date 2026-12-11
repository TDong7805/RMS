import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader } from '@/components/common/Card';
import { BlockError } from '@/components/common/EmptyState';
import { Field, SelectInput, TextArea, TextInput } from '@/components/common/Form';
import { StickySaveBar } from '@/components/common/StickySaveBar';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import { Skeleton } from '@/components/common/Skeleton';
import { createIngredient, updateIngredient } from '@/api/warehouse-ingredients';
import { useIngredient, wk } from '@/features/warehouse/queries';
import { formatQty, INGREDIENT_GROUP_KEYS, INGREDIENT_GROUPS, STOCK_UNITS } from '@/features/warehouse/labels';
import { formatMoneyInput, InfoItem, isQty, parseMoney, parseQty } from '@/features/warehouse/parts';
import { useUnsavedGuard } from '@/hooks/use-unsaved-guard';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { charHint, formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
import type { IngredientGroup, IngredientInput } from '@/types';

interface FormState {
  name: string;
  group: IngredientGroup | '';
  unit: string;
  minLevel: string;
  kitchenMin: string;
  openingQty: string;
  openingCost: string;
  note: string;
}

const EMPTY: FormState = { name: '', group: '', unit: '', minLevel: '', kitchenMin: '', openingQty: '', openingCost: '', note: '' };

export function IngredientFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const detail = useIngredient(id);

  const [form, setForm] = useState<FormState>(EMPTY);
  const [initial, setInitial] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(!isEdit);

  useEffect(() => {
    setErrors({});
    if (!id) {
      setForm(EMPTY);
      setInitial(EMPTY);
      setLoaded(true);
    } else setLoaded(false);
  }, [id]);

  useEffect(() => {
    const d = detail.data;
    if (isEdit && d && d.id === id && !loaded) {
      const state: FormState = { name: d.name, group: d.group, unit: d.unit, minLevel: String(d.minLevel), kitchenMin: d.kitchenMin == null ? '' : String(d.kitchenMin), openingQty: '', openingCost: '', note: d.note };
      setForm(state);
      setInitial(state);
      setLoaded(true);
    }
  }, [detail.data, isEdit, loaded, id]);

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initial), [form, initial]);
  const leave = useUnsavedGuard(dirty);
  const backToList = () => navigate('/kho/nguyen-lieu');

  const mutation = useApiMutation((input: IngredientInput) => (id ? updateIngredient(id, input) : createIngredient(input)), {
    invalidate: [wk.all],
    success: (it) => (isEdit ? `Đã cập nhật nguyên liệu ${it.name}` : `Đã thêm nguyên liệu ${it.name} (${it.code})`),
    onFieldErrors: setErrors,
    onSuccess: () => {
      leave.allowLeave();
      backToList();
    },
  });

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isEdit && !dirty) {
      backToList();
      return;
    }
    const local: Record<string, string> = {};
    if (!form.name.trim()) local.name = 'Vui lòng nhập tên nguyên liệu';
    if (!form.group) local.group = 'Vui lòng chọn nhóm nguyên liệu';
    if (!form.unit) local.unit = 'Vui lòng chọn đơn vị kho';
    const minLevel = form.minLevel.trim() === '' ? 0 : parseQty(form.minLevel);
    if (!isQty(minLevel)) local.minLevel = 'Số lượng phải là số không âm, tối đa 3 chữ số thập phân';
    const kitchenMin = form.kitchenMin.trim() === '' ? null : parseQty(form.kitchenMin);
    if (kitchenMin != null && !isQty(kitchenMin)) local.kitchenMin = 'Số lượng phải là số không âm, tối đa 3 chữ số thập phân';
    const openingQty = form.openingQty.trim() === '' ? 0 : parseQty(form.openingQty);
    let openingCost: number | null = null;
    if (!isEdit) {
      if (!isQty(openingQty)) local.openingQty = 'Số lượng phải là số không âm, tối đa 3 chữ số thập phân';
      else if (openingQty > 0) {
        openingCost = parseMoney(form.openingCost);
        if (!(openingCost > 0)) local.openingCost = 'Vui lòng nhập giá vốn ban đầu lớn hơn 0';
      }
    }
    if (Object.keys(local).length) {
      setErrors(local);
      return;
    }
    mutation.mutate({
      name: form.name,
      group: form.group,
      unit: form.unit,
      minLevel,
      kitchenMin,
      note: form.note,
      ...(isEdit ? {} : { openingQty, openingCost }),
    });
  };

  const title = isEdit ? 'Cập nhật nguyên liệu' : 'Thêm nguyên liệu';
  const d = detail.data;
  const unitLocked = Boolean(isEdit && d?.unitLocked);

  return (
    <AppShell meta={{ label: title, parent: 'Nguyên liệu', parentTo: '/kho/nguyen-lieu' }}>
      <div className="min-w-0 space-y-4">
        <SubPageHeader
          title={title}
          backTo="/kho/nguyen-lieu"
          description={
            isEdit && d
              ? `Mã ${d.code} · cập nhật lần cuối ${formatDateTime(d.updatedAt)}. Tồn kho và giá vốn chỉ thay đổi qua nhập, xuất, kiểm kê.`
              : 'Mã nguyên liệu do hệ thống tự tạo sau khi lưu (NL…).'
          }
        />

        {isEdit && detail.isError ? (
          <BlockError message="Không tìm thấy nguyên liệu" onRetry={() => void detail.refetch()} />
        ) : !loaded ? (
          <Card padded><div className="grid gap-4 sm:grid-cols-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div></Card>
        ) : (
          // Thêm và sửa dùng chung một khung: từ 1280px chia 2 cột (thông tin | khung phụ 300px), dưới 1280px xếp dọc.
          // Thêm: khung phụ là "Tồn ban đầu". Sửa: khung phụ là tồn kho hiện tại.
          <form onSubmit={submit} noValidate className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
            {/* Nút gửi ẩn để nhấn Enter trong ô nhập cũng lưu (nút Lưu thật nằm ở thanh dưới, ngoài form). */}
            <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">Lưu</button>
            <div className="min-w-0 space-y-4">
              <Card padded>
                <CardHeader title="Thông tin nguyên liệu" />
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Tên nguyên liệu" htmlFor="i-name" required error={errors.name} className="sm:col-span-2">
                    <TextInput id="i-name" value={form.name} maxLength={100} invalid={Boolean(errors.name)} onChange={(e) => set('name', e.target.value)} placeholder="VD: Thăn bò Úc" />
                  </Field>
                  <Field label="Nhóm nguyên liệu" htmlFor="i-group" required error={errors.group}>
                    <SelectInput
                      id="i-group"
                      value={form.group}
                      invalid={Boolean(errors.group)}
                      onChange={(e) => set('group', e.target.value as IngredientGroup | '')}
                      placeholder="— Chọn nhóm —"
                      options={INGREDIENT_GROUP_KEYS.map((g) => ({ value: g, label: INGREDIENT_GROUPS[g] }))}
                    />
                  </Field>
                  <Field
                    label="Đơn vị kho"
                    htmlFor="i-unit"
                    required
                    error={errors.unit}
                    hint={
                      unitLocked ? (
                        <span className="inline-flex items-center gap-1"><Lock size={12} /> Không đổi được vì nguyên liệu đã có giao dịch kho, phiếu mua hoặc liên kết nhà cung cấp</span>
                      ) : (
                        'Đơn vị dùng khi xuất và đếm (lon, kg, quả…). Đơn vị mua khai báo theo từng nhà cung cấp.'
                      )
                    }
                  >
                    <SelectInput
                      id="i-unit"
                      value={form.unit}
                      disabled={unitLocked}
                      invalid={Boolean(errors.unit)}
                      onChange={(e) => set('unit', e.target.value)}
                      placeholder="— Chọn đơn vị —"
                      options={STOCK_UNITS.map((u) => ({ value: u, label: u }))}
                    />
                  </Field>
                  <Field label="Tồn tối thiểu" htmlFor="i-min" error={errors.minLevel} hint="Để trống hoặc 0: không cảnh báo sắp hết">
                    <TextInput id="i-min" inputMode="decimal" value={form.minLevel} invalid={Boolean(errors.minLevel)} onChange={(e) => set('minLevel', e.target.value)} placeholder="0" />
                  </Field>
                  <Field label="Tối thiểu tại bếp" htmlFor="i-kmin" error={errors.kitchenMin} hint="Bếp & quầy còn bằng hoặc dưới mức này thì báo Kho và Bếp chuyển thêm. Để trống: không báo">
                    <TextInput id="i-kmin" inputMode="decimal" value={form.kitchenMin} invalid={Boolean(errors.kitchenMin)} onChange={(e) => set('kitchenMin', e.target.value)} placeholder="Không báo" />
                  </Field>
                  <Field label="Ghi chú" htmlFor="i-note" error={errors.note} hint={charHint(form.note.length, 300)} className="sm:col-span-2">
                    <TextArea id="i-note" rows={2} maxLength={300} value={form.note} invalid={Boolean(errors.note)} onChange={(e) => set('note', e.target.value)} placeholder="Quy cách, cách bảo quản…" />
                  </Field>
                </div>
              </Card>
            </div>

              {!isEdit ? (
                <Card padded className="min-w-0">
                  <CardHeader title="Tồn ban đầu" description="Chỉ nhập khi kho đang có sẵn nguyên liệu này. Hệ thống tự ghi một phiếu nhập cho số tồn này." />
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                    <Field label={`Tồn ban đầu${form.unit ? ` (${form.unit})` : ''}`} htmlFor="i-oqty" error={errors.openingQty} hint="Mặc định 0">
                      <TextInput id="i-oqty" inputMode="decimal" value={form.openingQty} invalid={Boolean(errors.openingQty)} onChange={(e) => set('openingQty', e.target.value)} placeholder="0" />
                    </Field>
                    <Field
                      label={`Giá vốn ban đầu (đ / ${form.unit || 'đơn vị kho'})`}
                      htmlFor="i-ocost"
                      required={parseQty(form.openingQty) > 0}
                      error={errors.openingCost}
                      hint={parseMoney(form.openingCost) > 0 ? formatCurrency(parseMoney(form.openingCost)) : 'Bắt buộc khi tồn ban đầu > 0'}
                    >
                      <TextInput id="i-ocost" inputMode="numeric" value={form.openingCost} invalid={Boolean(errors.openingCost)} onChange={(e) => set('openingCost', formatMoneyInput(e.target.value))} placeholder="VD: 280.000" />
                    </Field>
                  </div>
                </Card>
              ) : null}

            {isEdit && d ? (
              <Card padded className="min-w-0">
                  <CardHeader title="Tồn kho hiện tại" />
                  <div className="mt-3 grid gap-3">
                    <InfoItem label="Tồn hiện tại"><span className="font-mono">{formatQty(d.onHand, d.unit)}</span></InfoItem>
                    <InfoItem label="Giá vốn"><span className="font-mono">{d.avgCost === null ? 'Chưa có' : `${formatCurrency(d.avgCost)} / ${d.unit}`}</span></InfoItem>
                  </div>
              </Card>
            ) : null}
          </form>
        )}
        {loaded ? (
          <StickySaveBar
            dirty={dirty}
            saving={mutation.isPending}
            idleText={isEdit ? 'Chưa có thay đổi' : 'Chưa nhập gì'}
            errorCount={Object.values(errors).filter(Boolean).length}
            saveLabel={isEdit ? 'Lưu thay đổi' : 'Thêm nguyên liệu'}
            onDiscard={() => {
              setForm(initial);
              setErrors({});
            }}
            onSave={() => submit()}
          />
        ) : null}
      </div>
      {leave.dialog}
    </AppShell>
  );
}

export default IngredientFormPage;
