import { useEffect, useRef, type ReactNode } from 'react';

/**
 * "Bán chạy" dạng băng chuyền món: dải nâu than (luôn tối, như chặng Ra đĩa của website), các đĩa món trôi chậm liên tục
 * từ phải sang trái và lặp vòng; bên dưới là mặt băng cao su có gân chạy, 2 trục lăn ở 2 đầu.
 * Khách chạm / vuốt / rê chuột / dùng phím thì băng dừng, để yên 3,5 giây lại chạy tiếp. Vuốt tay xem nhanh được (cuộn ngang
 * thật, không chỉ là hiệu ứng). Danh sách được vẽ 2 lần nối nhau để vòng chạy liền mạch; bản thứ hai không nhận phím / trình đọc
 * màn hình (inert) để khách không nghe / tab trùng.
 */
export function BestCarousel({ title, children }: { title: string; children: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const firstCopy = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    const copy = firstCopy.current;
    if (!el || !copy) return;
    let raf = 0;
    let last = 0;
    let pausedUntil = performance.now() + 1500;
    let visible = true;
    let pos = el.scrollLeft;
    const pause = (ms = 3500) => { pausedUntil = performance.now() + ms; };
    const step = (t: number) => {
      raf = requestAnimationFrame(step);
      const dt = last ? Math.min(64, t - last) : 16;
      last = t;
      const loop = copy.offsetWidth; // độ dài một vòng = độ rộng bản thứ nhất (kể cả khoảng cách)
      if (loop <= 0) return;
      // Khách tự cuộn: lấy lại vị trí thật, và quấn vòng nếu đã vượt qua bản thứ nhất.
      if (t < pausedUntil || !visible || document.hidden) {
        pos = el.scrollLeft;
        if (pos >= loop) { pos -= loop; el.scrollLeft = pos; }
        return;
      }
      pos += dt * 0.028; // ~28px / giây
      if (pos >= loop) pos -= loop;
      el.scrollLeft = pos;
    };
    const onUser = () => pause();
    const evs = ['pointerdown', 'touchstart', 'wheel', 'mouseenter', 'focusin'] as const;
    evs.forEach((e) => el.addEventListener(e, onUser, { passive: true }));
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.2 });
    io.observe(el);
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      evs.forEach((e) => el.removeEventListener(e, onUser));
    };
  }, []);

  return (
    <section className="-mx-4 pt-6" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3 px-4">
        <h2 className="qr-display text-[26px]">{title}</h2>
        <span className="shrink-0 text-[13px] text-[var(--qr-muted)]">Chạm để dừng băng chuyền</span>
      </div>
      <div className="relative mt-2.5 overflow-hidden bg-[linear-gradient(180deg,#3a1d12,#24140e)] pt-4">
        <div ref={scroller} className="no-scrollbar relative z-[1] flex overflow-x-auto pb-[26px] pl-4">
          <div ref={firstCopy} className="flex shrink-0 gap-3.5 pr-3.5">{children}</div>
          <div ref={(n) => n?.setAttribute('inert', '')} className="flex shrink-0 gap-3.5 pr-3.5" aria-hidden>{children}</div>
        </div>
        {/* Mặt băng: viền lửa mảnh + dải cao su có gân chạy + 2 trục lăn */}
        <div aria-hidden className="absolute inset-x-0 bottom-[30px] h-[3px] bg-[#ff7a2f] opacity-85" />
        <div aria-hidden className="qr-belt absolute inset-x-0 bottom-0 h-[30px]" />
        <span aria-hidden className="qr-roller absolute -left-2 bottom-0.5" />
        <span aria-hidden className="qr-roller absolute -right-2 bottom-0.5" />
      </div>
    </section>
  );
}
