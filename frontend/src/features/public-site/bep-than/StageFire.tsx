import { useRef, useState } from 'react';
import { motion, useMotionValueEvent, useTransform } from 'motion/react';
import { Embers } from './Embers';
import { BT_IMG, STAGES } from './stages';
import { useStageScroll } from './useStageProgress';

/** Nhiệt độ lõi miếng bò → độ chín (°C, theo cách bếp hay dùng). */
function doneness(t: number): string {
  if (t < 52) return 'Tái';
  if (t < 58) return 'Tái vừa';
  return 'Chín vừa';
}

/** Chặng 2 · Lửa than: cả màn hình cam lửa, thanh vỉ, miếng bò xém vạch, nhiệt độ lõi tăng dần khi lướt. */
export function StageFire() {
  const ref = useRef<HTMLElement>(null);
  const p = useStageScroll(ref);
  const grateX = useTransform(p, [0, 1], ['0%', '-6%']);
  const steakScale = useTransform(p, [0, 0.6, 1], [0.92, 1.04, 1.06]);
  const steakRotate = useTransform(p, [0, 1], [-4, 3]);
  // Miếng bò trong ảnh đã xém mặt: bắt đầu từ tái (48°C) rồi lên tái vừa (56°C) khi lướt.
  const tempValue = useTransform(p, [0.05, 0.75], [48, 56], { clamp: true });
  const [temp, setTemp] = useState(48);
  useMotionValueEvent(tempValue, 'change', (v) => setTemp(Math.round(v)));

  return (
    <section ref={ref} id={STAGES[1].anchor} data-stage="lua" className="bt-stage bt-fire" aria-labelledby="bt-fire-title">
      <div className="bt-sticky">
        <motion.div className="bt-grate" style={{ x: grateX }} aria-hidden />
        <Embers density={140} tone="fire" />
        <div className="relative mx-auto grid h-full max-w-[1440px] grid-rows-[auto_1fr_auto] pl-5 pr-11 pb-28 pt-24 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:grid-rows-[1fr_auto] md:pl-14 md:pr-36 md:pb-16">
          <div className="md:self-start">
            <h2 id="bt-fire-title" className="bt-display text-[clamp(56px,12vw,210px)]">
              Lửa
              <br />
              than
            </h2>
            <p className="bt-copy mt-4 text-[20px] font-semibold">Than hồng, lật đúng một lần cho lớp vỏ xém đều.</p>
          </div>
          <motion.div
            style={{ scale: steakScale, rotate: steakRotate }}
            className="bt-cutout aspect-square w-full max-w-[620px] self-center justify-self-center md:row-span-2"
          >
            <img src={BT_IMG.vi} alt="Miếng ribeye vừa rời vỉ than, in vạch nướng" loading="lazy" />
          </motion.div>
          <p className="md:self-end" aria-live="off">
            <span className="bt-temp block text-[clamp(64px,8vw,120px)]">{temp}°C</span>
            <span className="mt-2 block text-[15px] font-semibold">Nhiệt độ lõi · {doneness(temp)}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
