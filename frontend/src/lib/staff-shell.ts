import { useLayoutEffect } from 'react';

/**
 * Khu nhân viên (Thu ngân, Phục vụ, Cổng nhân viên) dùng chung bộ màu khu nhân viên (styles/tokens.css, html[data-shell='noi-bo']) và luôn ở nền sáng.
 * Gắn lên <html> (không chỉ khung) để hộp thoại / menu nổi / thông báo nhỏ — vốn nằm ngoài khung — cũng sáng,
 * kể cả khi máy đang để chế độ tối. Rời khu thì trả lại giao diện cũ.
 */
export function useStaffShell() {
  useLayoutEffect(() => {
    const html = document.documentElement;
    const prevTheme = html.getAttribute('data-theme');
    const prevScheme = html.style.colorScheme;
    html.setAttribute('data-shell', 'noi-bo');
    html.setAttribute('data-theme', 'light');
    html.style.colorScheme = 'light';
    return () => {
      html.removeAttribute('data-shell');
      if (prevTheme) html.setAttribute('data-theme', prevTheme); else html.removeAttribute('data-theme');
      html.style.colorScheme = prevScheme;
    };
  }, []);
}
