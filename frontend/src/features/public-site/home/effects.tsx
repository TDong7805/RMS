import { Fragment, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/*
 * Hiệu ứng bắt mắt của website khách (16/12/2026). Luôn chạy, kể cả khi máy bật giảm chuyển động (QUY_TAC_GIAO_DIEN K3),
 * nhưng chỉ chạy khi đang hiện trên màn hình và tab đang mở (đỡ tốn pin). Chữ và form KHÔNG bao giờ bị ẩn chờ hiệu ứng:
 * hiệu ứng chỉ làm chữ "trồi lên" một lần khi vừa tải, hoặc chạy trên phần trang trí (hạt vàng, ánh sáng, khung ảnh).
 */

/* ------------------------------------------------------------ Bụi vàng: hạt sáng bay lên, né nhẹ con trỏ */

type Mote = { x: number; y: number; r: number; vy: number; vx: number; a: number; tw: number; ph: number };

/** Ảnh mẫu một hạt sáng (vẽ một lần, dùng lại bằng drawImage — không tạo gradient mới cho từng hạt mỗi khung hình). */
let sprite: HTMLCanvasElement | null = null;
function moteSprite(): HTMLCanvasElement {
  if (sprite) return sprite;
  const s = document.createElement('canvas');
  s.width = s.height = 64;
  const c = s.getContext('2d');
  if (c) {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 200, 150, 1)');
    g.addColorStop(0.35, 'rgba(217, 119, 63, 0.45)');
    g.addColorStop(1, 'rgba(217, 119, 63, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }
  sprite = s;
  return s;
}

/** Lớp canvas phủ kín khối cha (cha cần position: relative). density: số hạt trên 100.000 px². */
export function GoldDust({ density = 7, className }: { density?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !host || !ctx) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const img = moteSprite();
    let w = 0;
    let h = 0;
    let motes: Mote[] = [];
    let frame = 0;
    let visible = false;
    const mouse = { x: -9999, y: -9999 };

    const spawn = (anyY: boolean): Mote => ({
      x: Math.random() * w,
      y: anyY ? Math.random() * h : h + 10,
      r: 0.6 + Math.random() * 1.9,
      vy: 0.15 + Math.random() * 0.45,
      vx: (Math.random() - 0.5) * 0.15,
      a: 0.25 + Math.random() * 0.6,
      tw: 0.01 + Math.random() * 0.03,
      ph: Math.random() * Math.PI * 2,
    });
    const resize = () => {
      w = host.clientWidth;
      h = host.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 100_000 * density);
      motes = Array.from({ length: n }, () => spawn(true));
    };
    const tick = () => {
      frame = 0;
      if (!visible || document.hidden) return;
      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        m.ph += m.tw;
        m.y -= m.vy;
        m.x += m.vx + Math.sin(m.ph) * 0.2;
        // Né con trỏ: đẩy hạt ra xa trong bán kính 120px.
        const dx = m.x - mouse.x;
        const dy = m.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 14_400) {
          const f = (1 - Math.sqrt(d2) / 120) * 1.6;
          m.x += (dx / (Math.sqrt(d2) || 1)) * f;
          m.y += (dy / (Math.sqrt(d2) || 1)) * f;
        }
        if (m.y < -10 || m.x < -10 || m.x > w + 10) Object.assign(m, spawn(false));
        ctx.globalAlpha = m.a * (0.55 + 0.45 * Math.sin(m.ph * 2));
        const size = m.r * 8;
        ctx.drawImage(img, m.x - size / 2, m.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    // Vị trí canvas: chỉ đo lại khi rê chuột sau khi trang đã cuộn (không đọc layout trong sự kiện cuộn).
    let rect: DOMRect | null = null;
    const onEnter = () => {
      rect = null;
    };
    const onMove = (e: globalThis.PointerEvent) => {
      rect ??= canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      start();
    });
    const ro = new ResizeObserver(resize);
    resize();
    io.observe(host);
    ro.observe(host);
    host.addEventListener('pointerenter', onEnter);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    window.addEventListener('scroll', onEnter, { passive: true });
    document.addEventListener('visibilitychange', start);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      host.removeEventListener('pointerenter', onEnter);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', onEnter);
      document.removeEventListener('visibilitychange', start);
    };
  }, [density]);
  return <canvas ref={ref} className={cn('rb-dust', className)} aria-hidden />;
}

