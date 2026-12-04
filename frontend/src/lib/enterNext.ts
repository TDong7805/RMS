import type { KeyboardEvent } from 'react';

/**
 * #38: Enter trong ô số lượng / đơn giá của bảng → xuống ô cùng cột ở dòng dưới (như bảng tính), không gửi form.
 * Dùng: <TextInput data-nav="qty" onKeyDown={enterNext} />. Dòng cuối thì giữ nguyên (người dùng bấm nút Lưu).
 */
export function enterNext(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
  const col = e.currentTarget.dataset.nav;
  if (!col) return;
  e.preventDefault();
  const all = Array.from(document.querySelectorAll<HTMLInputElement>(`input[data-nav="${col}"]:not(:disabled)`));
  const next = all[all.indexOf(e.currentTarget) + 1];
  if (next) {
    next.focus();
    next.select();
  }
}
