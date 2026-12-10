/**
 * Đưa con trỏ tới ô lỗi đầu tiên đang hiện (bỏ qua ô đang ẩn), cuộn ra giữa để thanh lưu dính đáy không che.
 * scope: vùng tìm, mặc định cả trang chính; trong hộp thoại dùng '[data-modal-body]'.
 */
export const focusFirstError = (scope = 'main') =>
  window.requestAnimationFrame(() => {
    const el = [...document.querySelectorAll<HTMLElement>(`${scope} [aria-invalid="true"]`)].find((x) => x.offsetParent !== null);
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center' });
  });
