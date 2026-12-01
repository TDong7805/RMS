import { useEffect, useState } from 'react';

/**
 * Hiệu ứng cuộn của website khách (luôn bật — QUY_TAC_GIAO_DIEN K3).
 */
/** Vị trí cuộn dọc, cập nhật theo khung hình (requestAnimationFrame) — dùng cho thị sai (parallax) và thanh trên. */
export function useScrollY(): number {
  const [y, setY] = useState(() => (typeof window === 'undefined' ? 0 : window.scrollY));
  useEffect(() => {
    let frame = 0;
    const on = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setY(window.scrollY);
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      window.removeEventListener('scroll', on);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return y;
}

/** Id mục đang nằm giữa màn hình (để tô mục tương ứng trên thanh menu). */
export function useActiveSection(ids: string[], enabled: boolean): string {
  const [active, setActive] = useState('');
  const key = ids.join(',');
  useEffect(() => {
    if (!enabled) {
      setActive('');
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    // Trang chủ vẽ các mục sau khi tải dữ liệu: quét lại vài lần cho chắc.
    const scan = () => ids.forEach((id) => {
      const n = document.getElementById(id);
      if (n) io.observe(n);
    });
    scan();
    const t = window.setTimeout(scan, 800);
    return () => {
      window.clearTimeout(t);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return active;
}

