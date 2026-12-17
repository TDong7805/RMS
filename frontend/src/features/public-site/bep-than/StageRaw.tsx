import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useTransform } from 'motion/react';
import { ArrowRight, CalendarCheck } from 'lucide-react';
import { goToReservation } from '@/features/public-site/ReservationForm';
import type { PublicSite } from '@/types';
import { Embers } from './Embers';
import { BT_IMG, STAGES } from './stages';
import { useStageScroll } from './useStageProgress';

/** Chặng 1 · Thịt sống (màn hình đầu): tên quán chữ rất lớn, miếng bò sống, nút Đặt bàn. */
export function StageRaw({ site }: { site: PublicSite }) {
  const ref = useRef<HTMLElement>(null);
  const p = useStageScroll(ref);
  const photoY = useTransform(p, [0, 1], ['0%', '-14%']);
  const photoScale = useTransform(p, [0, 1], [1, 1.08]);
  const titleY = useTransform(p, [0, 1], [0, -90]);

  return (
    <section ref={ref} id={STAGES[0].anchor} data-stage="song" className="bt-stage bt-raw" aria-labelledby="bt-raw-title">
      <div className="bt-sticky">
        <Embers density={60} tone="coal" />
        <div className="relative mx-auto grid h-full max-w-[1440px] grid-rows-[1fr_auto] gap-8 pl-5 pr-11 pb-28 pt-28 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:grid-rows-1 md:items-end md:gap-12 md:pl-14 md:pr-36 md:pb-16">
          <motion.div style={{ y: titleY }} className="order-2 md:order-1">
            <h1 id="bt-raw-title" className="bt-display text-[clamp(80px,14.5vw,260px)] text-[var(--bt-on-coal)]">
              {site.brand.name}
            </h1>
            <p className="bt-copy mt-6 text-[var(--bt-on-coal-muted)]">
              Bò chọn từng thớ, nướng trên than hồng. Lướt xuống để xem miếng thịt lên lửa.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button type="button" className="bt-btn bt-btn-cta" onClick={() => goToReservation()}>
                <CalendarCheck size={18} aria-hidden /> Đặt bàn
              </button>
              <Link to="/thuc-don" className="bt-btn bt-btn-line text-[var(--bt-on-coal)]">
                Xem thực đơn <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          </motion.div>
          <motion.div style={{ y: photoY, scale: photoScale }} className="bt-cutout order-1 aspect-square w-full max-w-[620px] self-center justify-self-center md:order-2">
            {/* React 18 chưa nhận prop fetchPriority (báo cảnh báo và bỏ qua), nên truyền thẳng thuộc tính HTML viết thường. */}
            <img src={BT_IMG.song} alt="Miếng bò sống có vân mỡ" {...{ fetchpriority: 'high' }} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
