import { useEffect, useState, type RefObject } from 'react';
import { useScroll, type MotionValue } from 'motion/react';
import type { StageId } from './stages';

/**
 * Chặng đang xem theo đường giữa màn hình (chỗ thanh tiến trình đứng). null khi đã qua chặng cuối
 * (đang xem chân trang) để thanh tiến trình tự ẩn.
 */
export function useActiveStage(): StageId | null {
  const [active, setActive] = useState<StageId | null>('song');

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const mid = window.innerHeight / 2;
      const els = Array.from(document.querySelectorAll<HTMLElement>('[data-stage]'));
      if (!els.length) return;
      // Chặng gần nhất phía trên đường giữa: dải chuyển màu và phần Giới thiệu (không phải chặng) thuộc chặng ngay trước.
      // Qua hết chặng cuối (chân trang): ẩn.
      let found: StageId | null = els[0].dataset.stage as StageId;
      for (const el of els) {
        if (el.getBoundingClientRect().top <= mid) found = el.dataset.stage as StageId;
      }
      if (els[els.length - 1].getBoundingClientRect().bottom <= mid) found = null;
      setActive(found);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return active;
}

/** Tiến độ cuộn qua một chặng dính: 0 khi mép trên chặng chạm đầu màn hình, 1 khi mép dưới chạm đáy. */
export function useStageScroll(ref: RefObject<HTMLElement | null>): MotionValue<number> {
  return useScroll({ target: ref, offset: ['start start', 'end end'] }).scrollYProgress;
}
