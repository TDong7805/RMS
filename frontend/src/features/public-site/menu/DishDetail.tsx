import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { CalendarDays, Clock, Flame, X } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import type { PublicMenuItem, PublicSetMenu } from '@/types';

export type DetailTarget =
  | { kind: 'dish'; item: PublicMenuItem; category: string }
  | { kind: 'set'; set: PublicSetMenu };

/**
 * Thẻ chi tiết món / set mở khi khách bấm một món trong trang thực đơn: ảnh lớn (phóng nhẹ khi mở), tên, giá, mô tả,
 * loại / thành phần, độ cay, dị ứng, nút Đặt bàn. Gắn vào .site-root (giữ giao diện website); Esc / bấm nền / nút ✕ để đóng,
 * Tab chỉ chạy trong thẻ, đóng xong trả tiêu điểm về dòng món vừa bấm.
 */
export function DishDetail({ target, onClose }: { target: DetailTarget; onClose: () => void }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !cardRef.current) return;
      const focusable = cardRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      root.style.overflow = overflow;
      back?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  const isSet = target.kind === 'set';
  const name = isSet ? target.set.name : target.item.name;
  const image = isSet ? target.set.image : target.item.image;
  const eyebrow = isSet ? 'Set menu' : target.category;
  const host = document.querySelector('.site-root') ?? document.body;

  return createPortal(
    <div className="mn-detail" role="dialog" aria-modal="true" aria-labelledby="mn-detail-name">
      <div className="mn-detail__backdrop" onClick={onClose} aria-hidden />
      <div ref={cardRef} className="mn-detail__card">
        <button ref={closeRef} type="button" className="mn-detail__close" onClick={onClose} aria-label="Đóng">
          <X size={20} aria-hidden />
        </button>
        <div className="mn-detail__media">
          {image ? <img src={image} alt={name} /> : <span className="mn-detail__ph site-display" aria-hidden>{name.charAt(0)}</span>}
        </div>
        <div className="mn-detail__body">
          <p className="site-eyebrow is-dark">{eyebrow}</p>
          <h2 id="mn-detail-name" className="mn-detail__name">{name}</h2>
          {isSet ? (
            <p className="mn-detail__price">
              {target.set.originalPrice > target.set.price ? <s>{formatCurrency(target.set.originalPrice)}</s> : null}
              {formatCurrency(target.set.price)}
            </p>
          ) : (
            <p className="mn-detail__price">
              {target.item.priceFrom ? <small>từ</small> : null}
              {formatCurrency(target.item.price)}
            </p>
          )}
          {(isSet ? target.set.description : target.item.description) ? (
            <p className="mn-detail__desc">{isSet ? target.set.description : target.item.description}</p>
          ) : null}
          {isSet ? <SetInfo set={target.set} /> : <DishInfo item={target.item} />}
          <div className="mn-detail__actions">
            <Link to="/#dat-ban" className="site-btn site-btn-gold" onClick={onClose}>
              <CalendarDays size={16} aria-hidden /> Đặt bàn thưởng thức
            </Link>
            <button type="button" className="site-btn site-btn-line" onClick={onClose}>Tiếp tục xem</button>
          </div>
        </div>
      </div>
    </div>,
    host,
  );
}

function DishInfo({ item }: { item: PublicMenuItem }) {
  const tags = item.soldOut || item.spicyLevel > 0;
  return (
    <>
      {item.variants.length ? (
        <div>
          <p className="mn-detail__label">Lựa chọn</p>
          <div className="mn-detail__tags">
            {item.variants.map((v) => <span key={v} className="mn-detail__tag">{v}</span>)}
          </div>
        </div>
      ) : null}
      {tags || item.allergens.length ? (
        <div className="mn-detail__tags">
          {item.soldOut ? <span className="mn-detail__tag mn-detail__tag--warn">Tạm hết hôm nay</span> : null}
          {item.spicyLevel > 0 ? (
            <span className="mn-detail__tag">
              {Array.from({ length: item.spicyLevel }, (_, i) => <Flame key={i} size={13} className="text-[#e76f51]" aria-hidden />)}
              Độ cay {item.spicyLevel}/3
            </span>
          ) : null}
          {item.allergens.length ? <span className="mn-detail__tag mn-detail__tag--warn">Có thể gây dị ứng: {item.allergens.join(', ')}</span> : null}
        </div>
      ) : null}
    </>
  );
}

function SetInfo({ set }: { set: PublicSetMenu }) {
  return (
    <>
      {set.items.length ? (
        <div>
          <p className="mn-detail__label">Gồm các món</p>
          <div className="mn-detail__tags">
            {set.items.map((v) => <span key={v} className="mn-detail__tag">{v}</span>)}
          </div>
        </div>
      ) : null}
      {set.sellFrom && set.sellTo ? (
        <div className="mn-detail__tags">
          <span className="mn-detail__tag"><Clock size={13} aria-hidden /> Phục vụ {set.sellFrom.slice(0, 5)} – {set.sellTo.slice(0, 5)}</span>
        </div>
      ) : null}
    </>
  );
}
