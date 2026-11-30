import { useEffect, useRef } from 'react';

type Spark = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number };

/**
 * Tàn lửa bay lên, hơi lệch về phía con trỏ chuột. Canvas phủ kín khung cha (khung cha cần position: relative/sticky).
 * Dừng vẽ khi tab ẩn hoặc khung ra khỏi màn hình; điện thoại (< 768px) chỉ vẽ 40% số hạt.
 */
export function Embers({ density, tone }: { density: number; tone: 'fire' | 'coal' }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !host || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    let visible = true;
    let raf = 0;
    let mouseX: number | null = null;
    const count = Math.round(window.innerWidth < 768 ? density * 0.4 : density);
    const sparks: Spark[] = [];

    const spawn = (s?: Spark): Spark => {
      const max = 140 + Math.random() * 220;
      const fresh = {
        x: Math.random() * w,
        y: h + Math.random() * h * 0.3,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -(0.5 + Math.random() * 1.3),
        r: 0.8 + Math.random() * (tone === 'fire' ? 2.4 : 1.8),
        life: 0,
        max,
      };
      return s ? Object.assign(s, fresh) : fresh;
    };

    const resize = () => {
      w = host.clientWidth;
      h = host.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    for (let i = 0; i < count; i++) {
      const s = spawn();
      s.y = Math.random() * h; // lần đầu rải khắp khung
      s.life = Math.random() * s.max;
      sparks.push(s);
    }

    const core = tone === 'fire' ? '255,244,214' : '255,178,122';
    const glow = tone === 'fire' ? '255,214,150' : '226,88,43';

    const frame = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = tone === 'coal' ? 'lighter' : 'source-over';
      for (const s of sparks) {
        if (mouseX !== null) s.vx += ((mouseX - s.x) / w) * 0.012;
        s.vx *= 0.985;
        s.x += s.vx + Math.sin((s.life + s.max) * 0.03) * 0.25;
        s.y += s.vy;
        s.life += 1;
        if (s.life > s.max || s.y < -10) spawn(s);
        const a = Math.sin((s.life / s.max) * Math.PI);
        ctx.beginPath();
        ctx.fillStyle = `rgba(${glow},${0.18 * a})`;
        ctx.arc(s.x, s.y, s.r * 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = `rgba(${core},${0.9 * a})`;
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      mouseX = e.clientX - rect.left;
    };
    const onLeave = () => (mouseX = null);
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      start();
    });
    io.observe(host);
    document.addEventListener('visibilitychange', start);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    start();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', start);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [density, tone]);

  return <canvas ref={canvasRef} className="bt-embers" aria-hidden />;
}