/* ------------------------------------------------------------ Chữ trồi lên từng từ (một lần, khi vừa hiện) */

/** Tách chữ thành từng từ trồi lên lần lượt. Chữ vẫn là chữ thật (đọc được, chọn được); delay tính bằng ms. */
export function RiseText({ text, delay = 0, step = 70 }: { text: string; delay?: number; step?: number }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <>
      {words.map((w, i) => (
        // Khoảng trắng phải nằm NGOÀI khối inline-block, không thì trình duyệt bỏ mất và các từ dính nhau.
        <Fragment key={`${w}-${i}`}>
          <span className="rb-rise">
            <span style={{ animationDelay: `${delay + i * step}ms` }}>{w}</span>
          </span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </>
  );
}

/* ------------------------------------------------------------ Số đếm lên khi cuộn tới */

export function CountUp({ to, duration = 1600 }: { to: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(to);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / duration);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      setN(0);
      raf = requestAnimationFrame(step);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to, duration]);
  return <span ref={ref}>{n}</span>;
}

/* ------------------------------------------------------------ Thẻ nghiêng 3D theo chuột, có vệt sáng */

/** Bọc thẻ: rê chuột thì thẻ nghiêng tối đa `max` độ, vệt sáng chạy theo con trỏ (.rb-tilt ở home.css). Cảm ứng: không nghiêng. */
export function Tilt({ children, max = 7, className }: { children: ReactNode; max?: number; className?: string }) {
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty('--rx', `${(0.5 - py) * max * 2}deg`);
    el.style.setProperty('--ry', `${(px - 0.5) * max * 2}deg`);
    el.style.setProperty('--gx', `${px * 100}%`);
    el.style.setProperty('--gy', `${py * 100}%`);
    el.dataset.on = 'true';
  };
  const onLeave = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    delete el.dataset.on;
  };
  return (
    <div className={cn('rb-tilt', className)} onPointerMove={onMove} onPointerLeave={onLeave}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------ Quầng sáng theo chuột */

/** Đặt --mx / --my (px trong khối) khi rê chuột — dùng cho quầng sáng .rb-spotlight. */
export function useSpotlight<T extends HTMLElement>() {
  return {
    onPointerMove: (e: PointerEvent<T>) => {
      const r = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
      e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
    },
  };
}

/* ------------------------------------------------------------ Dải chữ chạy */

/** Dải chữ chạy ngang vô tận (hai bản nối nhau). Trang trí: trình đọc màn hình bỏ qua. */
export function Marquee({ items, speed = 40, className }: { items: string[]; speed?: number; className?: string }) {
  if (!items.length) return null;
  const list = (
    <ul>
      {items.map((t, i) => (
        <li key={`${t}-${i}`}>{t}</li>
      ))}
    </ul>
  );
  return (
    <div className={cn('rb-marquee', className)} aria-hidden style={{ '--rb-marquee-s': `${speed}s` } as CSSProperties}>
      <div className="rb-marquee-fade">
        <div className="rb-marquee-track">
          {list}
          {list}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Thị sai theo cuộn */

/** Dịch khối (thuộc tính CSS translate) theo vị trí cuộn của chính nó so với giữa màn hình (factor 0.1 = trôi 10% quãng cuộn). Ghi thẳng style, không render lại. */
export function useParallax<T extends HTMLElement>(factor = 0.12) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.parentElement?.getBoundingClientRect() ?? el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const center = r.top + r.height / 2 - window.innerHeight / 2;
      // Thuộc tính translate (không phải transform) để cộng dồn với transform / animation sẵn có của khối.
      el.style.translate = `0 ${(-center * factor).toFixed(1)}px`;
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, [factor]);
  return ref;
}

/* ------------------------------------------------------------ Tiến trình cuộn của khối ghim (sticky) */

/**
 * Khối cao (vd. 250svh) chứa một khung sticky cao bằng màn hình: gọi onProgress(p) với p từ 0 (khối vừa chạm đỉnh màn hình)
 * tới 1 (khung sticky sắp rời đi). Gọi trong requestAnimationFrame, không render lại React — onProgress tự ghi style.
 */
export function useStickyProgress<T extends HTMLElement>(onProgress: (p: number) => void) {
  const ref = useRef<T>(null);
  const cb = useRef(onProgress);
  cb.current = onProgress;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      if (r.bottom < -50 || r.top > window.innerHeight + 50) return;
      cb.current(span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, []);
  return ref;
}
