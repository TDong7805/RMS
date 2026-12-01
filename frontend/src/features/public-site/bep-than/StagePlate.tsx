import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useTransform } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { BT_IMG, STAGES } from './stages';
import { useStageScroll } from './useStageProgress';
import { DishTicker } from './DishTicker';

/**
 * Chặng 3 · Ra đĩa: nền nguội dần sang nâu than, miếng bò thái lát; lối sang thực đơn ngay lúc khách thèm nhất
 * (nút Xem thực đơn). Cùng bố cục với các chặng khác: tiêu đề · một câu · một nút; đáy chặng có khung chữ chạy tên món.
 */
export function StagePlate() {
  const ref = useRef<HTMLElement>(null);
  const p = useStageScroll(ref);
  const photoY = useTransform(p, [0, 1], ['8%', '-8%']);
  const photoRotate = useTransform(p, [0, 1], [-3, 4]);
  // Tiêu đề trôi nhẹ sang trái khi lướt (máy tính); điện thoại giữ thẳng hàng với đoạn chữ.
  const drift = typeof window !== 'undefined' && window.innerWidth >= 768 ? -32 : 0;
  const titleX = useTransform(p, [0, 1], [0, drift]);

  return (
    <section ref={ref} id={STAGES[2].anchor} data-stage="dia" className="bt-stage bt-plate" aria-labelledby="bt-plate-title">
      <div className="bt-sticky">
        <div className="relative mx-auto grid h-full max-w-[1440px] grid-rows-[1fr_auto] items-center gap-8 pl-5 pr-11 pb-28 pt-24 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] md:grid-rows-1 md:pl-14 md:pr-36 md:pb-24">
          <motion.div style={{ y: photoY, rotate: photoRotate }} className="bt-cutout aspect-square w-full max-w-[640px] justify-self-center">
            <img src={BT_IMG.dia} alt="Thăn bò nướng thái lát lộ lõi hồng" loading="lazy" />
          </motion.div>
          <div className="flex flex-col md:items-end md:justify-self-end md:text-right">
            <motion.h2 style={{ x: titleX }} id="bt-plate-title" className="bt-display text-[clamp(56px,11vw,190px)] text-[var(--bt-on-coal)]">
              Ra
              <br />
              đĩa
            </motion.h2>
            <p className="bt-copy mt-5 text-[var(--bt-on-coal-muted)]">
              Nghỉ vài phút cho thịt ngấm lại, thái lát và ra bàn khi còn nóng.
            </p>
            <Link to="/thuc-don" className="bt-btn bt-btn-line mt-8 self-start text-[var(--bt-on-coal)] md:self-end">
              Xem thực đơn <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        </div>
        <DishTicker />
      </div>
    </section>
  );
}
