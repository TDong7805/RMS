import { thumb } from '@/lib/thumb';
import { useEffect, useState } from 'react';
import { Flame, Pencil, UtensilsCrossed } from 'lucide-react';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Toggle } from '@/components/common/Form';
import { Modal } from '@/components/common/Modal';
import { DetailRow } from '@/components/common/PageParts';
import { cn } from '@/lib/cn';
import { formatCurrency } from '@/lib/format';
import { DISH_STATUS, SPICY_LEVELS, formatDateTime } from '@/lib/labels';
import type { Dish } from '@/types';

/**
 * Ảnh nhỏ của món / set / danh mục / nhóm. Không có ảnh (hoặc ảnh lỗi) thì hiện một ô xám có biểu tượng dao nĩa,
 * giống nhau ở mọi tab. fit="contain": ảnh món tách nền (danh mục) nằm gọn trong ô, không bị cắt.
 */
export function DishThumb({ dish, size = 44, fit = 'cover' }: { dish: Pick<Dish, 'image' | 'name'>; size?: number; fit?: 'cover' | 'contain' }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [dish.image]);
  const box = 'shrink-0 rounded-[var(--radius-icon,10px)]';
  return dish.image && !broken ? (
    <img
      src={thumb(dish.image, 160)}
      loading="lazy"
      decoding="async"
      alt={dish.name}
      onError={() => setBroken(true)}
      className={cn(box, fit === 'contain' ? 'border border-[var(--border)] bg-[var(--bg-surface)] object-contain p-0.5' : 'object-cover')}
      style={{ width: size, height: size }}
    />
  ) : (
    <span className={cn(box, 'grid place-items-center bg-[var(--bg-subtle)] text-[var(--text-muted)]')} style={{ width: size, height: size }} aria-hidden>
      <UtensilsCrossed size={size * 0.4} strokeWidth={1.6} />
    </span>
  );
}

/**
 * Một kiểu bật / tắt bán dùng chung cho món, set, danh mục: nút gạt + chữ thường (không kèm nhãn màu trùng ý).
 * Tắt (khách không thấy nữa) thì trang gọi hỏi lại trước; bật lại thì làm ngay.
 */
export function SaleSwitch({
  checked,
  onLabel,
  offLabel,
  label,
  disabled,
  onChange,
  children,
}: {
  checked: boolean;
  onLabel: string;
  offLabel: string;
  /** Tên cho trình đọc màn hình, vd. "Bán món Bia tươi". */
  label: string;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <Toggle checked={checked} label={label} disabled={disabled} onChange={onChange} />
      <span className={cn('text-[13px]', checked ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]')}>{checked ? onLabel : offLabel}</span>
      {children}
    </div>
  );
}

/** Bếp đã báo hết món trong hôm nay (tự hết hiệu lực qua ngày mới), khác "Ngừng bán" do Quản lý tắt hẳn. */
export function SoldOutTag() {
  return (
    <span
      className="inline-flex items-center rounded-[var(--radius-icon,6px)] bg-[var(--warning-soft)] px-1.5 py-0.5 text-[12px] font-semibold text-[var(--warning)]"
      title="Bếp đã báo hết món trong hôm nay. Qua ngày mới món tự bán lại, không cần làm gì."
    >
      Hết hôm nay
    </span>
  );
}

export function SpicyMeter({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-1" title={SPICY_LEVELS[level]}>
      {[1, 2, 3].map((i) => (
        <Flame key={i} size={13} className={i <= level ? 'text-[var(--danger)]' : 'text-[var(--border-strong)]'} fill={i <= level ? 'currentColor' : 'none'} />
      ))}
      <span className="ml-1 text-[12.5px] text-[var(--text-secondary)]">{SPICY_LEVELS[level]}</span>
    </span>
  );
}

export function DishDetailModal({
  dish,
  categoryName,
  open,
  onOpenChange,
  onEdit,
}: {
  dish: Dish | null;
  categoryName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (dish: Dish) => void;
}) {
  if (!dish) return null;
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={dish.name}
      description={`Mã món ${dish.code} · ${categoryName}`}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Đóng</Button>
          <Button leadingIcon={<Pencil size={15} />} onClick={() => onEdit(dish)}>Chỉnh sửa</Button>
        </>
      }
    >
      <div className="mb-3 flex items-center gap-4">
        <DishThumb dish={dish} size={96} />
        <div>
          <p className="font-mono text-[22px] font-bold text-[var(--accent)]">{formatCurrency(dish.price)}</p>
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge variant={DISH_STATUS[dish.status].variant}>{DISH_STATUS[dish.status].label}</Badge>
            {dish.soldOutToday ? <SoldOutTag /> : null}
          </span>
          <p className="mt-1 text-[12px] text-[var(--text-muted)]">Đổi trạng thái lúc {formatDateTime(dish.statusUpdatedAt)}</p>
        </div>
      </div>
      <dl>
        <DetailRow label="Mô tả">{dish.description || <Muted>Chưa có mô tả</Muted>}</DetailRow>
        <DetailRow label="Thành phần">{dish.ingredients || <Muted>Chưa khai báo (trợ lý sẽ không khẳng định thành phần)</Muted>}</DetailRow>
        <DetailRow label="Chất gây dị ứng">
          {dish.allergens.length ? (
            <span className="flex flex-wrap gap-1">{dish.allergens.map((a) => <Badge key={a} variant="warning">{a}</Badge>)}</span>
          ) : (
            <Muted>Không khai báo</Muted>
          )}
        </DetailRow>
        <DetailRow label="Mức cay"><SpicyMeter level={dish.spicyLevel} /></DetailRow>
        <DetailRow label="Đã bán chưa">{dish.usedInOrders ? 'Đã có trong hóa đơn nên không xóa được, chỉ ngừng bán' : 'Chưa bán lần nào, có thể xóa'}</DetailRow>
        <DetailRow label="Cập nhật">{formatDateTime(dish.updatedAt)}</DetailRow>
      </dl>
    </Modal>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-[var(--text-muted)]">{children}</span>;
}
