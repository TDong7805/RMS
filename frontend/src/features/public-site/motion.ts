import { useEffect, useRef, useState } from 'react';

/**
 * Hiệu ứng cuộn của website khách (luôn bật — QUY_TAC_GIAO_DIEN K3).
 */
/**
 * Đã cuộn quá `ratio` × chiều cao màn hình chưa. Chỉ render lại khi kết quả ĐỔI (không render mỗi khung hình khi cuộn —
 * trước đây thanh trên render lại liên tục, gây giật khi lướt).
 */
export function useScrolledPast(ratio: number): boolean {
  const [past, setPast] = useState(() => typeof window !== 'undefined' && window.scrollY > window.innerHeight * ratio);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setPast(window.scrollY > window.innerHeight * ratio);
    };
    const on = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ratio]);
  return past;
}

/** Ref cho thanh tiến trình cuộn: ghi thẳng transform scaleX trong rAF, không render lại React. */
export function useScrollProgressBar<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    let max = 1;
    const measure = () => {
      max = document.documentElement.scrollHeight - window.innerHeight;
    };
    const update = () => {
      frame = 0;
      el.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max).toFixed(4) : 0})`;
    };
    const on = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // Chiều cao trang đổi khi tải dữ liệu / ảnh: đo lại theo ResizeObserver, không đọc scrollHeight mỗi lần cuộn.
    const ro = new ResizeObserver(() => {
      measure();
      on();
    });
    ro.observe(document.body);
    measure();
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      ro.disconnect();
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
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


/**
 * Hiện dần khi cuộn tới (class .rb-reveal ở home.css): chỉ dùng cho ảnh và thẻ trang trí — chữ và form luôn hiện ngay.
 * Gắn ref vào khối cha; mọi .rb-reveal bên trong được đặt data-shown khi khối lọt vào màn hình (một lần).
 * `ready`: đổi giá trị khi nội dung bên trong vẽ xong (vd. dữ liệu thực đơn tải về) để quét lại các .rb-reveal mới.
 */
export function useReveal<T extends HTMLElement>(ready?: unknown) {
  const [node, setNode] = useState<T | null>(null);
  useEffect(() => {
    if (!node) return;
    const items = () => Array.from(node.querySelectorAll<HTMLElement>('.rb-reveal'));
    if (typeof IntersectionObserver === 'undefined') {
      items().forEach((el) => (el.dataset.shown = 'true'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.shown = 'true';
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    items().forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [node, ready]);
  return setNode;
}
